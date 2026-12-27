import { http } from "./http.js";

// Reserves the order and its price; it reaches the kitchen on confirmOrder.
export const placeOrder = (items) => http.post("/orders", { items });

export const confirmOrder = (orderId) => http.post(`/orders/${orderId}/confirm`);

export const fetchMyOrders = () => http.get("/orders/mine");

export const fetchAllOrders = () => http.get("/orders/all");

export const markOrderReady = (orderId) => http.patch(`/orders/${orderId}/ready`);