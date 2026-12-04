import jwt from "jsonwebtoken";

export const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "No authentication token provided" },
        message: "No token provided",
      });
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Malformed authorization header" },
        message: "Malformed authorization header",
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({
        success: false,
        error: { code: "SERVER_CONFIG_ERROR", message: "JWT secret not configured" },
      });
    }

    const decoded = jwt.verify(token, secret);

    const userId = decoded.id || decoded._id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Invalid token payload" },
        message: "Invalid token payload",
      });
    }

    // Standardize user context on request
    req.user = { _id: userId.toString(), id: userId.toString() };
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Invalid or expired token", details: err.message },
      message: "Invalid or expired token",
    });
  }
};

export const authMiddleware = authenticate;
export default authenticate;
