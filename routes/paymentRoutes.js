const express = require("express");
const Stripe = require("stripe");
const { ObjectId } = require("mongodb");

const {
    verifyToken,
} = require("../middleware/authMiddleware");

const paymentRoutes = (client) => {
    const router = express.Router();

    console.log("PAYMENT ROUTES LOADED");

    const stripe = new Stripe(
        process.env.STRIPE_SECRET_KEY
    );

    const db =
        client.db("greenbasket");

    const ordersCollection =
        db.collection("orders");

    // =====================================================
    // TEST
    // =====================================================

    router.get("/test", (req, res) => {
        res.json({
            message:
                "Payment route is working",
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
                } = req.body;

                console.log(
                    "CREATE STRIPE SESSION REQUEST"
                );

                console.log(
                    "Order ID:",
                    orderId
                );

                console.log(
                    "Authenticated user:",
                    req.user.userId
                );

                // =========================================
                // VALIDATE ORDER ID
                // =========================================

                if (!orderId) {
                    return res.status(400).json({
                        message:
                            "Order ID is required",
                    });
                }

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

                // =========================================
                // GET TRUSTED ORDER FROM DATABASE
                // =========================================

                const order =
                    await ordersCollection.findOne({
                        _id:
                            new ObjectId(
                                orderId
                            ),

                        userId:
                            String(
                                req.user.userId
                            ),
                    });

                if (!order) {
                    return res.status(404).json({
                        message:
                            "Order not found",
                    });
                }

                // =========================================
                // VALIDATE ORDER STATUS
                // =========================================

                if (
                    order.paymentStatus ===
                    "Paid"
                ) {
                    return res.status(400).json({
                        message:
                            "This order has already been paid.",
                    });
                }

                // =========================================
                // TRUST DATABASE TOTAL
                // =========================================

                const orderTotal =
                    Number(
                        order.total
                    );

                if (
                    !Number.isFinite(
                        orderTotal
                    ) ||
                    orderTotal <= 0
                ) {
                    return res.status(400).json({
                        message:
                            "Invalid order total.",
                    });
                }

                // =========================================
                // STRIPE AMOUNT
                // =========================================
                // IMPORTANT:
                // Never use price/total from frontend.
                //
                // The amount comes directly from the
                // trusted MongoDB order.
                // =========================================

                const stripeAmount =
                    Math.round(
                        orderTotal * 100
                    );

                console.log(
                    "Trusted order total:",
                    orderTotal
                );

                console.log(
                    "Stripe amount:",
                    stripeAmount
                );

                // =========================================
                // CREATE SINGLE TRUSTED LINE ITEM
                // =========================================
                //
                // We use the final order total as one
                // Stripe line item.
                //
                // This automatically includes:
                // - Product discounts
                // - Coupon discounts
                // - Delivery charge
                //
                // No frontend price can modify it.
                // =========================================

                const lineItems = [
                    {
                        price_data: {
                            currency:
                                "bdt",

                            product_data: {
                                name:
                                    `GreenBasket Order #${String(
                                        orderId
                                    ).slice(
                                        -6
                                    )}`,
                            },

                            unit_amount:
                                stripeAmount,
                        },

                        quantity: 1,
                    },
                ];

                // =========================================
                // CREATE STRIPE SESSION
                // =========================================

                const session =
                    await stripe.checkout.sessions.create(
                        {
                            mode:
                                "payment",

                            line_items:
                                lineItems,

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
                                    String(
                                        orderId
                                    ),

                                userId:
                                    String(
                                        req.user.userId
                                    ),
                            },
                        }
                    );

                // =========================================
                // SAVE STRIPE SESSION TO ORDER
                // =========================================

                await ordersCollection.updateOne(
                    {
                        _id:
                            new ObjectId(
                                orderId
                            ),

                        userId:
                            String(
                                req.user.userId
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

                console.log(
                    "Stripe session created:",
                    session.id
                );

                // =========================================
                // RESPONSE
                // =========================================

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

                // =========================================
                // VALIDATE SESSION ID
                // =========================================

                if (!sessionId) {
                    return res.status(400).json({
                        message:
                            "Stripe session ID is required",
                    });
                }

                // =========================================
                // GET STRIPE SESSION
                // =========================================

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

                // =========================================
                // READ METADATA
                // =========================================

                const metadata =
                    session.metadata ||
                    {};

                const orderId =
                    metadata.orderId;

                const userId =
                    metadata.userId;

                if (
                    !orderId ||
                    !userId
                ) {
                    return res.status(400).json({
                        message:
                            "Payment session metadata is missing",
                    });
                }

                // =========================================
                // VERIFY USER OWNERSHIP
                // =========================================

                if (
                    userId !==
                    String(
                        req.user.userId
                    )
                ) {
                    return res.status(403).json({
                        message:
                            "You are not allowed to verify this payment",
                    });
                }

                // =========================================
                // VALIDATE ORDER ID
                // =========================================

                if (
                    !ObjectId.isValid(
                        orderId
                    )
                ) {
                    return res.status(400).json({
                        message:
                            "Invalid order ID in payment session",
                    });
                }

                // =========================================
                // GET ORDER
                // =========================================

                const order =
                    await ordersCollection.findOne({
                        _id:
                            new ObjectId(
                                orderId
                            ),

                        userId:
                            String(
                                req.user.userId
                            ),
                    });

                if (!order) {
                    return res.status(404).json({
                        message:
                            "Order not found",
                    });
                }

                // =========================================
                // VERIFY STRIPE AMOUNT
                // =========================================
                //
                // Make sure Stripe charged exactly
                // the amount stored in our database.
                // =========================================

                const expectedAmount =
                    Math.round(
                        Number(
                            order.total
                        ) * 100
                    );

                const stripeAmount =
                    Number(
                        session.amount_total
                    );

                if (
                    !Number.isFinite(
                        stripeAmount
                    ) ||
                    stripeAmount !==
                        expectedAmount
                ) {
                    console.error(
                        "Stripe amount mismatch:",
                        {
                            expectedAmount,
                            stripeAmount,
                            orderId,
                        }
                    );

                    return res.status(400).json({
                        message:
                            "Payment amount does not match the order total.",
                    });
                }

                // =========================================
                // PAYMENT SUCCESS
                // =========================================

                if (
                    session.payment_status ===
                    "paid"
                ) {
                    const paymentIntent =
                        session.payment_intent;

                    let transactionId =
                        "";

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

                    // =====================================
                    // UPDATE ORDER
                    // =====================================

                    await ordersCollection.updateOne(
                        {
                            _id:
                                new ObjectId(
                                    orderId
                                ),

                            userId:
                                String(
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
                        success:
                            true,

                        message:
                            "Payment verified successfully",

                        paymentStatus:
                            "Paid",

                        transactionId,

                        orderId,
                    });
                }

                // =========================================
                // PAYMENT NOT COMPLETED
                // =========================================

                return res.status(200).json({
                    success:
                        false,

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

module.exports =
    paymentRoutes;