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

        if (!name || !category || !price || !unit) {
          return res.status(400).json({
            message: "Name, category, price and unit are required",
          });
        }

        const numericPrice = Number(price);
        const numericDiscountedPrice =
          discountedPrice !== undefined &&
          discountedPrice !== ""
            ? Number(discountedPrice)
            : numericPrice;

        const numericStock = Number(stock) || 0;

        if (
          Number.isNaN(numericPrice) ||
          Number.isNaN(numericDiscountedPrice)
        ) {
          return res.status(400).json({
            message: "Price values must be valid numbers",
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

          storeId: req.storeId.toString(),
          storeName: req.store.name,

          availability:
            numericStock > 0 ? "In Stock" : "Out of Stock",

          createdAt: new Date(),
          updatedAt: new Date(),
        };

        const result = await productsCollection.insertOne(product);

        res.status(201).json({
          message: "Product created successfully",
          productId: result.insertedId,
        });
      } catch (error) {
        console.error("Failed to create product:", error);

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

        if (!name || !category || !price || !unit) {
          return res.status(400).json({
            message: "Name, category, price and unit are required",
          });
        }

        const numericPrice = Number(price);
        const numericDiscountedPrice =
          discountedPrice !== undefined &&
          discountedPrice !== ""
            ? Number(discountedPrice)
            : numericPrice;

        const numericStock = Number(stock) || 0;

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
            numericStock > 0 ? "In Stock" : "Out of Stock",

          updatedAt: new Date(),
        };

        const result = await productsCollection.updateOne(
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
        console.error("Failed to update product:", error);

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

        if (!ObjectId.isValid(id)) {
          return res.status(400).json({
            message: "Invalid product ID",
          });
        }

        const result = await productsCollection.deleteOne({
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
        console.error("Failed to delete product:", error);

        res.status(500).json({
          message: "Failed to delete product",
        });
      }
    }
  );

  return router;
};

module.exports = productRoutes;