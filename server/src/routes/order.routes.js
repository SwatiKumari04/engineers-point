import { Router } from "express";
import * as orders from "../controllers/order.controller.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import { requireAuth, requireStudent } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { checkPaymentSchema, placeOrderSchema } from "../schemas/order.schema.js";

export const orderRoutes = Router();

orderRoutes.post("/", requireStudent, validate(placeOrderSchema), orders.placeOrder);
orderRoutes.post("/:id/confirm", requireStudent, orders.confirmOrder);
orderRoutes.get("/mine", requireAuth, orders.listMyOrders);
orderRoutes.get("/all", requireAdmin, orders.listAllOrders);
orderRoutes.patch("/:id/payment", requireAdmin, validate(checkPaymentSchema), orders.checkPayment);
orderRoutes.patch("/:id/ready", requireAdmin, orders.markOrderReady);
orderRoutes.patch("/:id/collected", requireAdmin, orders.markOrderCollected);