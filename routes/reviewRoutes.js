
const express = require("express");
const { ObjectId } = require("mongodb");

const { verifyToken } = require("../middleware/authMiddleware");

function reviewRoutes(client) {
  const router = express.Router();

  const database = client.db("greenbasket");
  const reviewsCollection = database.collection("reviews");
  const ordersCollection = database.collection("orders");
  const productsCollection = database.collection("products");
  const usersCollection = database.collection("users");

  // =====================================================
  // GET PRODUCT REVIEWS
  // =====================================================

  router.get("/product/:productId", async (req, res) => {
    try {
      const { productId } = req.params;

      if (!ObjectId.isValid(productId)) {
        return res.status(400).json({
          message: "Invalid product ID",
        });
      }

      const reviews = await reviewsCollection
        .find({
          productId,
        })
        .sort({
          createdAt: -1,
        })
        .toArray();

      // =================================================
      // GET CURRENT USER PROFILE DATA FOR REVIEW AVATARS
      // =================================================

      const userIds = [
        ...new Set(
          reviews
            .map((review) => String(review.userId || ""))
            .filter(Boolean)
        ),
      ];

      const validUserIds = userIds
        .filter((id) => ObjectId.isValid(id))
        .map((id) => new ObjectId(id));

      const users = validUserIds.length
        ? await usersCollection
            .find({
              _id: {
                $in: validUserIds,
              },
            })
            .project({
              name: 1,
              photoURL: 1,
              photoUrl: 1,
              photo: 1,
            })
            .toArray()
        : [];

      const usersMap = new Map(
        users.map((user) => [
          String(user._id),
          user,
        ])
      );

      // =================================================
      // USE CURRENT USER PHOTO IN ALL REVIEWS
      // =================================================

      const reviewsWithCurrentUser = reviews.map(
        (review) => {
          const currentUser = usersMap.get(
            String(review.userId)
          );

          return {
            ...review,

            userName:
              currentUser?.name ||
              review.userName ||
              "GreenBasket Customer",

            userPhoto:
              currentUser?.photoURL ||
              currentUser?.photoUrl ||
              currentUser?.photo ||
              review.userPhoto ||
              "",
          };
        }
      );

      // =================================================
      // RATING SUMMARY
      // =================================================

      const ratingSummary = await reviewsCollection
        .aggregate([
          {
            $match: {
              productId,
            },
          },
          {
            $group: {
              _id: "$productId",
              averageRating: {
                $avg: "$rating",
              },
              reviewCount: {
                $sum: 1,
              },
            },
          },
        ])
        .toArray();

      const summary = ratingSummary[0] || {
        averageRating: 0,
        reviewCount: 0,
      };

      res.status(200).json({
        reviews: reviewsWithCurrentUser,

        summary: {
          averageRating: Number(
            Number(
              summary.averageRating || 0
            ).toFixed(1)
          ),

          reviewCount: Number(
            summary.reviewCount || 0
          ),
        },
      });
    } catch (error) {
      console.error(
        "Get product reviews error:",
        error
      );

      res.status(500).json({
        message: "Failed to load product reviews",
      });
    }
  });

  // =====================================================
  // CREATE REVIEW
  // =====================================================

  router.post("/", verifyToken, async (req, res) => {
    try {
      const userId = String(
        req.user?.userId || ""
      );

      if (!userId) {
        return res.status(401).json({
          message: "Authentication required",
        });
      }

      const {
        productId,
        rating,
        comment,
      } = req.body;

      // =================================================
      // VALIDATION
      // =================================================

      if (
        !productId ||
        !ObjectId.isValid(productId)
      ) {
        return res.status(400).json({
          message:
            "Valid product ID is required",
        });
      }

      const numericRating = Number(rating);

      if (
        !Number.isInteger(numericRating) ||
        numericRating < 1 ||
        numericRating > 5
      ) {
        return res.status(400).json({
          message:
            "Rating must be between 1 and 5",
        });
      }

      const cleanComment = String(
        comment || ""
      ).trim();

      if (!cleanComment) {
        return res.status(400).json({
          message:
            "Review comment is required",
        });
      }

      if (cleanComment.length > 500) {
        return res.status(400).json({
          message:
            "Review comment cannot exceed 500 characters",
        });
      }

      // =================================================
      // PRODUCT CHECK
      // =================================================

      const product =
        await productsCollection.findOne({
          _id: new ObjectId(productId),
        });

      if (!product) {
        return res.status(404).json({
          message: "Product not found",
        });
      }

      // =================================================
      // PREVENT DUPLICATE REVIEW
      // =================================================

      const existingReview =
        await reviewsCollection.findOne({
          productId,
          userId,
        });

      if (existingReview) {
        return res.status(409).json({
          message:
            "You have already reviewed this product",
        });
      }

      // =================================================
      // PURCHASED + DELIVERED CHECK
      // =================================================

      const deliveredOrder =
        await ordersCollection.findOne({
          userId,
          status: "Delivered",
          items: {
            $elemMatch: {
              productId,
            },
          },
        });

      if (!deliveredOrder) {
        return res.status(403).json({
          message:
            "You can review this product only after it has been delivered to you",
        });
      }

      // =================================================
      // CUSTOMER INFORMATION
      // =================================================

      let customerName =
        req.user?.name ||
        "GreenBasket Customer";

      let customerPhoto =
        req.user?.photoURL ||
        req.user?.photoUrl ||
        req.user?.photo ||
        "";

      if (
        !req.user?.name ||
        !customerPhoto
      ) {
        const user =
          await usersCollection.findOne(
            ObjectId.isValid(userId)
              ? {
                  _id: new ObjectId(userId),
                }
              : {
                  _id: userId,
                }
          );

        if (user) {
          customerName =
            user.name ||
            customerName;

          customerPhoto =
            user.photoURL ||
            user.photoUrl ||
            user.photo ||
            customerPhoto;
        }
      }

      // =================================================
      // CREATE REVIEW
      // =================================================

      const now = new Date();

      const review = {
        productId,
        userId,
        userName: customerName,
        userPhoto: customerPhoto,
        rating: numericRating,
        comment: cleanComment,
        createdAt: now,
        updatedAt: now,
      };

      const result =
        await reviewsCollection.insertOne(
          review
        );

      res.status(201).json({
        message:
          "Review submitted successfully",

        review: {
          _id: result.insertedId,
          ...review,
        },
      });
    } catch (error) {
      console.error(
        "Create review error:",
        error
      );

      res.status(500).json({
        message:
          "Failed to submit review",
      });
    }
  });

  // =====================================================
  // CHECK REVIEW ELIGIBILITY
  // =====================================================

  router.get(
    "/product/:productId/eligibility",
    verifyToken,
    async (req, res) => {
      try {
        const { productId } = req.params;

        const userId = String(
          req.user?.userId || ""
        );

        if (!ObjectId.isValid(productId)) {
          return res.status(400).json({
            message: "Invalid product ID",
          });
        }

        if (!userId) {
          return res.status(401).json({
            message:
              "Authentication required",
          });
        }

        const existingReview =
          await reviewsCollection.findOne({
            productId,
            userId,
          });

        if (existingReview) {
          return res.status(200).json({
            eligible: false,
            reason:
              "You have already reviewed this product",
            hasReviewed: true,
          });
        }

        const deliveredOrder =
          await ordersCollection.findOne({
            userId,
            status: "Delivered",
            items: {
              $elemMatch: {
                productId,
              },
            },
          });

        if (!deliveredOrder) {
          return res.status(200).json({
            eligible: false,
            reason:
              "Only customers who received this product can review it",
            hasReviewed: false,
          });
        }

        res.status(200).json({
          eligible: true,
          hasReviewed: false,
          reason: "",
        });
      } catch (error) {
        console.error(
          "Review eligibility error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to check review eligibility",
        });
      }
    }
  );

  return router;
}

module.exports = reviewRoutes;