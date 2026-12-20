const jwt = require("jsonwebtoken");
const { ObjectId } = require("mongodb");

let usersCollection = null;

function configureAuthMiddleware(client) {
  const db = client.db("greenbasket");
  usersCollection = db.collection("users");
}

async function verifyToken(req, res, next) {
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

    if (!ObjectId.isValid(userId)) {
      return res.status(401).json({
        message: "Invalid user information",
      });
    }

    if (!usersCollection) {
      return res.status(500).json({
        message: "Authentication service is not initialized",
      });
    }

    const user = await usersCollection.findOne({
      _id: new ObjectId(userId),
    });

    if (!user) {
      return res.status(401).json({
        message: "User account no longer exists",
      });
    }

    /*
      Block inactive Store Managers even if
      they still have a valid JWT token.
    */
    if (
      user.role === "Store Manager" &&
      user.status === "inactive"
    ) {
      return res.status(403).json({
        message:
          "Your Store Manager account has been deactivated. Please contact the administrator.",
      });
    }

    req.user = {
      ...decoded,
      userId: String(userId),
      role: user.role,
      email: user.email,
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
  configureAuthMiddleware,
};