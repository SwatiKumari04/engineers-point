import { ApiError } from "../utils/api-error.js";

export const notFoundHandler = (req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: `No route: ${req.method} ${req.path}` } });
};

// Every error in the app ends up here, so the client always gets the same
// JSON shape. The 4-argument signature is how Express recognizes an error
// handler, so _next must stay even though it is unused.
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  // express.json() rejects broken or oversized bodies with its own 4xx error:
  // the request was wrong, not the server.
  if (err.expose && err.status >= 400 && err.status < 500) {
    const message = err.type === "entity.parse.failed" ? "Request body is not valid JSON" : err.message;
    return res.status(err.status).json({ error: { code: "BAD_REQUEST", message } });
  }
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong" } });
};
