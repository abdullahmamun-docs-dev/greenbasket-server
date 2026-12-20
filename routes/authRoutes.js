
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const authRoutes = (client) => {
    const router = express.Router();

    const db = client.db("greenbasket");
    const usersCollection = db.collection("users");

    // Test route
    router.get("/test", (req, res) => {
        res.json({
            message: "Auth route is working",
        });
    });

    // Register
    router.post("/register", async (req, res) => {
        try {
            const { name, email, photoURL, password, role } = req.body;

            if (!name || !email || !password || !role) {
                return res.status(400).json({
                    message: "Name, email, password and role are required",
                });
            }

            const normalizedEmail = email.toLowerCase().trim();

            const existingUser = await usersCollection.findOne({
                email: normalizedEmail,
            });

            if (existingUser) {
                return res.status(409).json({
                    message: "An account with this email already exists",
                });
            }

            const hashedPassword = await bcrypt.hash(password, 10);

            const user = {
                name: name.trim(),
                email: normalizedEmail,
                photoURL: photoURL || "",
                password: hashedPassword,
                role,
                createdAt: new Date(),
            };

            const result = await usersCollection.insertOne(user);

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
            console.error("Registration failed:", error);

            res.status(500).json({
                message: "Registration failed",
            });
        }
    });
    router.post("/login", async (req, res) => {
        try {
            const { email, password } = req.body;

            if (!email || !password) {
                return res.status(400).json({
                    message: "Email and password are required",
                });
            }

            const normalizedEmail = email.toLowerCase().trim();

            const user = await usersCollection.findOne({
                email: normalizedEmail,
            });

            if (!user) {
                return res.status(401).json({
                    message: "Invalid email or password",
                });
            }

            const passwordMatched = await bcrypt.compare(
                password,
                user.password
            );

            if (!passwordMatched) {
                return res.status(401).json({
                    message: "Invalid email or password",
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
            console.error("Login failed:", error);

            res.status(500).json({
                message: "Login failed",
            });
        }
    });

    return router;
};

module.exports = authRoutes;