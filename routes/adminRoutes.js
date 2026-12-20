const express = require("express");
const { ObjectId } = require("mongodb");

const {
    verifyToken,
} = require("../middleware/authMiddleware");

const adminRoutes = (client) => {
    const router = express.Router();

    const db =
        client.db("greenbasket");

    const usersCollection =
        db.collection("users");

    const storesCollection =
        db.collection("stores");

    const productsCollection =
        db.collection("products");

    const ordersCollection =
        db.collection("orders");

    // =========================================
    // ADMIN AUTHORIZATION
    // =========================================

    const verifyAdmin = (
        req,
        res,
        next
    ) => {
        if (!req.user) {
            return res.status(401).json({
                message:
                    "Unauthorized access",
            });
        }

        if (
            req.user.role !== "Admin"
        ) {
            return res.status(403).json({
                message:
                    "Admin access required",
            });
        }

        next();
    };

    // =========================================
    // ADMIN OVERVIEW
    // =========================================

    router.get(
        "/overview",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                const [
                    totalUsers,
                    totalStores,
                    activeStores,
                    totalProducts,
                    totalOrders,
                    pendingOrders,
                    completedOrders,
                    paidOrders,
                    recentOrders,
                ] = await Promise.all([
                    usersCollection.countDocuments(),

                    storesCollection.countDocuments(),

                    storesCollection.countDocuments({
                        status: "active",
                    }),

                    productsCollection.countDocuments(),

                    ordersCollection.countDocuments(),

                    ordersCollection.countDocuments({
                        status: "pending",
                    }),

                    ordersCollection.countDocuments({
                        status: "Delivered",
                    }),

                    ordersCollection.countDocuments({
                        paymentStatus: {
                            $regex: /^paid$/i,
                        },
                    }),

                    ordersCollection
                        .find({})
                        .sort({
                            createdAt: -1,
                        })
                        .limit(6)
                        .toArray(),
                ]);

                // =====================================
                // TOTAL PLATFORM SALES
                // Only paid orders are counted.
                // =====================================

                const salesResult =
                    await ordersCollection
                        .aggregate([
                            {
                                $match: {
                                    paymentStatus: {
                                        $regex: /^paid$/i,
                                    },
                                },
                            },
                            {
                                $group: {
                                    _id: null,
                                    totalSales: {
                                        $sum: {
                                            $convert: {
                                                input:
                                                    "$total",
                                                to: "double",
                                                onError: 0,
                                                onNull: 0,
                                            },
                                        },
                                    },
                                },
                            },
                        ])
                        .toArray();

                const totalSales =
                    salesResult[0]
                        ?.totalSales || 0;

                // =====================================
                // STORE MANAGER STATISTICS
                // =====================================

                const managerCount =
                    await usersCollection.countDocuments(
                        {
                            role: "Store Manager",
                        }
                    );

                const activeManagers =
                    await usersCollection.countDocuments(
                        {
                            role: "Store Manager",
                            status: {
                                $ne: "inactive",
                            },
                        }
                    );

                res.status(200).json({
                    stats: {
                        totalUsers,
                        totalStores,
                        activeStores,
                        totalProducts,
                        totalOrders,
                        pendingOrders,
                        completedOrders,
                        paidOrders,
                        totalSales,
                        totalManagers:
                            managerCount,
                        activeManagers,
                    },

                    recentOrders,
                });
            } catch (error) {
                console.error(
                    "Failed to load admin overview:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to load admin dashboard data",
                });
            }
        }
    );

    // =========================================
    // GET ALL USERS
    // =========================================

    router.get(
        "/users",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                const users =
                    await usersCollection
                        .find(
                            {},
                            {
                                projection: {
                                    password: 0,
                                    passwordHash: 0,
                                },
                            }
                        )
                        .sort({
                            createdAt: -1,
                        })
                        .toArray();

                res.status(200).json({
                    users,
                });
            } catch (error) {
                console.error(
                    "Failed to load users:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to load users",
                });
            }
        }
    );

    // =========================================
    // UPDATE USER STATUS
    // =========================================

    router.patch(
        "/users/:id/status",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                const { id } =
                    req.params;

                const { status } =
                    req.body;

                if (
                    !["active", "inactive"].includes(
                        status
                    )
                ) {
                    return res.status(400).json({
                        message:
                            "Invalid user status",
                    });
                }

                if (
                    !ObjectId.isValid(id)
                ) {
                    return res.status(400).json({
                        message:
                            "Invalid user ID",
                    });
                }

                const user =
                    await usersCollection.findOne(
                        {
                            _id: new ObjectId(id),
                        }
                    );

                if (!user) {
                    return res.status(404).json({
                        message:
                            "User not found",
                    });
                }

                // Admin account cannot be disabled.
                if (
                    user.role === "Admin"
                ) {
                    return res.status(403).json({
                        message:
                            "Admin accounts cannot be deactivated",
                    });
                }

                // Only Store Managers can be
                // activated/deactivated here.
                if (
                    user.role !==
                    "Store Manager"
                ) {
                    return res.status(400).json({
                        message:
                            "Only Store Manager status can be changed",
                    });
                }

                const result =
                    await usersCollection.updateOne(
                        {
                            _id: new ObjectId(id),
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
                    result.matchedCount === 0
                ) {
                    return res.status(404).json({
                        message:
                            "User not found",
                    });
                }

                res.status(200).json({
                    message:
                        `Store Manager ${status === "active"
                            ? "activated"
                            : "deactivated"
                        } successfully`,
                    status,
                });
            } catch (error) {
                console.error(
                    "Failed to update user status:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to update user status",
                });
            }
        }
    );
    // =========================================
    // GET ACTIVE STORE MANAGERS
    // =========================================

    router.get(
        "/managers",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                const managers =
                    await usersCollection
                        .find(
                            {
                                role: "Store Manager",
                                status: {
                                    $ne: "inactive",
                                },
                            },
                            {
                                projection: {
                                    password: 0,
                                    passwordHash: 0,
                                },
                            }
                        )
                        .sort({
                            name: 1,
                            createdAt: -1,
                        })
                        .toArray();

                res.status(200).json({
                    managers,
                });
            } catch (error) {
                console.error(
                    "Failed to load store managers:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to load store managers",
                });
            }
        }
    );

    // =========================================
    // ASSIGN / CHANGE STORE MANAGER
    // =========================================

    router.patch(
        "/stores/:id/manager",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                const { id } = req.params;
                const { managerId } = req.body;

                if (!ObjectId.isValid(id)) {
                    return res.status(400).json({
                        message:
                            "Invalid store ID",
                    });
                }

                const store =
                    await storesCollection.findOne({
                        _id: new ObjectId(id),
                    });

                if (!store) {
                    return res.status(404).json({
                        message:
                            "Store not found",
                    });
                }

                // =====================================
                // UNASSIGN MANAGER
                // =====================================

                if (
                    managerId === null ||
                    managerId === "" ||
                    typeof managerId === "undefined"
                ) {
                    await storesCollection.updateOne(
                        {
                            _id: new ObjectId(id),
                        },
                        {
                            $unset: {
                                managerId: "",
                            },
                            $set: {
                                updatedAt:
                                    new Date(),
                            },
                        }
                    );

                    return res.status(200).json({
                        message:
                            "Store manager removed successfully",
                        manager: null,
                    });
                }

                // =====================================
                // VALIDATE MANAGER ID
                // =====================================

                if (!ObjectId.isValid(managerId)) {
                    return res.status(400).json({
                        message:
                            "Invalid manager ID",
                    });
                }

                // =====================================
                // CHECK MANAGER
                // =====================================

                const manager =
                    await usersCollection.findOne({
                        _id: new ObjectId(managerId),
                        role: "Store Manager",
                    });

                if (!manager) {
                    return res.status(404).json({
                        message:
                            "Store Manager not found",
                    });
                }

                // =====================================
                // ONLY ACTIVE MANAGERS CAN BE ASSIGNED
                // =====================================

                if (
                    manager.status === "inactive"
                ) {
                    return res.status(400).json({
                        message:
                            "Inactive Store Managers cannot be assigned",
                    });
                }

                // =====================================
                // ASSIGN MANAGER
                // =====================================

                await storesCollection.updateOne(
                    {
                        _id: new ObjectId(id),
                    },
                    {
                        $set: {
                            managerId:
                                new ObjectId(
                                    managerId
                                ),
                            updatedAt:
                                new Date(),
                        },
                    }
                );

                res.status(200).json({
                    message:
                        "Store manager assigned successfully",
                    manager: {
                        _id: manager._id,
                        name:
                            manager.name ||
                            manager.displayName ||
                            "Store Manager",
                        email:
                            manager.email ||
                            "",
                        role:
                            manager.role,
                    },
                });
            } catch (error) {
                console.error(
                    "Failed to assign store manager:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to assign store manager",
                });
            }
        }
    );
    // =========================================
    // GET ALL STORES
    // =========================================

    router.get(
        "/stores",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                const stores =
                    await storesCollection
                        .aggregate([
                            {
                                $lookup: {
                                    from: "users",
                                    localField:
                                        "managerId",
                                    foreignField:
                                        "_id",
                                    as: "manager",
                                },
                            },
                            {
                                $unwind: {
                                    path: "$manager",
                                    preserveNullAndEmptyArrays:
                                        true,
                                },
                            },
                            {
                                $lookup: {
                                    from: "products",
                                    let: {
                                        storeId: {
                                            $toString:
                                                "$_id",
                                        },
                                    },
                                    pipeline: [
                                        {
                                            $match: {
                                                $expr: {
                                                    $eq: [
                                                        "$storeId",
                                                        "$$storeId",
                                                    ],
                                                },
                                            },
                                        },
                                        {
                                            $count:
                                                "count",
                                        },
                                    ],
                                    as: "productStats",
                                },
                            },
                            {
                                $addFields: {
                                    productCount: {
                                        $ifNull: [
                                            {
                                                $arrayElemAt: [
                                                    "$productStats.count",
                                                    0,
                                                ],
                                            },
                                            0,
                                        ],
                                    },
                                },
                            },
                            {
                                $project: {
                                    productStats: 0,
                                    "manager.password": 0,
                                    "manager.passwordHash": 0,
                                },
                            },
                            {
                                $sort: {
                                    createdAt: -1,
                                },
                            },
                        ])
                        .toArray();

                res.status(200).json({
                    stores,
                });
            } catch (error) {
                console.error(
                    "Failed to load stores:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to load stores",
                });
            }
        }
    );

    // =========================================
    // UPDATE STORE STATUS
    // =========================================

    router.patch(
        "/stores/:id/status",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                const { id } =
                    req.params;

                const { status } =
                    req.body;

                if (
                    !["active", "inactive"].includes(
                        status
                    )
                ) {
                    return res.status(400).json({
                        message:
                            "Invalid store status",
                    });
                }

                if (
                    !ObjectId.isValid(id)
                ) {
                    return res.status(400).json({
                        message:
                            "Invalid store ID",
                    });
                }

                const store =
                    await storesCollection.findOne(
                        {
                            _id: new ObjectId(id),
                        }
                    );

                if (!store) {
                    return res.status(404).json({
                        message:
                            "Store not found",
                    });
                }

                await storesCollection.updateOne(
                    {
                        _id: new ObjectId(id),
                    },
                    {
                        $set: {
                            status,
                            updatedAt:
                                new Date(),
                        },
                    }
                );

                res.status(200).json({
                    message:
                        `Store ${status === "active"
                            ? "activated"
                            : "deactivated"
                        } successfully`,
                    status,
                });
            } catch (error) {
                console.error(
                    "Failed to update store status:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to update store status",
                });
            }
        }
    );

    // =========================================
    // ADMIN ANALYTICS
    // =========================================

    router.get(
        "/analytics",
        verifyToken,
        verifyAdmin,
        async (req, res) => {
            try {
                // =====================================
                // ORDER STATUS ANALYTICS
                // =====================================

                const orderStatusResult =
                    await ordersCollection
                        .aggregate([
                            {
                                $group: {
                                    _id: "$status",
                                    count: {
                                        $sum: 1,
                                    },
                                },
                            },
                            {
                                $sort: {
                                    count: -1,
                                },
                            },
                        ])
                        .toArray();

                // =====================================
                // PAYMENT STATUS ANALYTICS
                // =====================================

                const paymentStatusResult =
                    await ordersCollection
                        .aggregate([
                            {
                                $group: {
                                    _id: {
                                        $toLower: {
                                            $ifNull: [
                                                "$paymentStatus",
                                                "unpaid",
                                            ],
                                        },
                                    },
                                    count: {
                                        $sum: 1,
                                    },
                                },
                            },
                            {
                                $sort: {
                                    count: -1,
                                },
                            },
                        ])
                        .toArray();

                // =====================================
                // STORE PERFORMANCE
                //
                // Only PAID orders count toward sales.
                //
                // Store sales =
                // product price × product quantity
                //
                // Orders are counted uniquely so that
                // one order containing multiple products
                // from the same store counts as 1 order.
                // =====================================

                const storePerformance =
                    await ordersCollection
                        .aggregate([
                            {
                                $match: {
                                    paymentStatus: {
                                        $regex: /^paid$/i,
                                    },
                                },
                            },

                            {
                                $unwind: "$items",
                            },

                            {
                                $match: {
                                    "items.storeId": {
                                        $exists: true,
                                        $ne: "",
                                        $ne: null,
                                    },
                                },
                            },

                            {
                                $addFields: {
                                    itemSales: {
                                        $multiply: [
                                            {
                                                $convert: {
                                                    input:
                                                        "$items.price",
                                                    to: "double",
                                                    onError: 0,
                                                    onNull: 0,
                                                },
                                            },
                                            {
                                                $convert: {
                                                    input:
                                                        "$items.quantity",
                                                    to: "double",
                                                    onError: 0,
                                                    onNull: 0,
                                                },
                                            },
                                        ],
                                    },
                                },
                            },

                            {
                                $group: {
                                    _id: "$items.storeId",

                                    storeName: {
                                        $first:
                                            "$items.storeName",
                                    },

                                    orderIds: {
                                        $addToSet:
                                            "$_id",
                                    },

                                    sales: {
                                        $sum: "$itemSales",
                                    },
                                },
                            },

                            {
                                $project: {
                                    _id: 1,

                                    storeName: {
                                        $ifNull: [
                                            "$storeName",
                                            "Unknown Store",
                                        ],
                                    },

                                    orders: {
                                        $size:
                                            "$orderIds",
                                    },

                                    sales: 1,
                                },
                            },

                            {
                                $sort: {
                                    sales: -1,
                                },
                            },

                            {
                                $limit: 6,
                            },
                        ])
                        .toArray();

                res.status(200).json({
                    orderStatus:
                        orderStatusResult,

                    paymentStatus:
                        paymentStatusResult,

                    storePerformance,
                });
            } catch (error) {
                console.error(
                    "Admin analytics error:",
                    error
                );

                res.status(500).json({
                    message:
                        "Failed to load admin analytics",
                });
            }
        }
    );

    return router;
};

module.exports = adminRoutes;