const express = require("express");
const { ObjectId } = require("mongodb");

const { verifyToken } = require("../middleware/authMiddleware");
const { getStoreForManager } = require("../middleware/storeMiddleware");

const productRoutes = (client) => {
  const router = express.Router();

  const db = client.db("greenbasket");
  const productsCollection = db.collection("products");

  // Test route
  router.get("/test", (req, res) => {
    res.json({
      message: "Product router is working",
    });
  });

  // // Temporary category debug route
  // router.get("/debug/categories", async (req, res) => {
  //   try {
  //     const categoryStats = await productsCollection
  //       .aggregate([
  //         {
  //           $group: {
  //             _id: "$category",
  //             count: { $sum: 1 },
  //           },
  //         },
  //         {
  //           $sort: {
  //             count: -1,
  //           },
  //         },
  //       ])
  //       .toArray();

  //     res.status(200).json(categoryStats);
  //   } catch (error) {
  //     console.error(
  //       "Failed to load product category stats:",
  //       error
  //     );

  //     res.status(500).json({
  //       message: "Failed to load product category stats",
  //     });
  //   }
  // });

  // Get all products
  router.get("/", async (req, res) => {
    try {
      const products = await productsCollection
        .find({})
        .sort({ createdAt: -1 })
        .toArray();

      res.status(200).json(products);
    } catch (error) {
      console.error("Failed to fetch products:", error);

      res.status(500).json({
        message: "Failed to fetch products",
      });
    }
  });

  // Get products for logged-in store manager
  router.get(
    "/manager",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const managerStoreId = req.storeId.toString();

        const products = await productsCollection
          .find({
            storeId: managerStoreId,
          })
          .sort({ createdAt: -1 })
          .toArray();

        res.status(200).json(products);
      } catch (error) {
        console.error(
          "Failed to fetch manager products:",
          error
        );

        res.status(500).json({
          message: "Failed to fetch manager products",
        });
      }
    }
  );

  // Get single product
  router.get("/:id", async (req, res) => {
    try {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({
          message: "Invalid product ID",
        });
      }

      const product = await productsCollection.findOne({
        _id: new ObjectId(id),
      });

      if (!product) {
        return res.status(404).json({
          message: "Product not found",
        });
      }

      res.status(200).json(product);
    } catch (error) {
      console.error("Failed to fetch product:", error);

      res.status(500).json({
        message: "Failed to fetch product",
      });
    }
  });

  // Create product
  router.post(
    "/",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const {
          name,
          category,
          description,
          price,
          discountedPrice,
          unit,
          stock,
          image,
        } = req.body;

        // Required field validation
        if (
          !name?.trim() ||
          !category?.trim() ||
          price === undefined ||
          price === "" ||
          !unit?.trim()
        ) {
          return res.status(400).json({
            message:
              "Name, category, price and unit are required",
          });
        }

        // Convert values to numbers
        const numericPrice = Number(price);

        const numericDiscountedPrice =
          discountedPrice !== undefined &&
            discountedPrice !== ""
            ? Number(discountedPrice)
            : numericPrice;

        const numericStock =
          stock !== undefined && stock !== ""
            ? Number(stock)
            : 0;

        // Number validation
        if (
          !Number.isFinite(numericPrice) ||
          !Number.isFinite(numericDiscountedPrice) ||
          !Number.isFinite(numericStock)
        ) {
          return res.status(400).json({
            message:
              "Price, discounted price and stock must be valid numbers",
          });
        }

        // Price validation
        if (numericPrice < 0) {
          return res.status(400).json({
            message: "Price cannot be negative",
          });
        }

        // Discounted price validation
        if (numericDiscountedPrice < 0) {
          return res.status(400).json({
            message: "Discounted price cannot be negative",
          });
        }

        if (numericDiscountedPrice > numericPrice) {
          return res.status(400).json({
            message:
              "Discounted price cannot be greater than the original price",
          });
        }

        // Stock validation
        if (numericStock < 0) {
          return res.status(400).json({
            message: "Stock cannot be negative",
          });
        }

        const product = {
          name: name.trim(),
          category: category.trim(),
          description: description?.trim() || "",

          price: numericPrice,
          discountedPrice: numericDiscountedPrice,

          unit: unit.trim(),
          stock: numericStock,
          image: image?.trim() || "",

          // Store information comes from authenticated manager
          storeId: req.storeId.toString(),
          storeName:
            req.store.name ||
            req.store.storeName ||
            "GreenBasket Store",

          availability:
            numericStock > 0
              ? "In Stock"
              : "Out of Stock",

          createdAt: new Date(),
          updatedAt: new Date(),
        };

        const result =
          await productsCollection.insertOne(product);

        res.status(201).json({
          message: "Product created successfully",
          productId: result.insertedId,
        });
      } catch (error) {
        console.error(
          "Failed to create product:",
          error
        );

        res.status(500).json({
          message: "Failed to create product",
        });
      }
    }
  );

  // Update product
  router.patch(
    "/:id",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const { id } = req.params;

        // Product ID validation
        if (!ObjectId.isValid(id)) {
          return res.status(400).json({
            message: "Invalid product ID",
          });
        }

        const {
          name,
          category,
          description,
          price,
          discountedPrice,
          unit,
          stock,
          image,
        } = req.body;

        // Required field validation
        if (
          !name?.trim() ||
          !category?.trim() ||
          price === undefined ||
          price === "" ||
          !unit?.trim()
        ) {
          return res.status(400).json({
            message:
              "Name, category, price and unit are required",
          });
        }

        // Convert values to numbers
        const numericPrice = Number(price);

        const numericDiscountedPrice =
          discountedPrice !== undefined &&
            discountedPrice !== ""
            ? Number(discountedPrice)
            : numericPrice;

        const numericStock =
          stock !== undefined && stock !== ""
            ? Number(stock)
            : 0;

        // Number validation
        if (
          !Number.isFinite(numericPrice) ||
          !Number.isFinite(numericDiscountedPrice) ||
          !Number.isFinite(numericStock)
        ) {
          return res.status(400).json({
            message:
              "Price, discounted price and stock must be valid numbers",
          });
        }

        // Price validation
        if (numericPrice < 0) {
          return res.status(400).json({
            message: "Price cannot be negative",
          });
        }

        // Discounted price validation
        if (numericDiscountedPrice < 0) {
          return res.status(400).json({
            message: "Discounted price cannot be negative",
          });
        }

        if (numericDiscountedPrice > numericPrice) {
          return res.status(400).json({
            message:
              "Discounted price cannot be greater than the original price",
          });
        }

        // Stock validation
        if (numericStock < 0) {
          return res.status(400).json({
            message: "Stock cannot be negative",
          });
        }

        const updatedProduct = {
          name: name.trim(),
          category: category.trim(),
          description: description?.trim() || "",

          price: numericPrice,
          discountedPrice: numericDiscountedPrice,

          unit: unit.trim(),
          stock: numericStock,
          image: image?.trim() || "",

          availability:
            numericStock > 0
              ? "In Stock"
              : "Out of Stock",

          updatedAt: new Date(),
        };

        // Important:
        // Manager can update only products
        // belonging to their assigned store.
        const result =
          await productsCollection.updateOne(
            {
              _id: new ObjectId(id),
              storeId: req.storeId.toString(),
            },
            {
              $set: updatedProduct,
            }
          );

        if (result.matchedCount === 0) {
          return res.status(404).json({
            message:
              "Product not found in your assigned store",
          });
        }

        res.status(200).json({
          message: "Product updated successfully",
        });
      } catch (error) {
        console.error(
          "Failed to update product:",
          error
        );

        res.status(500).json({
          message: "Failed to update product",
        });
      }
    }
  );

  // Delete product
  router.delete(
    "/:id",
    verifyToken,
    getStoreForManager(client),
    async (req, res) => {
      try {
        const { id } = req.params;

        // Product ID validation
        if (!ObjectId.isValid(id)) {
          return res.status(400).json({
            message: "Invalid product ID",
          });
        }

        // Manager can delete only products
        // belonging to their assigned store.
        const result =
          await productsCollection.deleteOne({
            _id: new ObjectId(id),
            storeId: req.storeId.toString(),
          });

        if (result.deletedCount === 0) {
          return res.status(404).json({
            message:
              "Product not found in your assigned store",
          });
        }

        res.status(200).json({
          message: "Product deleted successfully",
        });
      } catch (error) {
        console.error(
          "Failed to delete product:",
          error
        );

        res.status(500).json({
          message: "Failed to delete product",
        });
      }
    }
  );

  return router;
};

module.exports = productRoutes;