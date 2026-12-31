const express = require("express");
const cors = require("cors");
const { MongoClient, ObjectId } = require("mongodb");
require("dotenv").config();

const { toNodeHandler } = require("better-auth/node");
const { auth } = require("./betterAuth");

const productRoutes = require("./routes/productRoutes");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const adminRoutes = require("./routes/adminRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const aiRoutes = require("./routes/aiRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const couponRoutes = require("./routes/couponRoutes");

const {
  configureAuthMiddleware,
  verifyToken,
} = require("./middleware/authMiddleware");

const {
  getStoreForManager,
} = require("./middleware/storeMiddleware");

const app = express();

const PORT = process.env.PORT || 5000;

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error("MONGODB_URI is missing in .env");
  process.exit(1);
}

const client = new MongoClient(MONGODB_URI);

configureAuthMiddleware(client);

const allowedOrigins = [
  "http://localhost:5173",
  "https://greenbasket-client-two.vercel.app",
];

app.use(
  cors({
    origin: function (origin, callback) {
      console.log("CORS REQUEST ORIGIN:", origin);

      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.error("CORS BLOCKED ORIGIN:", origin);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);

// =========================================
// BETTER AUTH
// =========================================
// Better Auth handler must be mounted before
// express.json() so Better Auth can read the
// request body correctly.
//
// Express 5 uses /*splat for catch-all routes.
app.all(
  "/api/better-auth/{*any}",
  toNodeHandler(auth)
);
// const betterAuthHandler = toNodeHandler(auth);

// // app.all(
// //   "/api/better-auth/{*any}",
// //   async (req, res, next) => {
// //     const originalSetHeader = res.setHeader.bind(res);

// //     res.setHeader = (name, value) => {
// //       if (String(name).toLowerCase() === "set-cookie") {
// //         console.log("BETTER AUTH SET-COOKIE:", value);
// //       }

// //       return originalSetHeader(name, value);
// //     };

//     try {
//       await betterAuthHandler(req, res);
//     } catch (error) {
//       next(error);
//     }
//   }
// );
// =========================================
// BODY PARSER
// =========================================

app.use(express.json());

// =========================================
// BASIC TEST ROUTES
// =========================================

app.get("/", (req, res) => {
  res.send("GreenBasket Server is running!");
});

app.get("/api/products/test", (req, res) => {
  res.json({
    message: "Product test route is working",
  });
});

app.get("/api/auth/test", (req, res) => {
  res.json({
    message: "Auth test route is working",
  });
});

// =========================================
// API ROUTES
// =========================================

app.use(
  "/api/products",
  productRoutes(client)
);

app.use(
  "/api/auth",
  authRoutes(client)
);

app.use(
  "/api/orders",
  orderRoutes(client)
);

app.use(
  "/api/reviews",
  reviewRoutes(client)
);

app.use(
  "/api/payments",
  paymentRoutes(client)
);

app.use(
  "/api/admin",
  adminRoutes(client)
);

app.use(
  "/api/categories",
  categoryRoutes(client)
);

app.use(
  "/api/ai",
  aiRoutes(client)
);

app.use(
  "/api/coupons",
  couponRoutes(client)
);

// =========================================
// DIRECT COD PAYMENT ROUTE
// =========================================

app.patch(
  "/api/orders/manager/:orderId/payment",
  verifyToken,
  getStoreForManager(client),
  async (req, res) => {
    try {
      const { orderId } = req.params;

      console.log(
        "COD PAYMENT REQUEST:",
        orderId
      );

      if (!ObjectId.isValid(orderId)) {
        return res.status(400).json({
          message: "Invalid order ID",
        });
      }

      const database = client.db("greenbasket");

      const ordersCollection =
        database.collection("orders");

      const storeId =
        req.storeId.toString();

      const order =
        await ordersCollection.findOne({
          _id: new ObjectId(orderId),
          "items.storeId": storeId,
        });

      if (!order) {
        return res.status(404).json({
          message:
            "Order not found for your assigned store",
        });
      }

      // COD ONLY
      if (
        String(
          order.paymentMethod || ""
        ).toLowerCase() !== "cod"
      ) {
        return res.status(400).json({
          message:
            "Only Cash on Delivery orders can be marked as paid manually",
        });
      }

      // MUST BE DELIVERED
      if (order.status !== "Delivered") {
        return res.status(400).json({
          message:
            "COD payment can only be marked as paid after the order is delivered",
        });
      }

      // PREVENT DUPLICATE PAYMENT
      if (
        String(
          order.paymentStatus || ""
        ).toLowerCase() === "paid"
      ) {
        return res.status(400).json({
          message:
            "This order is already marked as paid",
        });
      }

      const paidAt = new Date();

      const transactionId =
        `COD-${order._id
          .toString()
          .slice(-8)
          .toUpperCase()}`;

      const result =
        await ordersCollection.updateOne(
          {
            _id: new ObjectId(orderId),
            "items.storeId": storeId,
            paymentMethod: "cod",
            paymentStatus: {
              $ne: "Paid",
            },
          },
          {
            $set: {
              paymentStatus: "Paid",
              transactionId,
              paidAt,
              updatedAt: paidAt,
            },
          }
        );

      if (result.modifiedCount === 0) {
        return res.status(400).json({
          message:
            "COD payment status was not changed",
        });
      }

      console.log(
        "COD PAYMENT SUCCESS:",
        transactionId
      );

      return res.status(200).json({
        message:
          "COD payment marked as paid successfully",
        paymentStatus: "Paid",
        transactionId,
        paidAt,
      });
    } catch (error) {
      console.error(
        "COD payment error:",
        error
      );

      return res.status(500).json({
        message:
          "Failed to mark COD payment as paid",
      });
    }
  }
);

// =========================================
// 404
// =========================================

app.use((req, res) => {
  res.status(404).json({
    message: "API route not found",
    path: req.originalUrl,
  });
});

// =========================================
// START SERVER
// =========================================

async function startServer() {
  try {
    await client.connect();

    console.log(
      "MongoDB connected successfully!"
    );

    app.listen(PORT, () => {
      console.log(
        `GreenBasket server running on port ${PORT}`
      );
    });
  } catch (error) {
    console.error(
      "MongoDB connection failed:",
      error
    );
  }
}

startServer();