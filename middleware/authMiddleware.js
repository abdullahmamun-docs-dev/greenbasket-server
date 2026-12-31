const jwt = require("jsonwebtoken");
const { ObjectId } = require("mongodb");
const { fromNodeHeaders } = require("better-auth/node");
const { auth } = require("../betterAuth");

let usersCollection = null;

// =====================================================
// CONFIGURE AUTH MIDDLEWARE
// =====================================================

function configureAuthMiddleware(client) {
  const db = client.db("greenbasket");

  usersCollection = db.collection("users");
}

// =====================================================
// VERIFY AUTHENTICATION
// =====================================================

async function verifyToken(req, res, next) {
  try {
    if (!usersCollection) {
      return res.status(500).json({
        message:
          "Authentication service is not initialized",
      });
    }

    // ===================================================
    // 1. BETTER AUTH SESSION
    // ===================================================

    try {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (session?.user) {
        const betterAuthUser = session.user;

        let user = null;

        // -----------------------------------------------
        // FIND EXISTING GREENBASKET USER BY EMAIL
        // -----------------------------------------------

        if (betterAuthUser.email) {
          user = await usersCollection.findOne({
            email:
              betterAuthUser.email.toLowerCase(),
          });
        }

        // -----------------------------------------------
        // FALLBACK: FIND BY OBJECT ID
        // -----------------------------------------------

        if (
          !user &&
          betterAuthUser.id &&
          ObjectId.isValid(
            String(betterAuthUser.id)
          )
        ) {
          user =
            await usersCollection.findOne({
              _id: new ObjectId(
                String(betterAuthUser.id)
              ),
            });
        }

        // -----------------------------------------------
        // USER EXISTS ONLY IN BETTER AUTH
        // -----------------------------------------------

        if (!user) {
          req.user = {
            userId: String(
              betterAuthUser.id
            ),

            role:
              betterAuthUser.role ||
              "Customer",

            email:
              betterAuthUser.email ||
              null,

            name:
              betterAuthUser.name ||
              null,

            image:
              betterAuthUser.image ||
              null,

            authProvider:
              "better-auth",
          };

          return next();
        }

        // -----------------------------------------------
        // BLOCK INACTIVE STORE MANAGER
        // -----------------------------------------------

        if (
          user.status === "inactive"
        ) {
          return res.status(403).json({
            message:
              "Your account has been deactivated. Please contact the administrator.",
          });
        }

        // -----------------------------------------------
        // NORMALIZE USER
        // -----------------------------------------------

        req.user = {
          userId: String(user._id),

          role:
            user.role ||
            betterAuthUser.role ||
            "Customer",

          email:
            user.email ||
            betterAuthUser.email ||
            null,

          name:
            user.name ||
            betterAuthUser.name ||
            null,

          image:
            user.image ||
            user.photoURL ||
            betterAuthUser.image ||
            null,

          authProvider:
            "better-auth",
        };

        return next();
      }
    } catch (betterAuthError) {
      console.error(
        "Better Auth session check failed:",
        betterAuthError.message
      );
    }

    // ===================================================
    // 2. LEGACY JWT FALLBACK
    // ===================================================

    const authHeader =
      req.headers.authorization;

    if (
      !authHeader ||
      !authHeader.startsWith(
        "Bearer "
      )
    ) {
      return res.status(401).json({
        message:
          "Unauthorized access",
      });
    }

    const token =
      authHeader.substring(7);

    if (!token) {
      return res.status(401).json({
        message:
          "Authentication token is missing",
      });
    }

    // -----------------------------------------------
    // VERIFY JWT
    // -----------------------------------------------

    const decoded =
      jwt.verify(
        token,
        process.env.JWT_SECRET
      );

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

    if (
      !ObjectId.isValid(
        String(userId)
      )
    ) {
      return res.status(401).json({
        message:
          "Invalid user information",
      });
    }

    const user =
      await usersCollection.findOne({
        _id: new ObjectId(
          String(userId)
        ),
      });

    if (!user) {
      return res.status(401).json({
        message:
          "User account no longer exists",
      });
    }

    // -----------------------------------------------
    // BLOCK INACTIVE STORE MANAGER
    // -----------------------------------------------

    if (
      user.status === "inactive"
    ) {
      return res.status(403).json({
        message:
          "Your account has been deactivated. Please contact the administrator.",
      });
    }

    // -----------------------------------------------
    // NORMALIZE JWT USER
    // -----------------------------------------------

    req.user = {
      ...decoded,

      userId:
        String(userId),

      role:
        user.role,

      email:
        user.email,

      name:
        user.name,

      image:
        user.image ||
        user.photoURL ||
        null,

      authProvider:
        "jwt",
    };

    return next();
  } catch (error) {
    console.error(
      "Authentication verification failed:",
      error
    );

    return res.status(401).json({
      message:
        "Invalid or expired session. Please login again.",
    });
  }
}

module.exports = {
  verifyToken,
  configureAuthMiddleware,
};