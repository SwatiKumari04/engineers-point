import { ApiError } from "../utils/api-error.js";
import { menuStore } from "../stores/menu.store.js";
import { orderStore } from "../stores/order.store.js";

export const ORDER_STATUS = {
  AWAITING_PAYMENT: "AWAITING_PAYMENT", // QR on screen; not sent to the kitchen yet
  PREPARING: "PREPARING",
  READY: "READY",
};
export const ORDER_SOURCE = { REGULAR: "REGULAR", FLASH_SALE: "FLASH_SALE" };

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

  // PAID pressed: only now does the order reach the kitchen. Pressing it again
  // (say, a retry after a network error) returns the same order, never a second one.
  async confirm(id, phone) {
    const confirmed = await orderStore.tryConfirm(id, phone);
    if (confirmed) return { order: confirmed };

    const order = await orderStore.findById(id);
    if (!order || order.customer.phone !== phone) throw ApiError.notFound("Order not found");
    return { order };
  },

  listForPhone: (phone) => orderStore.listByPhone(phone),
  listAll: () => orderStore.listAll(),

  async markReady(id) {
    const order = await orderStore.findById(id);
    if (!order) throw ApiError.notFound("Order not found");
    if (order.status !== ORDER_STATUS.PREPARING) {
      throw ApiError.conflict("Only preparing orders can be marked ready");
    }
    return orderStore.setStatus(id, ORDER_STATUS.READY);
  },
};
