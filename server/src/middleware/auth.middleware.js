import { ApiError } from "../utils/api-error.js";
import { verifyToken } from "../utils/jwt.js";

// Any logged-in user: verify the JWT and attach req.user.
export const requireAuth = (req, _res, next) => {
  const header = req.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const user = token ? verifyToken(token) : null;
  if (!user) return next(ApiError.unauthorized("Login required"));
  req.user = user;
  next();
};

// Student-only guard. Handlers read the customer from the signed token, never
// from the request body, so nobody can order or claim as another student.
export const requireStudent = (req, res, next) =>
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    const { role, name, phone, email } = req.user;
    if (role !== "student") return next(ApiError.unauthorized("Student login required"));
    req.customer = { name, phone, email };
    next();
  });