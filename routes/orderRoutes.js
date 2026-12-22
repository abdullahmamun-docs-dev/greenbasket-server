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
  // MARK COD ORDER AS PAID
  // =====================================================

  router.patch(
    "/manager/:orderId/payment",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const {
          orderId,
        } = req.params;

        console.log(
          "COD PAYMENT REQUEST:",
          orderId
        );

        // Validate order ID
        if (
          !ObjectId.isValid(orderId)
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

        const storeId =
          req.storeId.toString();

        // Find order belonging to manager's store
        const order =
          await ordersCollection.findOne({
            _id:
              new ObjectId(orderId),

            "items.storeId":
              storeId,
          });

        if (!order) {
          return res.status(404).json({
            message:
              "Order not found for your assigned store",
          });
        }

        // =================================================
        // COD ORDERS ONLY
        // =================================================

        const paymentMethod =
          String(
            order.paymentMethod || ""
          ).toLowerCase();

        if (
          paymentMethod !== "cod"
        ) {
          return res.status(400).json({
            message:
              "Only Cash on Delivery orders can be marked as paid manually",
          });
        }

        // =================================================
        // ORDER MUST BE DELIVERED
        // =================================================

        if (
          order.status !== "Delivered"
        ) {
          return res.status(400).json({
            message:
              "COD payment can only be marked as paid after the order is delivered",
          });
        }

        // =================================================
        // PREVENT DUPLICATE PAYMENT
        // =================================================

        const currentPaymentStatus =
          String(
            order.paymentStatus || ""
          ).toLowerCase();

        if (
          currentPaymentStatus === "paid"
        ) {
          return res.status(400).json({
            message:
              "This order is already marked as paid",
          });
        }

        // =================================================
        // PAYMENT DETAILS
        // =================================================

        const paidAt =
          new Date();

        const paymentReference =
          `COD-${order._id
            .toString()
            .slice(-8)
            .toUpperCase()}`;

        // =================================================
        // UPDATE PAYMENT
        // =================================================

        const result =
          await ordersCollection.updateOne(
            {
              _id:
                new ObjectId(orderId),

              "items.storeId":
                storeId,

              paymentMethod:
                "cod",

              paymentStatus: {
                $ne: "Paid",
              },
            },
            {
              $set: {
                paymentStatus:
                  "Paid",

                paidAt,

                transactionId:
                  paymentReference,

                updatedAt:
                  paidAt,
              },
            }
          );

        if (
          result.modifiedCount === 0
        ) {
          return res.status(400).json({
            message:
              "COD payment status was not changed",
          });
        }

        console.log(
          "COD PAYMENT MARKED AS PAID:",
          paymentReference
        );

        return res.status(200).json({
          message:
            "COD payment marked as paid successfully",

          paymentStatus:
            "Paid",

          transactionId:
            paymentReference,

          paidAt,
        });
      } catch (error) {
        console.error(
          "Mark COD payment as paid error:",
          error
        );

        return res.status(500).json({
          message:
            "Failed to mark COD payment as paid",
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
            _id:
              new ObjectId(orderId),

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
              _id:
                new ObjectId(orderId),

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
          result.modifiedCount === 0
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
              _id:
                order._id,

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

        const productMap =
          new Map(
            products.map(
              (product) => [
                product._id.toString(),
                product,
              ]
            )
          );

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
            _id:
              new ObjectId(orderId),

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
            _id:
              new ObjectId(orderId),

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
  // CREATE ORDER - SECURE VERSION
  // =====================================================

  router.post(
    "/",
    verifyToken,
    async (req, res) => {
      try {
        console.log(
          "CREATE ORDER REQUEST"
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

        // =================================================
        // BASIC VALIDATION
        // =================================================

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

        const allowedPaymentMethods = [
          "cod",
          "stripe",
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

        const productsCollection =
          database.collection("products");

        const ordersCollection =
          database.collection("orders");

        const couponsCollection =
          database.collection("coupons");

        // =================================================
        // PRODUCT IDS & QUANTITIES
        // =================================================

        const requestedItems =
          order.items.map((item) => ({
            productId: String(
              item.productId || ""
            ),
            quantity: Number(
              item.quantity || 0
            ),
          }));

        for (const item of requestedItems) {
          if (
            !ObjectId.isValid(
              item.productId
            )
          ) {
            return res.status(400).json({
              message:
                "Invalid product ID in order",
            });
          }

          if (
            !Number.isInteger(
              item.quantity
            ) ||
            item.quantity <= 0
          ) {
            return res.status(400).json({
              message:
                "Product quantity must be a positive integer",
            });
          }
        }

        // =================================================
        // FETCH REAL PRODUCTS
        // =================================================

        const productIds =
          requestedItems.map(
            (item) =>
              new ObjectId(
                item.productId
              )
          );

        const products =
          await productsCollection
            .find({
              _id: {
                $in: productIds,
              },
            })
            .toArray();

        if (
          products.length !==
          requestedItems.length
        ) {
          return res.status(400).json({
            message:
              "One or more products are no longer available",
          });
        }

        const productMap =
          new Map(
            products.map((product) => [
              product._id.toString(),
              product,
            ])
          );

        // =================================================
        // BUILD TRUSTED ORDER ITEMS
        // =================================================

        const trustedItems = [];

        let originalTotal = 0;
        let subtotal = 0;

        for (const requestedItem of requestedItems) {
          const product =
            productMap.get(
              requestedItem.productId
            );

          if (!product) {
            return res.status(400).json({
              message:
                "Product not found",
            });
          }

          const stock =
            Number(product.stock || 0);

          if (
            stock < requestedItem.quantity
          ) {
            return res.status(400).json({
              message:
                `${product.name || "Product"} does not have enough stock`,
            });
          }

          const originalPrice =
            Number(product.price || 0);

          const discountedPrice =
            Number(
              product.discountedPrice || 0
            );

          const finalPrice =
            discountedPrice > 0 &&
            discountedPrice < originalPrice
              ? discountedPrice
              : originalPrice;

          if (finalPrice <= 0) {
            return res.status(400).json({
              message:
                `${product.name || "Product"} has an invalid price`,
            });
          }

          const quantity =
            requestedItem.quantity;

          originalTotal +=
            originalPrice * quantity;

          subtotal +=
            finalPrice * quantity;

          trustedItems.push({
            productId:
              product._id.toString(),

            image:
              product.image ||
              product.imageUrl ||
              null,

            storeId:
              product.storeId || null,

            storeName:
              product.storeName ||
              "GreenBasket Store",

            name:
              product.name ||
              "Product",

            quantity,

            price:
              finalPrice,

            originalPrice,

            discountedPrice:
              discountedPrice > 0 &&
              discountedPrice < originalPrice
                ? discountedPrice
                : null,
          });
        }

        // =================================================
        // PRODUCT DISCOUNT
        // =================================================

        const productDiscount =
          Math.max(
            0,
            originalTotal - subtotal
          );

        // =================================================
        // COUPON VALIDATION
        // =================================================

        let couponCode = null;
        let couponDiscount = 0;

        if (
          order.couponCode &&
          String(
            order.couponCode
          ).trim()
        ) {
          couponCode =
            String(
              order.couponCode
            )
              .trim()
              .toUpperCase();

          const coupon =
            await couponsCollection.findOne({
              code: couponCode,
            });

          if (!coupon) {
            return res.status(400).json({
              message:
                "Invalid coupon code",
            });
          }

          if (!coupon.isActive) {
            return res.status(400).json({
              message:
                "This coupon is currently inactive",
            });
          }

          if (
            coupon.expiresAt &&
            new Date(
              coupon.expiresAt
            ) < new Date()
          ) {
            return res.status(400).json({
              message:
                "This coupon has expired",
            });
          }

          const usageLimit =
            Number(
              coupon.usageLimit || 0
            );

          const usedCount =
            Number(
              coupon.usedCount || 0
            );

          if (
            usageLimit > 0 &&
            usedCount >= usageLimit
          ) {
            return res.status(400).json({
              message:
                "This coupon usage limit has been reached",
            });
          }

          const minOrderAmount =
            Number(
              coupon.minOrderAmount || 0
            );

          if (
            subtotal < minOrderAmount
          ) {
            return res.status(400).json({
              message:
                `Minimum order amount for this coupon is ৳${minOrderAmount}`,
            });
          }

          const couponValue =
            Number(
              coupon.value || 0
            );

          if (
            couponValue <= 0
          ) {
            return res.status(400).json({
              message:
                "Invalid coupon value",
            });
          }

          if (
            coupon.type ===
            "percentage"
          ) {
            couponDiscount =
              (subtotal *
                couponValue) /
              100;
          } else if (
            coupon.type === "fixed"
          ) {
            couponDiscount =
              couponValue;
          }

          const maxDiscount =
            Number(
              coupon.maxDiscount || 0
            );

          if (
            maxDiscount > 0 &&
            couponDiscount >
              maxDiscount
          ) {
            couponDiscount =
              maxDiscount;
          }

          couponDiscount =
            Math.min(
              Math.max(
                0,
                couponDiscount
              ),
              subtotal
            );

          couponDiscount =
            Math.round(
              couponDiscount * 100
            ) / 100;
        }

        // =================================================
        // DELIVERY
        // =================================================

        const deliveryCharge =
          trustedItems.length > 0
            ? 60
            : 0;

        // =================================================
        // FINAL TOTAL
        // =================================================

        const totalDiscount =
          productDiscount +
          couponDiscount;

        const total =
          Math.max(
            0,
            subtotal -
              couponDiscount +
              deliveryCharge
          );

        // =================================================
        // RESERVE COUPON USAGE
        // =================================================

        if (couponCode) {
          const couponUpdate =
            await couponsCollection.updateOne(
              {
                code: couponCode,
                isActive: true,
                $or: [
                  {
                    usageLimit: {
                      $exists: false,
                    },
                  },
                  {
                    usageLimit: 0,
                  },
                  {
                    $expr: {
                      $lt: [
                        "$usedCount",
                        "$usageLimit",
                      ],
                    },
                  },
                ],
              },
              {
                $inc: {
                  usedCount: 1,
                },

                $set: {
                  updatedAt:
                    new Date(),
                },
              }
            );

          if (
            couponUpdate.modifiedCount ===
            0
          ) {
            return res.status(400).json({
              message:
                "This coupon is no longer available",
            });
          }
        }

        // =================================================
        // CREATE SECURE ORDER
        // =================================================

        const now =
          new Date();

        const newOrder = {
          items:
            trustedItems,

          originalTotal,

          subtotal,

          productDiscount,

          couponCode,

          couponDiscount,

          discount:
            totalDiscount,

          deliveryCharge,

          total,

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
            now,

          updatedAt:
            now,
        };

        console.log(
          "Saving secure order:",
          {
            userId:
              newOrder.userId,

            subtotal:
              newOrder.subtotal,

            couponCode:
              newOrder.couponCode,

            couponDiscount:
              newOrder.couponDiscount,

            total:
              newOrder.total,
          }
        );

        const result =
          await ordersCollection.insertOne(
            newOrder
          );

        console.log(
          "Order created:",
          result.insertedId.toString()
        );

        return res.status(201).json({
          message:
            "Order created successfully",

          orderId:
            result.insertedId,

          subtotal,

          productDiscount,

          couponCode,

          couponDiscount,

          deliveryCharge,

          total,
        });
      } catch (error) {
        console.error(
          "Create order error:",
          error
        );

        return res.status(500).json({
          message:
            "Failed to create order",
        });
      }
    }
  );

  // =====================================================
  // RETURN ROUTER
  // =====================================================

  return router;
}

module.exports = orderRoutes;