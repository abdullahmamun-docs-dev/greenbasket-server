const express = require("express");
const { ObjectId } = require("mongodb");

const {
  verifyToken,
} = require("../middleware/authMiddleware");

function couponRoutes(client) {
  const router = express.Router();

  console.log("COUPON ROUTES LOADED");

  const database = client.db("greenbasket");
  const couponsCollection =
    database.collection("coupons");

  // =====================================================
  // TEST
  // =====================================================

  router.get("/test", (req, res) => {
    res.json({
      message: "Coupon route is working",
    });
  });

  // =====================================================
  // ADMIN - CREATE COUPON
  // =====================================================

  router.post(
    "/",
    verifyToken,
    async (req, res) => {
      try {
        if (req.user.role !== "Admin") {
          return res.status(403).json({
            message:
              "Only Admins can create coupons",
          });
        }

        const {
          code,
          type,
          value,
          minOrderAmount = 0,
          maxDiscount = null,
          usageLimit = null,
          expiresAt,
          isActive = true,
        } = req.body;

        if (!code || !type || value === undefined) {
          return res.status(400).json({
            message:
              "Coupon code, type and value are required",
          });
        }

        const normalizedCode =
          String(code)
            .trim()
            .toUpperCase();

        if (!normalizedCode) {
          return res.status(400).json({
            message:
              "Coupon code cannot be empty",
          });
        }

        if (
          !["percentage", "fixed"].includes(
            type
          )
        ) {
          return res.status(400).json({
            message:
              "Coupon type must be percentage or fixed",
          });
        }

        const numericValue =
          Number(value);

        if (
          !Number.isFinite(
            numericValue
          ) ||
          numericValue <= 0
        ) {
          return res.status(400).json({
            message:
              "Coupon value must be greater than 0",
          });
        }

        if (
          type === "percentage" &&
          numericValue > 100
        ) {
          return res.status(400).json({
            message:
              "Percentage discount cannot exceed 100%",
          });
        }

        const numericMinOrder =
          Number(minOrderAmount);

        if (
          !Number.isFinite(
            numericMinOrder
          ) ||
          numericMinOrder < 0
        ) {
          return res.status(400).json({
            message:
              "Minimum order amount must be 0 or greater",
          });
        }

        let numericMaxDiscount =
          null;

        if (
          maxDiscount !== null &&
          maxDiscount !== "" &&
          maxDiscount !== undefined
        ) {
          numericMaxDiscount =
            Number(maxDiscount);

          if (
            !Number.isFinite(
              numericMaxDiscount
            ) ||
            numericMaxDiscount <= 0
          ) {
            return res.status(400).json({
              message:
                "Maximum discount must be greater than 0",
            });
          }
        }

        let numericUsageLimit =
          null;

        if (
          usageLimit !== null &&
          usageLimit !== "" &&
          usageLimit !== undefined
        ) {
          numericUsageLimit =
            Number(usageLimit);

          if (
            !Number.isInteger(
              numericUsageLimit
            ) ||
            numericUsageLimit <= 0
          ) {
            return res.status(400).json({
              message:
                "Usage limit must be a positive integer",
            });
          }
        }

        let couponExpiresAt = null;

        if (expiresAt) {
          couponExpiresAt =
            new Date(expiresAt);

          if (
            Number.isNaN(
              couponExpiresAt.getTime()
            )
          ) {
            return res.status(400).json({
              message:
                "Invalid coupon expiry date",
            });
          }

          if (
            couponExpiresAt <= new Date()
          ) {
            return res.status(400).json({
              message:
                "Coupon expiry date must be in the future",
            });
          }
        }

        const existingCoupon =
          await couponsCollection.findOne({
            code: normalizedCode,
          });

        if (existingCoupon) {
          return res.status(409).json({
            message:
              "A coupon with this code already exists",
          });
        }

        const coupon = {
          code: normalizedCode,

          type,

          value:
            numericValue,

          minOrderAmount:
            numericMinOrder,

          maxDiscount:
            numericMaxDiscount,

          usageLimit:
            numericUsageLimit,

          usedCount: 0,

          expiresAt:
            couponExpiresAt,

          isActive:
            Boolean(isActive),

          createdAt:
            new Date(),

          updatedAt:
            new Date(),
        };

        const result =
          await couponsCollection.insertOne(
            coupon
          );

        return res.status(201).json({
          message:
            "Coupon created successfully",

          coupon: {
            ...coupon,
            _id:
              result.insertedId,
          },
        });
      } catch (error) {
        console.error(
          "Create coupon error:",
          error
        );

        return res.status(500).json({
          message:
            "Failed to create coupon",
        });
      }
    }
  );

  // =====================================================
  // VALIDATE COUPON
  // =====================================================

  router.post(
    "/validate",
    verifyToken,
    async (req, res) => {
      try {
        const {
          code,
          orderAmount,
        } = req.body;

        if (!code) {
          return res.status(400).json({
            message:
              "Coupon code is required",
          });
        }

        const numericOrderAmount =
          Number(orderAmount);

        if (
          !Number.isFinite(
            numericOrderAmount
          ) ||
          numericOrderAmount < 0
        ) {
          return res.status(400).json({
            message:
              "Valid order amount is required",
          });
        }

        const normalizedCode =
          String(code)
            .trim()
            .toUpperCase();

        const coupon =
          await couponsCollection.findOne({
            code: normalizedCode,
          });

        if (!coupon) {
          return res.status(404).json({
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
          new Date(coupon.expiresAt) <=
            new Date()
        ) {
          return res.status(400).json({
            message:
              "This coupon has expired",
          });
        }

        if (
          coupon.usageLimit !== null &&
          Number(coupon.usedCount || 0) >=
            Number(coupon.usageLimit)
        ) {
          return res.status(400).json({
            message:
              "This coupon has reached its usage limit",
          });
        }

        if (
          numericOrderAmount <
          Number(
            coupon.minOrderAmount || 0
          )
        ) {
          return res.status(400).json({
            message:
              `Minimum order amount is ৳${Number(
                coupon.minOrderAmount
              ).toLocaleString()}`,
          });
        }

        let discount = 0;

        if (
          coupon.type ===
          "percentage"
        ) {
          discount =
            (numericOrderAmount *
              Number(coupon.value)) /
            100;
        } else {
          discount =
            Number(coupon.value);
        }

        if (
          coupon.maxDiscount !== null &&
          coupon.maxDiscount !== undefined
        ) {
          discount = Math.min(
            discount,
            Number(
              coupon.maxDiscount
            )
          );
        }

        discount = Math.min(
          discount,
          numericOrderAmount
        );

        discount =
          Math.round(
            discount * 100
          ) / 100;

        return res.status(200).json({
          valid: true,

          message:
            "Coupon applied successfully",

          coupon: {
            code:
              coupon.code,

            type:
              coupon.type,

            value:
              Number(coupon.value),

            discount,

            minOrderAmount:
              Number(
                coupon.minOrderAmount ||
                  0
              ),

            maxDiscount:
              coupon.maxDiscount !==
                null
                ? Number(
                    coupon.maxDiscount
                  )
                : null,

            expiresAt:
              coupon.expiresAt,

            remainingUses:
              coupon.usageLimit !==
                null
                ? Math.max(
                    0,
                    Number(
                      coupon.usageLimit
                    ) -
                      Number(
                        coupon.usedCount ||
                          0
                      )
                  )
                : null,
          },
        });
      } catch (error) {
        console.error(
          "Validate coupon error:",
          error
        );

        return res.status(500).json({
          message:
            "Failed to validate coupon",
        });
      }
    }
  );

  // =====================================================
  // ADMIN - GET ALL COUPONS
  // =====================================================

  router.get(
    "/",
    verifyToken,
    async (req, res) => {
      try {
        if (req.user.role !== "Admin") {
          return res.status(403).json({
            message:
              "Only Admins can view coupons",
          });
        }

        const coupons =
          await couponsCollection
            .find({})
            .sort({
              createdAt: -1,
            })
            .toArray();

        res.status(200).json(
          coupons
        );
      } catch (error) {
        console.error(
          "Get coupons error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to fetch coupons",
        });
      }
    }
  );

  // =====================================================
  // ADMIN - UPDATE COUPON STATUS
  // =====================================================

  router.patch(
    "/:couponId/status",
    verifyToken,
    async (req, res) => {
      try {
        if (req.user.role !== "Admin") {
          return res.status(403).json({
            message:
              "Only Admins can update coupons",
          });
        }

        const {
          couponId,
          } = req.params;

        const {
          isActive,
        } = req.body;

        if (
          !ObjectId.isValid(
            couponId
          )
        ) {
          return res.status(400).json({
            message:
              "Invalid coupon ID",
          });
        }

        if (
          typeof isActive !==
          "boolean"
        ) {
          return res.status(400).json({
            message:
              "isActive must be true or false",
          });
        }

        const result =
          await couponsCollection.updateOne(
            {
              _id:
                new ObjectId(
                  couponId
                ),
            },
            {
              $set: {
                isActive,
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
              "Coupon not found",
          });
        }

        res.status(200).json({
          message:
            `Coupon ${
              isActive
                ? "activated"
                : "deactivated"
            } successfully`,
        });
      } catch (error) {
        console.error(
          "Update coupon status error:",
          error
        );

        res.status(500).json({
          message:
            "Failed to update coupon status",
        });
      }
    }
  );

  return router;
}

module.exports = couponRoutes;