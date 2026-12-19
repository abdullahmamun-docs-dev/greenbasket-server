const express = require("express");
const { ObjectId } = require("mongodb");

const {
  verifyToken,
} = require("../middleware/authMiddleware");

const categoryRoutes = (client) => {
  const router = express.Router();

  const db = client.db("greenbasket");

  const categoriesCollection =
    db.collection("categories");

  const productsCollection =
    db.collection("products");

  // =========================================
  // ADMIN AUTHORIZATION
  // =========================================

  const verifyAdmin = (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: "Unauthorized access",
      });
    }

    if (req.user.role !== "Admin") {
      return res.status(403).json({
        message: "Admin access required",
      });
    }

    next();
  };

  // =========================================
  // GET ALL CATEGORIES
  // =========================================

  router.get(
    "/",
    verifyToken,
    verifyAdmin,
    async (req, res) => {
      try {
        const categories =
          await categoriesCollection
            .aggregate([
              {
                $lookup: {
                  from: "products",
                  let: {
                    categoryName: "$name",
                  },
                  pipeline: [
                    {
                      $match: {
                        $expr: {
                          $eq: [
                            "$category",
                            "$$categoryName",
                          ],
                        },
                      },
                    },
                    {
                      $count: "count",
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
                },
              },
              {
                $sort: {
                  name: 1,
                },
              },
            ])
            .toArray();

        res.status(200).json({
          categories,
        });
      } catch (error) {
        console.error(
          "Failed to load categories:",
          error
        );

        res.status(500).json({
          message:
            "Failed to load categories",
        });
      }
    }
  );

  // =========================================
  // CREATE CATEGORY
  // =========================================

  router.post(
    "/",
    verifyToken,
    verifyAdmin,
    async (req, res) => {
      try {
        const {
          name,
          description,
        } = req.body;

        if (!name || !name.trim()) {
          return res.status(400).json({
            message:
              "Category name is required",
          });
        }

        const cleanName =
          name.trim();

        const existingCategory =
          await categoriesCollection.findOne({
            name: {
              $regex: `^${cleanName}$`,
              $options: "i",
            },
          });

        if (existingCategory) {
          return res.status(409).json({
            message:
              "Category already exists",
          });
        }

        const category = {
          name: cleanName,
          description:
            description?.trim() || "",
          status: "active",
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        const result =
          await categoriesCollection.insertOne(
            category
          );

        res.status(201).json({
          message:
            "Category created successfully",
          category: {
            ...category,
            _id: result.insertedId,
            productCount: 0,
          },
        });
      } catch (error) {
        console.error(
          "Failed to create category:",
          error
        );

        res.status(500).json({
          message:
            "Failed to create category",
        });
      }
    }
  );

  // =========================================
  // UPDATE CATEGORY
  // =========================================

  router.patch(
    "/:id",
    verifyToken,
    verifyAdmin,
    async (req, res) => {
      try {
        const { id } = req.params;

        const {
          name,
          description,
        } = req.body;

        if (!ObjectId.isValid(id)) {
          return res.status(400).json({
            message:
              "Invalid category ID",
          });
        }

        if (!name || !name.trim()) {
          return res.status(400).json({
            message:
              "Category name is required",
          });
        }

        const cleanName =
          name.trim();

        const existingCategory =
          await categoriesCollection.findOne({
            name: {
              $regex: `^${cleanName}$`,
              $options: "i",
            },
            _id: {
              $ne: new ObjectId(id),
            },
          });

        if (existingCategory) {
          return res.status(409).json({
            message:
              "Another category with this name already exists",
          });
        }

        const result =
          await categoriesCollection.updateOne(
            {
              _id: new ObjectId(id),
            },
            {
              $set: {
                name: cleanName,
                description:
                  description?.trim() || "",
                updatedAt: new Date(),
              },
            }
          );

        if (
          result.matchedCount === 0
        ) {
          return res.status(404).json({
            message:
              "Category not found",
          });
        }

        res.status(200).json({
          message:
            "Category updated successfully",
        });
      } catch (error) {
        console.error(
          "Failed to update category:",
          error
        );

        res.status(500).json({
          message:
            "Failed to update category",
        });
      }
    }
  );

  // =========================================
  // UPDATE CATEGORY STATUS
  // =========================================

  router.patch(
    "/:id/status",
    verifyToken,
    verifyAdmin,
    async (req, res) => {
      try {
        const { id } = req.params;
        const { status } = req.body;

        if (!ObjectId.isValid(id)) {
          return res.status(400).json({
            message:
              "Invalid category ID",
          });
        }

        if (
          !["active", "inactive"].includes(
            status
          )
        ) {
          return res.status(400).json({
            message:
              "Invalid category status",
          });
        }

        const result =
          await categoriesCollection.updateOne(
            {
              _id: new ObjectId(id),
            },
            {
              $set: {
                status,
                updatedAt: new Date(),
              },
            }
          );

        if (
          result.matchedCount === 0
        ) {
          return res.status(404).json({
            message:
              "Category not found",
          });
        }

        res.status(200).json({
          message:
            `Category ${
              status === "active"
                ? "activated"
                : "deactivated"
            } successfully`,
          status,
        });
      } catch (error) {
        console.error(
          "Failed to update category status:",
          error
        );

        res.status(500).json({
          message:
            "Failed to update category status",
        });
      }
    }
  );

  // =========================================
  // DELETE CATEGORY
  // =========================================

  router.delete(
    "/:id",
    verifyToken,
    verifyAdmin,
    async (req, res) => {
      try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
          return res.status(400).json({
            message:
              "Invalid category ID",
          });
        }

        const category =
          await categoriesCollection.findOne({
            _id: new ObjectId(id),
          });

        if (!category) {
          return res.status(404).json({
            message:
              "Category not found",
          });
        }

        const productCount =
          await productsCollection.countDocuments({
            category: category.name,
          });

        if (productCount > 0) {
          return res.status(400).json({
            message:
              `Cannot delete this category because ${productCount} product(s) are using it`,
          });
        }

        await categoriesCollection.deleteOne({
          _id: new ObjectId(id),
        });

        res.status(200).json({
          message:
            "Category deleted successfully",
        });
      } catch (error) {
        console.error(
          "Failed to delete category:",
          error
        );

        res.status(500).json({
          message:
            "Failed to delete category",
        });
      }
    }
  );

  return router;
};

module.exports = categoryRoutes;