/**
 * Centralized error handler. Keeps route handlers free of repetitive
 * try/catch-and-format-response boilerplate — they just call next(err)
 * (or throw inside an async handler wrapped by express-async-errors-style
 * patterns) and this formats a consistent JSON error response.
 */
function errorHandler(err, req, res, next) {
  console.error(err);

  if (err.name === "ValidationError") {
    return res.status(422).json({ error: "Validation failed", details: err.message });
  }

  if (err.message && err.message.includes("Only JPG, PNG, WEBP or PDF")) {
    return res.status(400).json({ error: err.message });
  }

  if (err.name === "MongooseError" || err.name === "MongoServerSelectionError" || err.name === "MongoNetworkError") {
    return res.status(503).json({ error: "The database is temporarily unavailable. Please try again shortly." });
  }

  // Any other unexpected error: log full details server-side, but don't
  // leak internal error text (stack traces, driver messages, etc.) to
  // the client — a 500 should never say more than "something broke".
  const status = err.status || 500;
  const clientMessage = status < 500 ? err.message : "Something went wrong on our end. Please try again.";
  res.status(status).json({ error: clientMessage || "Something went wrong." });
}

module.exports = errorHandler;
