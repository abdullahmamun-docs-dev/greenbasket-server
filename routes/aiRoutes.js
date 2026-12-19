const express = require("express");
const { GoogleGenAI } = require("@google/genai");

function aiRoutes(client) {
  const router = express.Router();

  const apiKey = process.env.GEMINI_API_KEY;

  const ai = apiKey
    ? new GoogleGenAI({ apiKey })
    : null;

  router.post("/chat", async (req, res) => {
    try {
      const { message } = req.body;

      if (!message?.trim()) {
        return res.status(400).json({
          message: "Please enter a message.",
        });
      }

      if (!ai) {
        return res.status(500).json({
          message: "GEMINI_API_KEY is missing.",
        });
      }

      const db = client.db("greenbasket");

      const productsCollection =
        db.collection("products");

      const products = await productsCollection
        .find({
          status: {
            $regex: /^active$/i,
          },
        })
        .project({
          name: 1,
          category: 1,
          price: 1,
          discountedPrice: 1,
          unit: 1,
          stock: 1,
          storeName: 1,
        })
        .limit(100)
        .toArray();

      const catalogue = products
        .map((product) => {
          return [
            `Product: ${product.name}`,
            `Category: ${product.category || "N/A"}`,
            `Price: ৳${product.discountedPrice || product.price}`,
            `Original Price: ৳${product.price}`,
            `Unit: ${product.unit || "N/A"}`,
            `Stock: ${product.stock ?? 0}`,
            `Store: ${product.storeName || "GreenBasket Store"}`,
          ].join(" | ");
        })
        .join("\n");

      const prompt = `
You are the GreenBasket Grocery Assistant.

The user asked:
"${message.trim()}"

Here is the current GreenBasket product catalogue:

${catalogue}

Instructions:

1. Help the user with grocery shopping.
2. When recommending GreenBasket products, ONLY recommend products from the catalogue above.
3. Do not invent product names, prices, stores, stock or discounts.
4. If a suitable product is not available in the catalogue, clearly say that it is not currently available.
5. You can also provide general grocery advice when appropriate.
6. For shopping lists, include practical quantities and units.
7. Keep the response concise, useful and easy to read.
8. Mention product prices when recommending catalogue products.
`;

      const result =
        await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: prompt,
        });

      res.status(200).json({
        reply: result.text,
      });
    } catch (error) {
      console.error(
        "GEMINI ERROR:",
        error
      );

      res.status(500).json({
        message: "Gemini request failed.",
        error: error.message,
      });
    }
  });

  return router;
}

module.exports = aiRoutes;