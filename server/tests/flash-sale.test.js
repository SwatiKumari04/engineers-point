import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { getDb } from "../src/db.js";
import { startTestServer, stopTestServer, studentToken, testCustomer } from "./helpers.js";

describe("flash sale API", () => {
  let server, api;

  before(async () => ({ server, api } = await startTestServer()));
   after(() => stopTestServer(server));

  const launchSale = (overrides = {}) =>
    api("/flash-sales", {
      method: "POST",
      admin: true,
      body: { itemId: "mo2", salePrice: 50, stock: 5, durationMinutes: 10, ...overrides },
    });

  // action is "claim", "confirm" or "release"; the student is whoever the token says.
  const act = (action, saleId, student) =>
    api(`/flash-sales/${saleId}/${action}`, { method: "POST", token: studentToken(student) });

  // Makes a student's unpaid reservation look `minutes` old.
  const ageClaim = (saleId, student, minutes) =>
    getDb().collection("sales").updateOne(
      { id: saleId },
      { $set: { [`claimedBy.${student.phone}.at`]: Date.now() - minutes * 60_000 } },
    );

  const currentSale = async (saleId) =>
    (await api("/flash-sales/current")).body.find((s) => s.id === saleId);

  it("only the owner can launch a sale", async () => {
    const res = await api("/flash-sales", {
      method: "POST",
      body: { itemId: "m1", salePrice: 20, stock: 5, durationMinutes: 10 },
    });
    assert.equal(res.status, 401);
  });

  it("rejects a sale price above the regular price", async () => {
    const res = await launchSale({ itemId: "d1", salePrice: 999 });
    assert.equal(res.status, 400);
  });

  it("never oversells: 25 simultaneous clicks, 5 in stock → exactly 5 orders", async () => {
    const launched = await launchSale();
    assert.equal(launched.status, 201);
    const saleId = launched.body.id;

    // 25 different students fire claims at the same time
    const claims = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        act("claim", saleId, testCustomer(100 + i)),
      ),
    );

    const won = claims.filter((r) => r.status === 201);
    const soldOut = claims.filter((r) => r.status === 409 && r.body.error.code === "SOLD_OUT");

    assert.equal(won.length, 5, "exactly the stocked quantity must be reserved");
    assert.equal(soldOut.length, 20, "everyone else must get a clean SOLD_OUT");

    // stock must be exactly zero (not negative) and the sale marked SOLD_OUT
    const current = await api("/flash-sales/current");
    const sale = current.body.find((s) => s.id === saleId);
    assert.equal(sale.stock, 0);
    assert.equal(sale.status, "SOLD_OUT");

    // every winner pays at the QR screen; each reservation becomes an order
    const confirms = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        act("confirm", saleId, testCustomer(100 + i)),
      ),
    );
    const orders = confirms.filter((r) => r.status === 201);
    assert.equal(orders.length, 5, "only reserved students can confirm");
    assert.ok(orders.every((r) => r.body.order.total === 50), "winners pay the sale price");

    // and exactly 5 flash orders exist in the system
    const all = await api("/orders/all", { admin: true });
    const flashOrders = all.body.filter((o) => o.flashSaleId === saleId);
    assert.equal(flashOrders.length, 5);
  });

  it("returns a cancelled claim to stock so someone else can grab it", async () => {
    const launched = await launchSale({ itemId: "d2", salePrice: 30, stock: 1 });
    const saleId = launched.body.id;
    const [alice, bob] = [testCustomer(700), testCustomer(701)];

    // Alice reserves the only unit; the sale reads sold out for everyone else
    assert.equal((await act("claim", saleId, alice)).status, 201);
    const blocked = await act("claim", saleId, bob);
    assert.equal(blocked.body.error.code, "SOLD_OUT");

    // Alice cancels at the QR screen: the unit is back on sale and Bob wins it
    const released = await act("release", saleId, alice);
    assert.equal(released.status, 200);
    assert.equal(released.body.stockLeft, 1);
    assert.equal((await act("claim", saleId, bob)).status, 201);

    // Alice gave up her unit, so she has nothing to confirm
    const confirm = await act("confirm", saleId, alice);
    assert.equal(confirm.status, 409);
    assert.equal(confirm.body.error.code, "NO_PENDING_CLAIM");
  });

  it("honors a reservation even if the owner ends the sale before PAID", async () => {
    const launched = await launchSale({ itemId: "s1", salePrice: 10, stock: 3 });
    const saleId = launched.body.id;
    const student = testCustomer(800);

    await act("claim", saleId, student);
    await api(`/flash-sales/${saleId}/end`, { method: "PATCH", admin: true });

    const confirmed = await act("confirm", saleId, student);
    assert.equal(confirmed.status, 201);
    assert.equal(confirmed.body.order.total, 10);

    // paying once is final: a second PAID cannot create a second order
    const again = await act("confirm", saleId, student);
    assert.equal(again.status, 409);
  });

  it("needs a student login, and nobody can cancel someone else's claim", async () => {
    const { id: saleId } = (await launchSale({ itemId: "r1", salePrice: 20, stock: 2 })).body;
    const [alice, mallory] = [testCustomer(710), testCustomer(711)];
    const claimed = await act("claim", saleId, alice);
    assert.equal(claimed.status, 201);
    assert.ok(claimed.body.reservedUntil > Date.now());

    for (const action of ["claim", "confirm", "release"]) {
      const res = await api(`/flash-sales/${saleId}/${action}`, { method: "POST", body: { customer: alice } });
      assert.equal(res.status, 401, `${action} without a token`);
    }

    // Mallory is logged in but names Alice in the body: Alice's claim is untouched
    const attack = await api(`/flash-sales/${saleId}/release`, {
      method: "POST",
      token: studentToken(mallory),
      body: { customer: alice },
    });
    assert.equal(attack.status, 409);
    assert.equal((await act("confirm", saleId, alice)).status, 201);
  });

  it("puts an abandoned last unit back on sale without anyone clicking Grab", async () => {
    const { id: saleId } = (await launchSale({ itemId: "r2", salePrice: 20, stock: 1 })).body;
    const [alice, bob] = [testCustomer(720), testCustomer(721)];
    await act("claim", saleId, alice);

    await ageClaim(saleId, alice, 2); // still inside the 3 minutes: stays reserved
    assert.equal((await currentSale(saleId)).stock, 0);

    // Too old now. Many students poll at once; the unit must come back exactly once.
    await ageClaim(saleId, alice, 4);
    await Promise.all(Array.from({ length: 10 }, () => currentSale(saleId)));
    const sale = await currentSale(saleId);
    assert.equal(sale.stock, 1);
    assert.equal(sale.status, "ACTIVE");
    assert.equal((await act("claim", saleId, bob)).status, 201);
  });

  it("never takes back a unit that was paid for", async () => {
    const { id: saleId } = (await launchSale({ itemId: "r3", salePrice: 20, stock: 1 })).body;
    const student = testCustomer(730);
    await act("claim", saleId, student);
    await act("confirm", saleId, student);
    await ageClaim(saleId, student, 60);
    assert.equal((await currentSale(saleId)).stock, 0);
  });

  it("keeps sale stock independent of the menu's out-of-stock switch", async () => {
    const setAvailable = (available) =>
      api("/menu/c1/availability", { method: "PATCH", admin: true, body: { available } });

    await setAvailable(false);
    const launched = await launchSale({ itemId: "c1", salePrice: 20, stock: 2 });
    assert.equal(launched.status, 201, "a sale can start while the menu says out of stock");
    assert.equal((await act("claim", launched.body.id, testCustomer(740))).status, 201);

    await setAvailable(true);
    await setAvailable(false);
    assert.equal((await act("claim", launched.body.id, testCustomer(741))).status, 201);
  });

  it("puts the unit back on sale when the owner did not receive the money", async () => {
    const { id: saleId } = (await launchSale({ itemId: "c2", salePrice: 20, stock: 1 })).body;
    const [alice, bob] = [testCustomer(750), testCustomer(751)];
    await act("claim", saleId, alice);
    const { order } = (await act("confirm", saleId, alice)).body;
    assert.equal(order.status, "VERIFYING");
    assert.equal((await currentSale(saleId)).stock, 0);

    const notReceived = () =>
      api(`/orders/${order.id}/payment`, { method: "PATCH", admin: true, body: { received: false } });
    const both = await Promise.all([notReceived(), notReceived()]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await currentSale(saleId)).stock, 1, "exactly one unit comes back");
    assert.equal((await act("claim", saleId, bob)).status, 201);
  });

  it("caps each student at one claim per sale", async () => {
    const launched = await launchSale({ itemId: "b3", salePrice: 40, stock: 10 });
    const saleId = launched.body.id;
    const student = testCustomer(500);

    const [first, second] = [
      await act("claim", saleId, student),
      await act("claim", saleId, student),
    ];

    assert.equal(first.status, 201);
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, "ALREADY_CLAIMED");
  });

  it("stops claims once the owner ends the sale", async () => {
    const launched = await launchSale({ itemId: "p1", salePrice: 60, stock: 10 });
    const saleId = launched.body.id;

    await api(`/flash-sales/${saleId}/end`, { method: "PATCH", admin: true });

    const res = await act("claim", saleId, testCustomer(600));
    assert.equal(res.status, 410);
    assert.equal(res.body.error.code, "SALE_ENDED");
  });
});
