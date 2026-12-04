import logger from "../utils/logger.js";

export const globalErrorHandler = (err, req, res, _next) => {
  const isDev = process.env.NODE_ENV !== "production";

  logger.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} - ${err.message}`);
  if (isDev && err.stack) {
    logger.error(err.stack);
  }

  // MongoDB duplicate key (E11000)
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    const msg = field === "email" ? "This email is already registered" : `Duplicate entry for ${field}`;
    return res.status(400).json({
      success: false,
      error: {
        code: "DUPLICATE_KEY",
        message: msg,
      },
      message: msg,
    });
  }

  // Mongoose Validation Error
  if (err.name === "ValidationError") {
    const details = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(422).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input data",
        details,
      },
      message: "Invalid input data",
    });
  }

  // JWT errors
  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({
      success: false,
      error: {
        code: "INVALID_TOKEN",
        message: "Invalid token",
      },
      message: "Invalid token",
    });
  }
  if (err.name === "TokenExpiredError") {
    return res.status(401).json({
      success: false,
      error: {
        code: "TOKEN_EXPIRED",
        message: "Token expired",
      },
      message: "Token expired",
    });
  }

  // AI service unavailable
  if (
    err.code === "AI_UNAVAILABLE" ||
    err.message?.includes("AI_UNAVAILABLE") ||
    err.message?.includes("Gemini API key") ||
    err.message?.includes("GoogleGenerativeAI")
  ) {
    return res.status(503).json({
      success: false,
      error: {
        code: "AI_UNAVAILABLE",
        message: "AI analysis is currently unavailable. Please try again later or enter details manually.",
      },
      message: "AI service currently unavailable",
    });
  }

  const statusCode = err.status || err.statusCode || 500;
  const message = (statusCode === 500 && !isDev) ? "An unexpected server error occurred" : (err.message || "Something went wrong. Please try again.");

  res.status(statusCode).json({
    success: false,
    error: {
      code: err.code || (statusCode === 422 ? "VALIDATION_ERROR" : (statusCode === 404 ? "NOT_FOUND" : "INTERNAL_ERROR")),
      message,
      ...(isDev && err.details ? { details: err.details } : {}),
    },
    message,
  });
};

export default globalErrorHandler;
