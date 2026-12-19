const express = require("express");
const Stripe = require("stripe");
const { ObjectId } = require("mongodb");

const { verifyToken } = require("../middleware/authMiddleware");

const paymentRoutes = (client) => {
    const router = express.Router();
    console.log("PAYMENT ROUTES LOADED");

    // router.get("/test", (req, res) => {
    //     res.json({
    //         message: "Payment route is working",
    //     });
    // });

    const stripe = new Stripe(
        process.env.STRIPE_SECRET_KEY
    );

    const db = client.db("greenbasket");
    const ordersCollection =
        db.collection("orders");
    router.get("/test", (req, res) => {
        res.json({
            message: "Payment route is working",
        });
    });

    // =====================================================
    // CREATE STRIPE CHECKOUT SESSION
    // =====================================================

    router.post(
        "/create-checkout-session",
        verifyToken,
        async (req, res) => {
            try {
                const {
                    orderId,
                    items,
                    deliveryCharge = 0,
                } = req.body;

                if (!orderId) {
                    return res.status(400).json({
                        message: "Order ID is required",
                    });
                }

                if (
                    !ObjectId.isValid(orderId)
                ) {
                    return res.status(400).json({
                        message: "Invalid order ID",
                    });
                }

                if (
                    !Array.isArray(items) ||
                    items.length === 0
                ) {
                    return res.status(400).json({
                        message:
                            "Payment items are required",
                    });
                }

                const order =
                    await ordersCollection.findOne({
                        _id: new ObjectId(orderId),
                        userId: req.user.userId,
                    });

                if (!order) {
                    return res.status(404).json({
                        message: "Order not found",
                    });
                }

                const lineItems = items.map(
                    (item) => {
                        const price =
                            Number(item.price);

                        const quantity =
                            Number(item.quantity);

                        if (
                            !Number.isFinite(price) ||
                            price <= 0
                        ) {
                            throw new Error(
                                `Invalid price for ${item.name}`
                            );
                        }

                        if (
                            !Number.isInteger(quantity) ||
                            quantity <= 0
                        ) {
                            throw new Error(
                                `Invalid quantity for ${item.name}`
                            );
                        }

                        return {
                            price_data: {
                                currency: "bdt",

                                product_data: {
                                    name: item.name,
                                },

                                unit_amount:
                                    Math.round(
                                        price * 100
                                    ),
                            },

                            quantity,
                        };
                    }
                );

                const numericDeliveryCharge =
                    Number(deliveryCharge);

                if (
                    Number.isFinite(
                        numericDeliveryCharge
                    ) &&
                    numericDeliveryCharge > 0
                ) {
                    lineItems.push({
                        price_data: {
                            currency: "bdt",

                            product_data: {
                                name: "Delivery Charge",
                            },

                            unit_amount:
                                Math.round(
                                    numericDeliveryCharge *
                                    100
                                ),
                        },

                        quantity: 1,
                    });
                }

                const session =
                    await stripe.checkout.sessions.create(
                        {
                            mode: "payment",

                            line_items: lineItems,

                            success_url:
                                `${process.env.CLIENT_URL}` +
                                `/payment-success` +
                                `?session_id={CHECKOUT_SESSION_ID}`,

                            cancel_url:
                                `${process.env.CLIENT_URL}` +
                                `/payment-cancelled` +
                                `?orderId=${orderId}`,

                            metadata: {
                                orderId:
                                    String(orderId),

                                userId:
                                    String(
                                        req.user.userId
                                    ),
                            },
                        }
                    );

                await ordersCollection.updateOne(
                    {
                        _id: new ObjectId(
                            orderId
                        ),
                    },
                    {
                        $set: {
                            paymentMethod:
                                "stripe",

                            paymentStatus:
                                "Pending",

                            stripeSessionId:
                                session.id,

                            updatedAt:
                                new Date(),
                        },
                    }
                );

                return res.status(200).json({
                    message:
                        "Stripe checkout session created",

                    sessionId:
                        session.id,

                    checkoutUrl:
                        session.url,
                });
            } catch (error) {
                console.error(
                    "Stripe checkout session error:",
                    error
                );

                return res.status(500).json({
                    message:
                        error.message ||
                        "Failed to create Stripe checkout session",
                });
            }
        }
    );

    // =====================================================
    // VERIFY STRIPE PAYMENT
    // =====================================================

    router.get(
        "/verify-session/:sessionId",
        verifyToken,
        async (req, res) => {
            try {
                const {
                    sessionId,
                } = req.params;

                if (!sessionId) {
                    return res.status(400).json({
                        message:
                            "Stripe session ID is required",
                    });
                }

                const session =
                    await stripe.checkout.sessions.retrieve(
                        sessionId,
                        {
                            expand: [
                                "payment_intent",
                            ],
                        }
                    );

                if (!session) {
                    return res.status(404).json({
                        message:
                            "Stripe session not found",
                    });
                }

                const metadata =
                    session.metadata || {};

                const orderId =
                    metadata.orderId;

                const userId =
                    metadata.userId;

                if (!orderId || !userId) {
                    return res.status(400).json({
                        message:
                            "Payment session metadata is missing",
                    });
                }

                if (
                    userId !==
                    String(req.user.userId)
                ) {
                    return res.status(403).json({
                        message:
                            "You are not allowed to verify this payment",
                    });
                }

                if (
                    !ObjectId.isValid(orderId)
                ) {
                    return res.status(400).json({
                        message:
                            "Invalid order ID in payment session",
                    });
                }

                const order =
                    await ordersCollection.findOne({
                        _id: new ObjectId(orderId),
                        userId: String(
                            req.user.userId
                        ),
                    });

                if (!order) {
                    return res.status(404).json({
                        message:
                            "Order not found",
                    });
                }

                // ===============================================
                // PAYMENT SUCCESS
                // ===============================================

                if (
                    session.payment_status ===
                    "paid"
                ) {
                    const paymentIntent =
                        session.payment_intent;

                    let transactionId = "";

                    if (
                        typeof paymentIntent ===
                        "string"
                    ) {
                        transactionId =
                            paymentIntent;
                    } else if (
                        paymentIntent?.id
                    ) {
                        transactionId =
                            paymentIntent.id;
                    }

                    await ordersCollection.updateOne(
                        {
                            _id: new ObjectId(
                                orderId
                            ),

                            userId: String(
                                req.user.userId
                            ),
                        },

                        {
                            $set: {
                                paymentMethod:
                                    "stripe",

                                paymentStatus:
                                    "Paid",

                                transactionId,

                                stripeSessionId:
                                    session.id,

                                paidAt:
                                    new Date(),

                                updatedAt:
                                    new Date(),
                            },
                        }
                    );

                    return res.status(200).json({
                        success: true,

                        message:
                            "Payment verified successfully",

                        paymentStatus:
                            "Paid",

                        transactionId,

                        orderId,
                    });
                }

                // ===============================================
                // PAYMENT NOT COMPLETED
                // ===============================================

                return res.status(200).json({
                    success: false,

                    message:
                        "Payment has not been completed",

                    paymentStatus:
                        session.payment_status ||
                        "unpaid",

                    orderId,
                });
            } catch (error) {
                console.error(
                    "Stripe payment verification error:",
                    error
                );

                return res.status(500).json({
                    message:
                        error.message ||
                        "Failed to verify Stripe payment",
                });
            }
        }
    );

    return router;
};

module.exports = paymentRoutes;