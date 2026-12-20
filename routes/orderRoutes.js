const express = require("express");
const { ObjectId } = require("mongodb");

const {
  verifyToken,
} = require("../middleware/authMiddleware");

const {
  getStoreForManager,
} = require("../middleware/storeMiddleware");

function orderRoutes(client) {
  const router = express.Router();

  console.log("ORDER ROUTES LOADED");

  // =====================================================
  // TEST
  // =====================================================

  router.get("/test", (req, res) => {
    res.json({
      message: "Order route is working",
    });
  });

  // =====================================================
  // MANAGER DASHBOARD STATISTICS
  // =====================================================

  router.get(
    "/manager/stats",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const database = client.db("greenbasket");

        const productsCollection =
          database.collection("products");

        const ordersCollection =
          database.collection("orders");

        const storeId =
          req.storeId.toString();

        // =================================================
        // PRODUCT STATISTICS
        // =================================================

        const products =
          await productsCollection
            .find({
              storeId,
            })
            .toArray();

        const totalProducts =
          products.length;

        const availableProducts =
          products.filter(
            (product) =>
              Number(product.stock || 0) > 0 &&
              product.availability !== "Out of Stock" &&
              product.availability !== false
          ).length;

        const lowStockProducts =
          products.filter((product) => {
            const stock =
              Number(product.stock || 0);

            return (
              stock > 0 &&
              stock <= 5
            );
          }).length;

        const outOfStockProducts =
          products.filter(
            (product) =>
              Number(product.stock || 0) <= 0
          ).length;

        // =================================================
        // ORDER STATISTICS
        // =================================================

        const orders =
          await ordersCollection
            .find({
              "items.storeId": storeId,
            })
            .sort({
              createdAt: -1,
            })
            .toArray();

        const totalOrders =
          orders.length;

        const pendingOrders =
          orders.filter(
            (order) =>
              order.status === "pending"
          ).length;

        const completedOrders =
          orders.filter(
            (order) =>
              order.status === "Delivered"
          ).length;

        // =================================================
        // STORE SALES
        // Only Delivered orders are counted as sales.
        // =================================================

        const totalSales =
          orders.reduce(
            (total, order) => {
              if (
                order.status !== "Delivered"
              ) {
                return total;
              }

              const storeSales =
                (order.items || [])
                  .filter(
                    (item) =>
                      String(item.storeId) ===
                      String(storeId)
                  )
                  .reduce(
                    (sum, item) => {
                      const price =
                        Number(
                          item.price || 0
                        );

                      const quantity =
                        Number(
                          item.quantity || 0
                        );

                      return (
                        sum +
                        price * quantity
                      );
                    },
                    0
                  );

              return (
                total + storeSales
              );
            },
            0
          );

        res.status(200).json({
          totalProducts,
          availableProducts,
          lowStockProducts,
          outOfStockProducts,
          totalOrders,
          pendingOrders,
          completedOrders,
          totalSales,
        });
      } catch (error) {
        console.error(
          "Get manager dashboard stats error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to fetch manager dashboard statistics",
        });
      }
    }
  );

  // =====================================================
  // MANAGER ORDERS
  // =====================================================

  router.get(
    "/manager",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const database =
          client.db("greenbasket");

        const ordersCollection =
          database.collection("orders");

        const storeId =
          req.storeId.toString();

        const orders =
          await ordersCollection
            .find({
              "items.storeId": storeId,
            })
            .sort({
              createdAt: -1,
            })
            .toArray();

        const managerOrders =
          orders.map((order) => ({
            ...order,

            items: (
              order.items || []
            ).filter(
              (item) =>
                String(item.storeId) ===
                String(storeId)
            ),
          }));

        res.status(200).json(
          managerOrders
        );
      } catch (error) {
        console.error(
          "Get manager orders error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to fetch manager orders",
        });
      }
    }
  );

  // =====================================================
  // UPDATE MANAGER ORDER STATUS
  // =====================================================

  router.patch(
    "/manager/:orderId/status",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const {
          orderId,
        } = req.params;

        const {
          status,
        } = req.body;

        const allowedStatuses = [
          "pending",
          "confirm",
          "cancelled",
          "Ready for Delivery",
          "Out for Delivery",
          "Delivered",
        ];

        if (
          !ObjectId.isValid(orderId)
        ) {
          return res.status(400).json({
            message:
              "Invalid order ID",
          });
        }

        if (
          !allowedStatuses.includes(
            status
          )
        ) {
          return res.status(400).json({
            message:
              "Invalid order status",
          });
        }

        const database =
          client.db("greenbasket");

        const ordersCollection =
          database.collection("orders");

        const storeId =
          req.storeId.toString();

        const order =
          await ordersCollection.findOne({
            _id: new ObjectId(
              orderId
            ),
            "items.storeId":
              storeId,
          });

        if (!order) {
          return res.status(404).json({
            message:
              "Order not found for your assigned store",
          });
        }

        const currentStatus =
          order.status;

        // =================================================
        // VALID STATUS TRANSITIONS
        // =================================================

        const validTransitions = {
          pending: [
            "confirm",
            "cancelled",
          ],

          confirm: [
            "Ready for Delivery",
          ],

          "Ready for Delivery": [
            "Out for Delivery",
          ],

          "Out for Delivery": [
            "Delivered",
          ],

          Delivered: [],

          cancelled: [],
        };

        const nextStatuses =
          validTransitions[
            currentStatus
          ] || [];

        if (
          !nextStatuses.includes(
            status
          )
        ) {
          return res.status(400).json({
            message:
              `Cannot change order status from "${currentStatus}" to "${status}"`,
          });
        }

        const result =
          await ordersCollection.updateOne(
            {
              _id: new ObjectId(
                orderId
              ),
              "items.storeId":
                storeId,
            },
            {
              $set: {
                status,
                updatedAt:
                  new Date(),
              },
            }
          );

        if (
          result.modifiedCount ===
          0
        ) {
          return res.status(400).json({
            message:
              "Order status was not changed",
          });
        }

        res.status(200).json({
          message:
            "Order status updated successfully",
          status,
        });
      } catch (error) {
        console.error(
          "Update manager order status error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to update order status",
        });
      }
    }
  );

  // =====================================================
  // ADMIN TRANSACTIONS
  // =====================================================

  router.get(
    "/admin/transactions",
    verifyToken,
    async (req, res) => {
      try {
        if (
          req.user.role !== "Admin"
        ) {
          return res.status(403).json({
            message:
              "Only Admins can access transactions",
          });
        }

        const database =
          client.db("greenbasket");

        const ordersCollection =
          database.collection("orders");

        const usersCollection =
          database.collection("users");

        const orders =
          await ordersCollection
            .find({})
            .sort({
              createdAt: -1,
            })
            .toArray();

        const userIds = [
          ...new Set(
            orders
              .map((order) =>
                String(
                  order.userId || ""
                )
              )
              .filter(Boolean)
          ),
        ];

        const users =
          userIds.length > 0
            ? await usersCollection
                .find({
                  _id: {
                    $in: userIds
                      .filter((id) =>
                        ObjectId.isValid(id)
                      )
                      .map(
                        (id) =>
                          new ObjectId(id)
                      ),
                  },
                })
                .project({
                  password: 0,
                })
                .toArray()
            : [];

        const userMap =
          new Map(
            users.map((user) => [
              user._id.toString(),
              user,
            ])
          );

        const transactions =
          orders.map((order) => {
            const customer =
              userMap.get(
                String(
                  order.userId
                )
              );

            return {
              _id: order._id,

              orderId:
                order._id.toString(),

              transactionId:
                order.transactionId ||
                null,

              customer: {
                id:
                  order.userId ||
                  null,

                name:
                  customer?.name ||
                  order.deliveryAddress
                    ?.name ||
                  "Unknown Customer",

                email:
                  customer?.email ||
                  "N/A",
              },

              amount:
                Number(
                  order.total || 0
                ),

              paymentMethod:
                order.paymentMethod ||
                "cod",

              paymentStatus:
                String(
                  order.paymentStatus ||
                  "unpaid"
                ).toLowerCase(),

              orderStatus:
                order.status ||
                "pending",

              createdAt:
                order.createdAt ||
                null,

              paidAt:
                order.paidAt ||
                null,
            };
          });

        const totalTransactions =
          transactions.length;

        const paidTransactions =
          transactions.filter(
            (transaction) =>
              transaction.paymentStatus ===
              "paid"
          ).length;

        const unpaidTransactions =
          transactions.filter(
            (transaction) =>
              transaction.paymentStatus !==
              "paid"
          ).length;

        const totalRevenue =
          transactions.reduce(
            (total, transaction) => {
              if (
                transaction.paymentStatus !==
                "paid"
              ) {
                return total;
              }

              return (
                total +
                transaction.amount
              );
            },
            0
          );

        res.status(200).json({
          transactions,

          summary: {
            totalTransactions,
            paidTransactions,
            unpaidTransactions,
            totalRevenue,
          },
        });
      } catch (error) {
        console.error(
          "Get admin transactions error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to fetch admin transactions",
        });
      }
    }
  );

  // =====================================================
  // CUSTOMER ORDERS
  // =====================================================

  router.get(
    "/user/:userId",
    verifyToken,
    async (req, res) => {
      try {
        const {
          userId,
        } = req.params;

        if (
          req.user.userId !==
          String(userId)
        ) {
          return res.status(403).json({
            message:
              "You are not allowed to access these orders",
          });
        }

        const database =
          client.db("greenbasket");

        const ordersCollection =
          database.collection("orders");

        const productsCollection =
          database.collection("products");

        const orders =
          await ordersCollection
            .find({
              userId:
                req.user.userId,
            })
            .sort({
              createdAt: -1,
            })
            .toArray();

        // =================================================
        // GET PRODUCT IDS FROM ORDER ITEMS
        // =================================================

        const productIds = [
          ...new Set(
            orders
              .flatMap(
                (order) =>
                  order.items || []
              )
              .map(
                (item) =>
                  String(
                    item.productId || ""
                  )
              )
              .filter((id) =>
                ObjectId.isValid(id)
              )
          ),
        ];

        // =================================================
        // FETCH PRODUCTS
        // =================================================

        const products =
          productIds.length > 0
            ? await productsCollection
                .find({
                  _id: {
                    $in: productIds.map(
                      (id) =>
                        new ObjectId(id)
                    ),
                  },
                })
                .project({
                  image: 1,
                  name: 1,
                  price: 1,
                  discountedPrice: 1,
                })
                .toArray()
            : [];

        // =================================================
        // CREATE PRODUCT MAP
        // =================================================

        const productMap =
          new Map(
            products.map(
              (product) => [
                product._id.toString(),
                product,
              ]
            )
          );

        // =================================================
        // ADD PRODUCT IMAGE TO ORDER ITEMS
        // =================================================

        const enrichedOrders =
          orders.map(
            (order) => ({
              ...order,

              items: (
                order.items || []
              ).map(
                (item) => {
                  const product =
                    productMap.get(
                      String(
                        item.productId ||
                          ""
                      )
                    );

                  return {
                    ...item,

                    image:
                      item.image ||
                      product?.image ||
                      null,

                    name:
                      item.name ||
                      product?.name ||
                      "Product",

                    price:
                      item.price ??
                      product?.discountedPrice ??
                      product?.price ??
                      0,
                  };
                }
              ),
            })
          );

        res.status(200).json(
          enrichedOrders
        );
      } catch (error) {
        console.error(
          "Get user orders error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to fetch orders",
        });
      }
    }
  );

  // =====================================================
  // CANCEL CUSTOMER ORDER
  // =====================================================

  router.patch(
    "/:orderId/cancel",
    verifyToken,
    async (req, res) => {
      try {
        const {
          orderId,
        } = req.params;

        if (
          !ObjectId.isValid(
            orderId
          )
        ) {
          return res.status(400).json({
            message:
              "Invalid order ID",
          });
        }

        const database =
          client.db("greenbasket");

        const ordersCollection =
          database.collection("orders");

        const order =
          await ordersCollection.findOne({
            _id: new ObjectId(
              orderId
            ),
            userId:
              req.user.userId,
          });

        if (!order) {
          return res.status(404).json({
            message:
              "Order not found",
          });
        }

        if (
          order.status !==
          "pending"
        ) {
          return res.status(400).json({
            message:
              "Only pending orders can be cancelled",
          });
        }

        await ordersCollection.updateOne(
          {
            _id: new ObjectId(
              orderId
            ),
            userId:
              req.user.userId,
          },
          {
            $set: {
              status:
                "cancelled",
              updatedAt:
                new Date(),
            },
          }
        );

        res.status(200).json({
          message:
            "Order cancelled successfully",
        });
      } catch (error) {
        console.error(
          "Cancel order error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to cancel order",
        });
      }
    }
  );

  // =====================================================
  // CREATE ORDER
  // =====================================================

  router.post(
    "/",
    verifyToken,
    async (req, res) => {
      try {
        console.log(
          "CREATE ORDER REQUEST"
        );

        console.log(
          "Authenticated user:",
          req.user
        );

        const order =
          req.body;

        const authenticatedUserId =
          req.user?.userId;

        if (!authenticatedUserId) {
          return res.status(401).json({
            message:
              "Authenticated user ID is missing",
          });
        }

        if (
          !order.items ||
          !Array.isArray(order.items) ||
          order.items.length === 0
        ) {
          return res.status(400).json({
            message:
              "Order must contain at least one item",
          });
        }

        if (
          !order.deliveryAddress ||
          !order.deliveryAddress.name ||
          !order.deliveryAddress.phone ||
          !order.deliveryAddress.address
        ) {
          return res.status(400).json({
            message:
              "Complete delivery address is required",
          });
        }

        // =================================================
        // PAYMENT METHOD VALIDATION
        // =================================================

        const allowedPaymentMethods = [
          "cod",
          "sslcommerz",
        ];

        const paymentMethod =
          String(
            order.paymentMethod || "cod"
          ).toLowerCase();

        if (
          !allowedPaymentMethods.includes(
            paymentMethod
          )
        ) {
          return res.status(400).json({
            message:
              "Invalid payment method",
          });
        }

        const database =
          client.db("greenbasket");

        const ordersCollection =
          database.collection("orders");

        const newOrder = {
          items:
            order.items,

          subtotal:
            Number(
              order.subtotal || 0
            ),

          discount:
            Number(
              order.discount || 0
            ),

          deliveryCharge:
            Number(
              order.deliveryCharge || 0
            ),

          total:
            Number(
              order.total || 0
            ),

          deliveryAddress:
            order.deliveryAddress,

          paymentMethod,

          userId:
            String(
              authenticatedUserId
            ),

          status:
            "pending",

          paymentStatus:
            "unpaid",

          createdAt:
            new Date(),

          updatedAt:
            new Date(),
        };

        console.log(
          "Saving order for user:",
          newOrder.userId
        );

        const result =
          await ordersCollection.insertOne(
            newOrder
          );

        console.log(
          "Order created:",
          result.insertedId.toString()
        );

        res.status(201).json({
          message:
            "Order created successfully",

          orderId:
            result.insertedId,
        });
      } catch (error) {
        console.error(
          "Create order error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to create order",
        });
      }
    }
  );

  return router;
}

module.exports = orderRoutes;