import { http } from "./http.js";

export const fetchCurrentSales = () => http.get("/flash-sales/current");

// The server knows which student is asking from the login token.
export const claimSale = (saleId) => http.post(`/flash-sales/${saleId}/claim`);

export const confirmSale = (saleId) => http.post(`/flash-sales/${saleId}/confirm`);

export const releaseSale = (saleId) => http.post(`/flash-sales/${saleId}/release`);

export const launchSale = (payload) => http.post("/flash-sales", payload);

export const endSale = (saleId) => http.patch(`/flash-sales/${saleId}/end`);