import { orderService } from "../services/order.service.js";

export const placeOrder = async (req, res) => {
  res.status(201).json(await orderService.place({ ...req.body, customer: req.customer }));
};

export const confirmOrder = async (req, res) => {
  res.json(await orderService.confirm(req.params.id, req.customer.phone));
};

export const listMyOrders = async (req, res) => {
  res.json(await orderService.listForPhone(req.user.phone));
};

export const listAllOrders = async (_req, res) => {
  res.json(await orderService.listAll());
};

export const checkPayment = async (req, res) => {
  res.json(await orderService.checkPayment(req.params.id, req.body.received));
};

export const markOrderReady = async (req, res) => {
  res.json(await orderService.markReady(req.params.id));
};

export const markOrderCollected = async (req, res) => {
  res.json(await orderService.markCollected(req.params.id));
};