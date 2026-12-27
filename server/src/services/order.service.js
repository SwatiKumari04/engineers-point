import { ApiError } from "../utils/api-error.js";
import { flashSaleStore } from "../stores/flashSale.store.js";
import { menuStore } from "../stores/menu.store.js";
import { orderStore } from "../stores/order.store.js";

export const ORDER_STATUS = {
  AWAITING_PAYMENT: "AWAITING_PAYMENT", // QR on screen; the owner can't see it yet
  VERIFYING: "VERIFYING", // student pressed PAID; the owner checks their UPI app
  PREPARING: "PREPARING",
  READY: "READY",
  COLLECTED: "COLLECTED",
  CANCELLED: "CANCELLED", // the owner did not receive the money
};
export const ORDER_SOURCE = { REGULAR: "REGULAR", FLASH_SALE: "FLASH_SALE" };

// One owner step. The move is atomic and allowed from one status only, so two
// clicks (or two owner screens) can never apply it twice.
async function moveOrder(id, from, to, refusal) {
  const moved = await orderStore.tryMove({ id, from, to });
  if (moved) return moved;
  if (!(await orderStore.findById(id))) throw ApiError.notFound("Order not found");
  throw ApiError.conflict(refusal);
}

export const orderService = {
  // Prices are looked up from the menu on the server. Any total sent by the
  // client is ignored, so a tampered request cannot change what is charged.
  // Out-of-stock items are dropped from the order; if nothing is left the
  // whole order is rejected. This runs before the QR is shown, so the amount the
  // student pays is this order's total, whatever happens to the menu meanwhile.
  async place({ customer, items, paymentMethod }) {
    const lines = [];
    const droppedItems = [];

    for (const { itemId, qty } of items) {
      const item = await menuStore.findById(itemId);
      if (!item) throw ApiError.badRequest(`Unknown menu item: ${itemId}`);
      if (!item.available) {
        droppedItems.push(item.name);
        continue;
      }
      lines.push({ itemId, name: item.name, qty, unitPrice: item.price });
    }

    if (lines.length === 0) {
      throw ApiError.conflict("Out of stock", "OUT_OF_STOCK");
    }

    const order = await orderStore.create({
      customer,
      items: lines,
      total: lines.reduce((sum, line) => sum + line.unitPrice * line.qty, 0),
      paymentMethod,
      status: ORDER_STATUS.AWAITING_PAYMENT,
      source: ORDER_SOURCE.REGULAR,
    });

    return { order, droppedItems };
  },

  // PAID pressed: the order now waits for the owner to check the payment. Pressing
  // it again (say, a retry after a network error) returns the same order.
  async confirm(id, phone) {
    const confirmed = await orderStore.tryMove({
      id,
      phone,
      from: ORDER_STATUS.AWAITING_PAYMENT,
      to: ORDER_STATUS.VERIFYING,
    });
    if (confirmed) return { order: confirmed };

    const order = await orderStore.findById(id);
    if (!order || order.customer.phone !== phone) throw ApiError.notFound("Order not found");
    return { order };
  },

  listForPhone: (phone) => orderStore.listByPhone(phone),
  listAll: () => orderStore.listAll(),

  // The owner looked in their UPI app: the kitchen starts only if the money came.
  async checkPayment(id, received) {
    const next = received ? ORDER_STATUS.PREPARING : ORDER_STATUS.CANCELLED;
    const order = await moveOrder(id, ORDER_STATUS.VERIFYING, next, "This payment was already checked");
    if (!received && order.flashSaleId) {
      // A flash-sale unit nobody paid for goes back on sale.
      await flashSaleStore.tryReturnUnit(order.flashSaleId, order.customer.phone);
    }
    return order;
  },

  markReady: (id) =>
    moveOrder(id, ORDER_STATUS.PREPARING, ORDER_STATUS.READY, "Only preparing orders can be marked ready"),

  markCollected: (id) =>
    moveOrder(id, ORDER_STATUS.READY, ORDER_STATUS.COLLECTED, "Only ready orders can be marked collected"),
};
