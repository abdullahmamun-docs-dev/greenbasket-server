const jwt = require("jsonwebtoken");

function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (
      !authHeader ||
      !authHeader.startsWith("Bearer ")
    ) {
      return res.status(401).json({
        message: "Unauthorized access",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        message: "Authentication token is missing",
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    /*
      Different authentication implementations
      may store the user ID using different keys.

      We normalize everything into req.user.userId.
    */
    const userId =
      decoded.userId ||
      decoded.id ||
      decoded._id;

    if (!userId) {
      return res.status(401).json({
        message:
          "User information is missing from authentication token",
      });
    }

    req.user = {
      ...decoded,
      userId: String(userId),
    };

    next();
  } catch (error) {
    console.error(
      "Token verification failed:",
      error
    );

    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }
}

module.exports = {
  verifyToken,
};