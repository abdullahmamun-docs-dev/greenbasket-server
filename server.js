const express = require("express");
const cors = require("cors");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const productRoutes = require("./routes/productRoutes");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const adminRoutes = require("./routes/adminRoutes");

const app = express();

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;
const categoryRoutes = require("./routes/categoryRoutes");

const aiRoutes = require("./routes/aiRoutes");
const {
  configureAuthMiddleware,
} = require("./middleware/authMiddleware");

if (!MONGODB_URI) {
  console.error(
    "MONGODB_URI is missing in .env"
  );

  process.exit(1);
}

const client = new MongoClient(
  MONGODB_URI
);
configureAuthMiddleware(client);

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json());

app.get("/", (req, res) => {
  res.send(
    "GreenBasket Server is running!"
  );
});

app.get(
  "/api/products/test",
  (req, res) => {
    res.json({
      message:
        "Product test route is working",
    });
  }
);

app.get(
  "/api/auth/test",
  (req, res) => {
    res.json({
      message:
        "Auth test route is working",
    });
  }
);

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
app.use("/api/ai", aiRoutes(client));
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