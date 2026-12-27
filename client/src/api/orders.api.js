import { http } from "./http.js";

// Reserves the order and its price; the owner sees it after confirmOrder.
export const placeOrder = (items) => http.post("/orders", { items });

export const confirmOrder = (orderId) => http.post(`/orders/${orderId}/confirm`);

export const fetchMyOrders = () => http.get("/orders/mine");

export const fetchAllOrders = () => http.get("/orders/all");

export const checkPayment = (orderId, received) => http.patch(`/orders/${orderId}/payment`, { received });

export const markOrderReady = (orderId) => http.patch(`/orders/${orderId}/ready`);

export const markOrderCollected = (orderId) => http.patch(`/orders/${orderId}/collected`);