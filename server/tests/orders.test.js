import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, stopTestServer, studentToken, testCustomer } from "./helpers.js";

describe("orders API", () => {
  let server, api;

  before(async () => ({ server, api } = await startTestServer()));
  after(() => stopTestServer(server));

  const place = (customer, items, extra = {}) =>
    api("/orders", { method: "POST", token: studentToken(customer), body: { items, ...extra } });

  const confirm = (customer, orderId) =>
    api(`/orders/${orderId}/confirm`, { method: "POST", token: studentToken(customer) });

  // An owner step: "payment" (with a body), "ready" or "collected".
  const step = (orderId, name, body) =>
    api(`/orders/${orderId}/${name}`, { method: "PATCH", admin: true, body });

  // Places an order and presses PAID, so it is waiting for the owner.
  const paidOrder = async (customer) => {
    const { order } = (await place(customer, [{ itemId: "m1", qty: 1 }])).body;
    return (await confirm(customer, order.id)).body.order;
  };

  const setAvailable = (itemId, available) =>
    api(`/menu/${itemId}/availability`, { method: "PATCH", admin: true, body: { available } });

  it("serves the menu with availability flags", async () => {
    const res = await api("/menu");
    assert.equal(res.status, 200);
    assert.ok(res.body.length >= 20);
    assert.ok(res.body.every((item) => item.available === true));
  });

  it("computes the total server-side and never trusts the client", async () => {
    const items = [{ itemId: "m1", qty: 2 }, { itemId: "d1", qty: 1 }]; // 2x30 + 10
    const res = await place(testCustomer(1), items, { total: 1 }); // the server must ignore this total
    assert.equal(res.status, 201);
    assert.equal(res.body.order.total, 70);
    assert.equal(res.body.order.status, "AWAITING_PAYMENT");
    assert.ok(res.body.order.orderNo.startsWith("EP-"));
    assert.deepEqual(res.body.droppedItems, []);
  });

  it("needs a student login to order", async () => {
    const body = { customer: testCustomer(2), items: [{ itemId: "m1", qty: 1 }] };
    assert.equal((await api("/orders", { method: "POST", body })).status, 401);
    assert.equal((await api("/orders", { method: "POST", admin: true, body })).status, 401);
  });

  it("takes the customer from the token, not the request body", async () => {
    const items = [{ itemId: "m1", qty: 1 }];
    const res = await place(testCustomer(2), items, { customer: testCustomer(99) });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.order.customer, testCustomer(2));
  });

  it("shows an order to the owner only after PAID, and only once", async () => {
    const student = testCustomer(10);
    const { order } = (await place(student, [{ itemId: "m2", qty: 1 }])).body;
    const ownerSees = async () =>
      (await api("/orders/all", { admin: true })).body.filter((o) => o.id === order.id);
    const mine = async () => (await api("/orders/mine", { token: studentToken(student) })).body;

    assert.equal((await ownerSees()).length, 0, "an unpaid checkout is not an order yet");
    assert.equal((await mine()).length, 0);
    assert.equal((await confirm(testCustomer(11), order.id)).status, 404, "not someone else's order");

    const paid = await confirm(student, order.id);
    assert.equal(paid.status, 200);
    assert.equal(paid.body.order.status, "VERIFYING");

    const retry = await confirm(student, order.id);
    assert.equal(retry.status, 200);
    assert.equal(retry.body.order.id, order.id);
    assert.equal((await ownerSees()).length, 1);
    assert.equal((await mine()).length, 1);
  });

  it("keeps the amount paid equal to the order when an item runs out at the QR screen", async () => {
    const student = testCustomer(12);
    const { order } = (await place(student, [{ itemId: "c4", qty: 1 }, { itemId: "d1", qty: 1 }])).body;
    assert.equal(order.total, 110);

    await setAvailable("c4", false); // the owner runs out while the student is paying
    const paid = await confirm(student, order.id);
    assert.equal(paid.body.order.total, 110);
    assert.equal(paid.body.order.items.length, 2);
  });

  it("rejects an empty cart", async () => {
    const res = await place(testCustomer(3), []);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });

  it("rejects an unknown menu item", async () => {
    const res = await place(testCustomer(3), [{ itemId: "nope", qty: 1 }]);
    assert.equal(res.status, 400);
  });

  it("blocks availability changes without the admin header", async () => {
    const res = await api("/menu/m1/availability", { method: "PATCH", body: { available: false } });
    assert.equal(res.status, 401);
  });

  it("drops out-of-stock items before payment and charges only for the rest", async () => {
    const marked = await setAvailable("mo3", false);
    assert.equal(marked.status, 200);
    assert.equal(marked.body.available, false);

    const res = await place(testCustomer(4), [{ itemId: "mo3", qty: 1 }, { itemId: "m1", qty: 1 }]);
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.droppedItems, ["Fried Momos"]);
    assert.equal(res.body.order.total, 30); // only the Plain Maggi
  });

  it("rejects the order when every item is out of stock", async () => {
    const res = await place(testCustomer(5), [{ itemId: "mo3", qty: 2 }]);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "OUT_OF_STOCK");
  });

  it("lets a student see only their own orders", async () => {
    for (const student of [testCustomer(20), testCustomer(21)]) {
      const { order } = (await place(student, [{ itemId: "m1", qty: 1 }])).body;
      await confirm(student, order.id);
    }
    const mine = await api("/orders/mine", { token: studentToken(testCustomer(20)) });
    assert.equal(mine.status, 200);
    assert.equal(mine.body.length, 1);
    assert.equal(mine.body[0].customer.phone, testCustomer(20).phone);
  });

  it("blocks the owner order list without the admin header", async () => {
    const res = await api("/orders/all");
    assert.equal(res.status, 401);
  });

  it("moves an order through payment, ready and collected, each step once and in order", async () => {
    const { id } = await paidOrder(testCustomer(30));
    assert.equal((await step(id, "ready")).status, 409, "the kitchen waits for the payment check");
    assert.equal((await step(id, "collected")).status, 409);

    const steps = [
      ["payment", { received: true }, "PREPARING"],
      ["ready", undefined, "READY"],
      ["collected", undefined, "COLLECTED"],
    ];
    for (const [name, body, status] of steps) {
      const done = await step(id, name, body);
      assert.equal(done.status, 200, name);
      assert.equal(done.body.status, status);
      assert.equal((await step(id, name, body)).status, 409, `${name} twice`);
    }

    // The student keeps it in My Orders and the owner can still list it.
    const mine = await api("/orders/mine", { token: studentToken(testCustomer(30)) });
    assert.equal(mine.body[0].status, "COLLECTED");
    const all = await api("/orders/all", { admin: true });
    assert.equal(all.body.find((o) => o.id === id).status, "COLLECTED");
  });

  it("cancels an order whose payment was not received", async () => {
    const student = testCustomer(31);
    const { id } = await paidOrder(student);
    const cancelled = await step(id, "payment", { received: false });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, "CANCELLED");

    assert.equal((await step(id, "payment", { received: true })).status, 409);
    assert.equal((await step(id, "ready")).status, 409);
    assert.equal((await confirm(student, id)).body.order.status, "CANCELLED", "PAID can't revive it");
  });

  it("lets only the owner check payments", async () => {
    const student = testCustomer(32);
    const { id } = await paidOrder(student);
    const attempt = await api(`/orders/${id}/payment`, {
      method: "PATCH",
      token: studentToken(student),
      body: { received: true },
    });
    assert.equal(attempt.status, 401);
    assert.equal((await step(id, "payment", {})).status, 400, "received is required");
    assert.equal((await step("nope", "payment", { received: true })).status, 404);
  });

  it("answers broken JSON with 400, not 500", async () => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad",
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), {
      error: { code: "BAD_REQUEST", message: "Request body is not valid JSON" },
    });
  });
});
