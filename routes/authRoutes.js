const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const {
    verifyToken,
} = require("../middleware/authMiddleware");
const { ObjectId } = require("mongodb");

const { OAuth2Client } = require("google-auth-library");
const { BrevoClient } = require("@getbrevo/brevo");

const authRoutes = (client) => {
    const router = express.Router();

    const db = client.db("greenbasket");
    const usersCollection = db.collection("users");

    const brevo = new BrevoClient({
        apiKey: process.env.BREVO_API_KEY,
    });

    const googleClient = new OAuth2Client(
        process.env.GOOGLE_CLIENT_ID
    );

    // Test route
    router.get("/test", (req, res) => {
        res.json({
            message: "Auth route is working",
        });
    });

    // Register
    router.post("/register", async (req, res) => {
        try {
            const {
                name,
                email,
                photoURL,
                password,
                role,
            } = req.body;

            if (!name || !email || !password || !role) {
                return res.status(400).json({
                    message:
                        "Name, email, password and role are required",
                });
            }

            const normalizedEmail =
                email.toLowerCase().trim();

            const existingUser =
                await usersCollection.findOne({
                    email: normalizedEmail,
                });

            if (existingUser) {
                return res.status(409).json({
                    message:
                        "An account with this email already exists",
                });
            }

            const hashedPassword =
                await bcrypt.hash(password, 10);

            const user = {
                name: name.trim(),
                email: normalizedEmail,
                photoURL: photoURL || "",
                password: hashedPassword,
                role,
                createdAt: new Date(),
            };

            const result =
                await usersCollection.insertOne(user);

            const token = jwt.sign(
                {
                    userId: result.insertedId.toString(),
                    email: user.email,
                    role: user.role,
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: "7d",
                }
            );

            res.status(201).json({
                message: "Registration successful",
                token,
                user: {
                    id: result.insertedId,
                    name: user.name,
                    email: user.email,
                    photoURL: user.photoURL,
                    role: user.role,
                },
            });
        } catch (error) {
            console.error(
                "Registration failed:",
                error
            );

            res.status(500).json({
                message: "Registration failed",
            });
        }
    });

    // Email + Password Login
    router.post("/login", async (req, res) => {
        try {
            const { email, password } = req.body;

            if (!email || !password) {
                return res.status(400).json({
                    message:
                        "Email and password are required",
                });
            }

            const normalizedEmail =
                email.toLowerCase().trim();

            const user =
                await usersCollection.findOne({
                    email: normalizedEmail,
                });

            if (!user) {
                return res.status(401).json({
                    message:
                        "Invalid email or password",
                });
            }

            const passwordMatched =
                await bcrypt.compare(
                    password,
                    user.password
                );

            if (!passwordMatched) {
                return res.status(401).json({
                    message:
                        "Invalid email or password",
                });
            }

            if (
                user.role === "Store Manager" &&
                user.status === "inactive"
            ) {
                return res.status(403).json({
                    message:
                        "Your Store Manager account has been deactivated. Please contact the administrator.",
                });
            }

            const token = jwt.sign(
                {
                    userId: user._id.toString(),
                    email: user.email,
                    role: user.role,
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: "7d",
                }
            );

            res.json({
                message: "Login successful",
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    photoURL: user.photoURL,
                    role: user.role,
                },
            });
        } catch (error) {
            console.error(
                "Login failed:",
                error
            );

            res.status(500).json({
                message: "Login failed",
            });
        }
    });

    // Forgot Password
    router.post("/forgot-password", async (req, res) => {
        try {
            const { email } = req.body;

            if (!email) {
                return res.status(400).json({
                    message: "Email is required",
                });
            }

            const normalizedEmail =
                email.toLowerCase().trim();

            const user =
                await usersCollection.findOne({
                    email: normalizedEmail,
                });

            // Do not reveal whether the email exists
            if (!user) {
                return res.json({
                    message:
                        "If an account exists with this email, a password reset link has been sent.",
                });
            }

            const resetToken =
                crypto.randomBytes(32).toString("hex");

            const hashedResetToken =
                crypto
                    .createHash("sha256")
                    .update(resetToken)
                    .digest("hex");

            const resetTokenExpires =
                new Date(Date.now() + 15 * 60 * 1000);

            await usersCollection.updateOne(
                {
                    _id: user._id,
                },
                {
                    $set: {
                        resetPasswordToken:
                            hashedResetToken,
                        resetPasswordExpires:
                            resetTokenExpires,
                    },
                }
            );

            const resetLink =
                `${process.env.CLIENT_URL}/reset-password/${resetToken}`;

            try {
                const result =
                    await brevo.transactionalEmails.sendTransacEmail({
                        sender: {
                            name: "GreenBasket",
                            email: "abdullahalmamun7776@gmail.com",
                        },
                        to: [
                            {
                                email: user.email,
                            },
                        ],
                        subject:
                            "Reset Your GreenBasket Password",
                        textContent: `You requested a password reset for your GreenBasket account.

Click the link below to reset your password:

${resetLink}

This link will expire in 15 minutes.

If you did not request a password reset, you can safely ignore this email.`,
                    });

                console.log(
                    "Password reset email sent successfully:",
                    result
                );
            } catch (emailError) {
                console.error(
                    "Brevo email failed:",
                    emailError
                );

                return res.status(500).json({
                    message:
                        "Unable to send password reset email",
                });
            }

            res.json({
                message:
                    "If an account exists with this email, a password reset link has been sent.",
            });
        } catch (error) {
            console.error(
                "Forgot password failed:",
                error
            );

            res.status(500).json({
                message:
                    "Unable to process password reset request",
            });
        }
    });

    router.post("/reset-password", async (req, res) => {
        try {
            const { token, password } = req.body;

            if (!token || !password) {
                return res.status(400).json({
                    message: "Token and password are required",
                });
            }

            const hashedResetToken =
                crypto
                    .createHash("sha256")
                    .update(token)
                    .digest("hex");

            const user =
                await usersCollection.findOne({
                    resetPasswordToken:
                        hashedResetToken,
                    resetPasswordExpires: {
                        $gt: new Date(),
                    },
                });

            if (!user) {
                return res.status(400).json({
                    message:
                        "Invalid or expired password reset link",
                });
            }

            const hashedPassword =
                await bcrypt.hash(password, 10);

            await usersCollection.updateOne(
                {
                    _id: user._id,
                },
                {
                    $set: {
                        password: hashedPassword,
                    },
                    $unset: {
                        resetPasswordToken: "",
                        resetPasswordExpires: "",
                    },
                }
            );

            res.json({
                message:
                    "Password reset successful",
            });
        } catch (error) {
            console.error(
                "Reset password failed:",
                error
            );

            res.status(500).json({
                message:
                    "Unable to reset password",
            });
        }
    });

    // Update Profile
    router.patch(
        "/profile",
        verifyToken,
        async (req, res) => {
            try {
                const {
                    name,
                    photoURL,
                } = req.body;

                if (!name || !name.trim()) {
                    return res.status(400).json({
                        message:
                            "Full name is required",
                    });
                }

                const updatedName =
                    name.trim();

                const updatedPhotoURL =
                    typeof photoURL === "string"
                        ? photoURL.trim()
                        : "";

                const result =
                    await usersCollection.updateOne(
                        {
                            _id:
                                new ObjectId(
                                    req.user.userId
                                ),
                        },
                        {
                            $set: {
                                name:
                                    updatedName,
                                photoURL:
                                    updatedPhotoURL,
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
                            "User account not found",
                    });
                }

                const updatedUser =
                    await usersCollection.findOne({
                        _id:
                            new ObjectId(
                                req.user.userId
                            ),
                    });

                return res.status(200).json({
                    message:
                        "Profile updated successfully",

                    user: {
                        id:
                            updatedUser._id,
                        name:
                            updatedUser.name,
                        email:
                            updatedUser.email,
                        photoURL:
                            updatedUser.photoURL ||
                            "",
                        role:
                            updatedUser.role,
                    },
                });
            } catch (error) {
                console.error(
                    "Profile update failed:",
                    error
                );

                return res.status(500).json({
                    message:
                        "Failed to update profile",
                });
            }
        }
    );

    // Google Login
    router.post("/google", async (req, res) => {
        try {
            const { credential } = req.body;

            if (!credential) {
                return res.status(400).json({
                    message:
                        "Google credential is required",
                });
            }

            console.log(
                "GOOGLE CLIENT ID FROM BACKEND:",
                process.env.GOOGLE_CLIENT_ID
            );

            const ticket =
                await googleClient.verifyIdToken({
                    idToken: credential,
                    audience:
                        process.env.GOOGLE_CLIENT_ID,
                });

            const payload =
                ticket.getPayload();

            if (!payload) {
                return res.status(401).json({
                    message:
                        "Invalid Google account",
                });
            }

            const {
                sub,
                email,
                name,
                picture,
                email_verified,
            } = payload;

            if (!email || !email_verified) {
                return res.status(401).json({
                    message:
                        "Google email could not be verified",
                });
            }

            const normalizedEmail =
                email.toLowerCase().trim();

            let user =
                await usersCollection.findOne({
                    email: normalizedEmail,
                });

            // Create new Google user
            if (!user) {
                const newUser = {
                    name:
                        name?.trim() ||
                        "GreenBasket Customer",
                    email: normalizedEmail,
                    photoURL: picture || "",
                    role: "Customer",
                    authProvider: "google",
                    googleId: sub,
                    createdAt: new Date(),
                };

                const result =
                    await usersCollection.insertOne(
                        newUser
                    );

                user = {
                    _id: result.insertedId,
                    ...newUser,
                };
            } else {
                // Existing Store Manager check
                if (
                    user.role === "Store Manager" &&
                    user.status === "inactive"
                ) {
                    return res.status(403).json({
                        message:
                            "Your Store Manager account has been deactivated. Please contact the administrator.",
                    });
                }

                // Update Google information
                await usersCollection.updateOne(
                    {
                        _id: user._id,
                    },
                    {
                        $set: {
                            googleId: sub,
                            authProvider:
                                user.authProvider ||
                                "google",
                            photoURL:
                                picture ||
                                user.photoURL ||
                                "",
                            updatedAt: new Date(),
                        },
                    }
                );

                user = {
                    ...user,
                    googleId: sub,
                    photoURL:
                        picture ||
                        user.photoURL ||
                        "",
                };
            }

            // Create GreenBasket JWT
            const token = jwt.sign(
                {
                    userId:
                        user._id.toString(),
                    email: user.email,
                    role: user.role,
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: "7d",
                }
            );

            res.json({
                message:
                    "Google login successful",
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    photoURL:
                        user.photoURL || "",
                    role: user.role,
                },
            });
        } catch (error) {
            console.error(
                "Google login failed:",
                error
            );

            res.status(401).json({
                message:
                    "Google login failed. Please try again.",
            });
        }
    });

    return router;
};

module.exports = authRoutes;