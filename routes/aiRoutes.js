const express = require("express");
const { GoogleGenAI } = require("@google/genai");

function aiRoutes(client) {
  const router = express.Router();

  const apiKey = process.env.GEMINI_API_KEY;

  const ai = apiKey
    ? new GoogleGenAI({ apiKey })
    : null;

  // =========================================================
  // HELPERS
  // =========================================================

  const normalizeText = (text = "") => {
    return String(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s৳]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  };

  const normalizeProduct = (product) => {
    const name =
      product.name ||
      product.title ||
      product.productName ||
      "Unnamed Product";

    const category =
      product.category ||
      product.categoryName ||
      "General";

    const price = Number(product.price) || 0;

    const discountedPrice =
      Number(product.discountedPrice) > 0
        ? Number(product.discountedPrice)
        : null;

    const currentPrice =
      discountedPrice !== null
        ? discountedPrice
        : price;

    const stock = Number(product.stock) || 0;

    const store =
      typeof product.store === "string"
        ? product.store
        : product.storeName || "GreenBasket Store";

    return {
      id: product._id?.toString(),
      name,
      category,
      price: currentPrice,
      originalPrice: price,
      discountedPrice,
      unit: product.unit || "N/A",
      stock,
      store,
      status: product.status || "active",
      description: product.description || "",
    };
  };

  const isProductActive = (product) => {
    const status = String(
      product.status || "active"
    ).toLowerCase();

    return status === "active";
  };

  // =========================================================
  // CONVERSATION HISTORY
  // =========================================================

  const sanitizeHistory = (history) => {
    if (!Array.isArray(history)) {
      return [];
    }

    return history
      .filter(
        (item) =>
          item &&
          (item.role === "user" ||
            item.role === "assistant") &&
          typeof item.content === "string" &&
          item.content.trim()
      )
      .slice(-12)
      .map((item) => ({
        role: item.role,
        content: item.content
          .trim()
          .slice(0, 2500),
      }));
  };

  const formatHistoryForPrompt = (history) => {
    if (!history.length) {
      return "No previous conversation.";
    }

    return history
      .map((item) => {
        const role =
          item.role === "user"
            ? "CUSTOMER"
            : "GREENBASKET AI";

        return `${role}: ${item.content}`;
      })
      .join("\n\n");
  };

  // =========================================================
  // PRODUCT SEARCH WORDS
  // =========================================================

  const productStopWords = new Set([
    "the",
    "is",
    "are",
    "am",
    "do",
    "does",
    "did",
    "you",
    "have",
    "has",
    "got",
    "can",
    "could",
    "would",
    "should",
    "i",
    "me",
    "my",
    "your",
    "our",
    "what",
    "which",
    "where",
    "when",
    "who",
    "why",
    "how",
    "much",
    "many",
    "please",
    "tell",
    "show",
    "give",
    "about",
    "for",
    "with",
    "from",
    "and",
    "or",
    "to",
    "of",
    "in",
    "on",
    "at",
    "a",
    "an",
    "this",
    "that",
    "it",
    "there",
    "any",
    "available",
    "availability",
    "price",
    "prices",
    "cost",
    "costs",
    "stock",
    "taka",
    "tk",
    "bdt",
    "ase",
    "ache",
    "koto",
    "pawa",
    "jay",
    "ki",
    "kiya",
    "den",
    "dao",
    "daw",
    "lagbe",
    "chai",
    "cai",
    "kinbo",
    "kinte",
    "nibo",
    "bazar",
    "bajar",
    "list",
    "grocery",
    "groceries",
    "shopping",
    "product",
    "products",
  ]);

  const getMeaningfulWords = (text) => {
    return normalizeText(text)
      .split(/\s+/)
      .filter(
        (word) =>
          word.length >= 3 &&
          !productStopWords.has(word)
      );
  };

  // =========================================================
  // PRODUCT MATCHING
  // =========================================================

  const findProductMatches = (
    products,
    userMessage
  ) => {
    const normalizedMessage =
      normalizeText(userMessage);

    const queryWords =
      getMeaningfulWords(userMessage);

    if (!queryWords.length) {
      return [];
    }

    return products
      .map((product) => {
        const normalizedName =
          normalizeText(product.name);

        const nameWords =
          normalizedName.split(/\s+/);

        const exactPhraseMatch =
          normalizedMessage.includes(
            normalizedName
          );

        const matchedWords = [];

        for (const queryWord of queryWords) {
          const matched = nameWords.some(
            (nameWord) =>
              nameWord === queryWord ||
              (
                queryWord.length >= 5 &&
                nameWord.length >= 5 &&
                (
                  nameWord.startsWith(queryWord) ||
                  queryWord.startsWith(nameWord)
                )
              )
          );

          if (matched) {
            matchedWords.push(queryWord);
          }
        }

        const uniqueMatches = [
          ...new Set(matchedWords),
        ];

        let score =
          uniqueMatches.length;

        if (exactPhraseMatch) {
          score += 100;
        }

        return {
          product,
          score,
          matchCount: uniqueMatches.length,
          exactPhraseMatch,
        };
      })
      .filter(
        (item) => item.matchCount > 0
      )
      .sort((a, b) => {
        if (
          b.exactPhraseMatch !==
          a.exactPhraseMatch
        ) {
          return b.exactPhraseMatch
            ? 1
            : -1;
        }

        return b.score - a.score;
      });
  };

  // =========================================================
  // INTENT DETECTION
  // =========================================================

  const isGroceryListQuestion = (message) => {
    const text = normalizeText(message);

    const groceryListTerms = [
      "grocery list",
      "shopping list",
      "weekly grocery",
      "monthly grocery",
      "weekly shopping",
      "monthly shopping",
      "weekly groceries",
      "monthly groceries",
      "groceries for the week",
      "groceries for this week",
      "groceries for the month",
      "সাপ্তাহিক বাজার",
      "সাপ্তাহিক বাজারের তালিকা",
      "মাসিক বাজার",
      "মাসিক বাজারের তালিকা",
      "বাজারের তালিকা",
      "গ্রোসারি লিস্ট",
      "শপিং লিস্ট",
      "bazarer list",
      "bajarer list",
      "bazar list",
      "bajar list",
    ];

    return groceryListTerms.some((term) =>
      text.includes(term)
    );
  };

  const isPaymentQuestion = (message) => {
    const text = normalizeText(message);

    const paymentTerms = [
      "payment method",
      "payment methods",
      "how can i pay",
      "how do i pay",
      "ways to pay",
      "payment options",
      "pay online",
      "cash on delivery",
      "cod",
      "stripe",
      "পেমেন্ট মেথড",
      "পেমেন্ট অপশন",
      "কিভাবে পেমেন্ট",
      "কীভাবে পেমেন্ট",
      "কিভাবে টাকা দেব",
      "কীভাবে টাকা দেব",
    ];

    return paymentTerms.some((term) =>
      text.includes(term)
    );
  };

  const isProductQuestion = (message) => {
    return /do you have|have you got|available|availability|price|cost|stock|how much|ase|ache|koto|pawa jay|দাম|আছে|আছেন|পাওয়া যায়|স্টক/i.test(
      message
    );
  };

  const isRemainingBudgetQuestion = (message) => {
    const text = normalizeText(message);

    const remainingTerms = [
      "remaining",
      "remaining money",
      "remaining budget",
      "left",
      "left money",
      "left budget",
      "baki taka",
      "baki",
      "বাকি টাকা",
      "বাকি",
      "অবশিষ্ট",
      "অবশিষ্ট টাকা",
      "বাকি টাকায়",
      "baki taka dia",
      "baki taka diye",
      "baki taka dia ki",
      "baki taka diye ki",
    ];

    const buyTerms = [
      "buy",
      "can i buy",
      "what can i buy",
      "kinte",
      "kinbo",
      "nibo",
      "ki kinte",
      "ki kinbo",
      "কি কিনতে",
      "কি কিনব",
      "কী কিনতে",
      "কী কিনব",
      "কেনা",
    ];

    const hasRemainingTerm =
      remainingTerms.some((term) =>
        text.includes(term)
      );

    const hasBuyTerm =
      buyTerms.some((term) =>
        text.includes(term)
      );

    return (
      hasRemainingTerm &&
      (hasBuyTerm ||
        text.includes("ki") ||
        text.includes("কি") ||
        text.includes("what"))
    );
  };

  // =========================================================
  // MONEY / BUDGET EXTRACTION
  // =========================================================

  const extractMoney = (message) => {
    if (!message) {
      return null;
    }

    const text = String(message).toLowerCase();

    const patterns = [
      /(?:budget|within|under|have|of|around)\s*(?:is|of)?\s*(?:৳|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i,

      /(\d+(?:\.\d+)?)\s*(?:taka|tk|bdt|৳)/i,

      /(?:৳|rs\.?|₹)\s*(\d+(?:\.\d+)?)/i,

      /(\d+(?:\.\d+)?)\s*(?:টাকা)/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);

      if (match) {
        const amount = Number(match[1]);

        if (
          Number.isFinite(amount) &&
          amount > 0
        ) {
          return amount;
        }
      }
    }

    return null;
  };

  const extractBudget = (message) => {
    return extractMoney(message);
  };

  // =========================================================
  // PREVIOUS BUDGET / REMAINING MONEY
  // =========================================================

  const extractPreviousRemainingBudget = (
    history
  ) => {
    if (!Array.isArray(history)) {
      return null;
    }

    for (
      let index = history.length - 1;
      index >= 0;
      index--
    ) {
      const item = history[index];

      if (
        item?.role !== "assistant" ||
        typeof item.content !== "string"
      ) {
        continue;
      }

      const text = item.content;

      const patterns = [
        /remaining\s*(?:budget)?\s*[:\-]?\s*(?:৳|tk|taka|bdt)?\s*(-?\d+(?:\.\d+)?)/i,

        /বাকি\s*(?:টাকা|বাজেট)?\s*[:\-]?\s*(?:৳)?\s*(-?\d+(?:\.\d+)?)/i,

        /অবশিষ্ট\s*(?:টাকা|বাজেট)?\s*[:\-]?\s*(?:৳)?\s*(-?\d+(?:\.\d+)?)/i,
      ];

      for (const pattern of patterns) {
        const match = text.match(pattern);

        if (match) {
          const amount = Number(match[1]);

          if (Number.isFinite(amount)) {
            return amount;
          }
        }
      }
    }

    return null;
  };

  // =========================================================
  // BUDGET PLAN BUILDER
  // =========================================================

  const buildBudgetPlan = (
    products,
    budget,
    maxItems = 6
  ) => {
    const affordableProducts = products
      .filter(
        (product) =>
          product.stock > 0 &&
          product.price > 0 &&
          product.price <= budget
      )
      .sort((a, b) => {
        if (a.price !== b.price) {
          return a.price - b.price;
        }

        return a.name.localeCompare(
          b.name
        );
      });

    if (!affordableProducts.length) {
      return {
        selectedProducts: [],
        total: 0,
        remainingBudget: budget,
      };
    }

    const selectedProducts = [];

    let remainingBudget = budget;

    const usedCategories = new Set();

    // ---------------------------------------------------------
    // First pass:
    // Try to include different categories while NEVER
    // exceeding the remaining budget.
    // ---------------------------------------------------------

    for (const product of affordableProducts) {
      if (
        selectedProducts.length >= maxItems
      ) {
        break;
      }

      if (
        product.price > remainingBudget
      ) {
        continue;
      }

      const categoryKey =
        normalizeText(
          product.category
        );

      if (
        !usedCategories.has(categoryKey)
      ) {
        selectedProducts.push(product);

        usedCategories.add(categoryKey);

        remainingBudget -= product.price;
      }
    }

    // ---------------------------------------------------------
    // Second pass:
    // Fill remaining budget with affordable products.
    // ---------------------------------------------------------

    for (const product of affordableProducts) {
      if (
        selectedProducts.length >= maxItems
      ) {
        break;
      }

      if (
        selectedProducts.some(
          (item) =>
            item.id === product.id
        )
      ) {
        continue;
      }

      if (
        product.price <= remainingBudget
      ) {
        selectedProducts.push(product);

        remainingBudget -= product.price;
      }
    }

    const total =
      selectedProducts.reduce(
        (sum, product) =>
          sum + product.price,
        0
      );

    return {
      selectedProducts,
      total,
      remainingBudget: Math.max(
        0,
        budget - total
      ),
    };
  };

  // =========================================================
  // PRODUCTS WITHIN REMAINING BUDGET
  // =========================================================

  const getProductsWithinBudget = (
    products,
    budget,
    limit = 6
  ) => {
    return products
      .filter(
        (product) =>
          product.stock > 0 &&
          product.price > 0 &&
          product.price <= budget
      )
      .sort((a, b) => {
        const priceDifference =
          a.price - b.price;

        if (priceDifference !== 0) {
          return priceDifference;
        }

        return a.name.localeCompare(
          b.name
        );
      })
      .slice(0, limit);
  };

  // =========================================================
  // DIRECT PRODUCT RESPONSE
  // =========================================================

  const buildProductAnswer = (product) => {
    const discountAmount =
      product.originalPrice >
        product.price
        ? product.originalPrice -
        product.price
        : 0;

    let answer =
      `Yes, we have ${product.name} on GreenBasket.`;

    answer +=
      `\n\n💰 Price: ৳${product.price}`;

    if (
      product.unit &&
      product.unit !== "N/A"
    ) {
      answer +=
        ` per ${product.unit}`;
    }

    if (discountAmount > 0) {
      answer +=
        `\n🏷️ Original price: ৳${product.originalPrice}`;
    }

    if (product.stock > 0) {
      answer +=
        `\n📦 Stock: Available (${product.stock} in stock)`;
    } else {
      answer +=
        "\n📦 Stock: Currently out of stock";
    }

    if (product.store) {
      answer +=
        `\n🏪 Store: ${product.store}`;
    }

    return answer;
  };

  // =========================================================
  // GREENBASKET KNOWLEDGE
  // =========================================================

  const greenBasketKnowledge = `
GreenBasket is a grocery ordering and delivery platform.

==================================================
CUSTOMER FEATURES
==================================================

Customers can:

- Browse grocery products
- Search products
- View product details
- Add products to cart
- Manage their cart
- Checkout
- Provide delivery information
- Place orders
- View order history
- Track order status
- Cancel a pending order
- Use available payment methods

==================================================
PRODUCT DISCOVERY
==================================================

The AI assistant can help customers with:

- Product search
- Product recommendations
- Product alternatives
- Product price information
- Discount information
- Stock information
- Budget shopping
- Meal-based product suggestions
- Grocery planning

IMPORTANT:

Never invent GreenBasket products.

Never invent:

- Product names
- Product prices
- Discounts
- Stock quantities
- Store availability

The verified MongoDB product catalogue is the source
of truth for GreenBasket product information.

==================================================
GROCERY LISTS
==================================================

The assistant can create:

- Daily grocery lists
- Weekly grocery lists
- Monthly grocery lists
- Family grocery lists
- Budget grocery lists
- Meal-based grocery lists

For GreenBasket-specific lists, use verified products
only.

Estimated quantities are allowed, but must be clearly
described as estimates.

==================================================
BUDGET SHOPPING
==================================================

The assistant can help customers shop within:

- ৳300
- ৳500
- ৳1000
- Any other valid customer budget

Actual GreenBasket prices must be used.

The selected products must NEVER make the total exceed
the requested budget.

==================================================
MEAL PLANNING
==================================================

The assistant can help with:

- Breakfast
- Lunch
- Dinner
- Healthy meals
- Affordable meals
- Weekly meal plans
- Monthly meal plans

When GreenBasket products are recommended, use only
verified catalogue products.

==================================================
QUANTITY GUIDANCE
==================================================

General household quantity guidance may be provided.

Examples:

- kg
- grams
- litres
- millilitres
- pieces
- packs

Do not claim a package size exists unless it is verified.

==================================================
ORDER PROCESS
==================================================

The general ordering flow is:

1. Browse/search products
2. View product details
3. Add products to cart
4. Open cart
5. Checkout
6. Enter delivery information
7. Select payment method
8. Place order
9. Check My Orders / Order Details

==================================================
ORDER STATUS
==================================================

Normal order flow:

pending
-> confirm
-> Ready for Delivery
-> Out for Delivery
-> Delivered

Cancellation flow:

pending
-> cancelled

Only pending orders can be cancelled through the
customer cancellation flow.

==================================================
PAYMENT
==================================================

GreenBasket currently supports:

- Cash on Delivery (COD)
- Stripe online payment

Stripe payments are processed through Stripe Checkout
and verified by the application.

Never invent transaction IDs.

==================================================
PERSONAL ORDER DATA
==================================================

The AI assistant does not directly access a customer's
individual order records.

Never invent:

- Order IDs
- Order status
- Transaction IDs
- Payment status
- Delivery status
- Delivery address
- Personal order history

For actual order information, tell the customer to
check:

GreenBasket -> My Orders -> Order Details

==================================================
STORE MANAGER
==================================================

Store Managers can:

- Manage products
- Manage inventory
- View assigned-store orders
- Update order status

==================================================
ADMIN
==================================================

Administrators can:

- Manage users
- Manage stores
- Manage categories
- Monitor transactions
- Monitor analytics
- Monitor platform operations

==================================================
AI BEHAVIOR
==================================================

The assistant should understand:

- English
- Bangla
- Banglish
- Mixed Bangla-English
- Common spelling mistakes

Be:

- Friendly
- Accurate
- Concise
- Helpful
- Natural

Never guess GreenBasket-specific information.
`;

  // =========================================================
  // CHAT
  // =========================================================

  router.post("/chat", async (req, res) => {
    try {
      const {
        message,
        history = [],
      } = req.body;

      if (!message?.trim()) {
        return res.status(400).json({
          message: "Please enter a message.",
        });
      }

      if (!ai) {
        return res.status(500).json({
          message:
            "GEMINI_API_KEY is missing.",
        });
      }

      const userMessage =
        message.trim();

      const lowerMessage =
        normalizeText(userMessage);

      const conversationHistory =
        sanitizeHistory(history);

      const db =
        client.db("greenbasket");

      const productsCollection =
        db.collection("products");

      const categoriesCollection =
        db.collection("categories");

      const storesCollection =
        db.collection("stores");

      // =======================================================
      // LOAD VERIFIED PRODUCTS
      // =======================================================

      const rawProducts =
        await productsCollection
          .find({})
          .project({
            name: 1,
            title: 1,
            productName: 1,
            category: 1,
            categoryName: 1,
            price: 1,
            discountedPrice: 1,
            unit: 1,
            stock: 1,
            storeName: 1,
            store: 1,
            status: 1,
            description: 1,
          })
          .limit(300)
          .toArray();

      const products =
        rawProducts
          .map(normalizeProduct)
          .filter(isProductActive);

      console.log(
        `AI ACTIVE PRODUCTS: ${products.length}`
      );

      // =======================================================
      // 1. REMAINING BUDGET FOLLOW-UP
      // =======================================================

      if (
        isRemainingBudgetQuestion(
          userMessage
        )
      ) {
        const previousRemaining =
          extractPreviousRemainingBudget(
            conversationHistory
          );

        if (
          previousRemaining === null
        ) {
          return res.status(200).json({
            reply:
              "I couldn't determine the remaining budget from our previous conversation. Please tell me the remaining amount, for example: \"I have ৳100 left.\"",
          });
        }

        if (previousRemaining <= 0) {
          return res.status(200).json({
            reply:
              `Your previous grocery plan used the full budget, so there is no money remaining. You would need a new budget to add more products.`,
          });
        }

        const remainingProducts =
          getProductsWithinBudget(
            products,
            previousRemaining,
            6
          );

        if (
          remainingProducts.length === 0
        ) {
          return res.status(200).json({
            reply:
              `You have approximately ৳${previousRemaining} remaining, but I couldn't find an available GreenBasket product within that amount.`,
          });
        }

        const productLines =
          remainingProducts
            .map(
              (product) =>
                `• ${product.name} — ৳${product.price}${
                  product.unit !== "N/A"
                    ? ` / ${product.unit}`
                    : ""
                }`
            )
            .join("\n");

        return res.status(200).json({
          reply:
            `Yes. You have approximately **৳${previousRemaining}** remaining.\n\nYou could consider:\n\n${productLines}\n\nThese prices are based on the current GreenBasket catalogue.`,
        });
      }

      // =======================================================
      // 2. EXPLICIT NEW BUDGET SHOPPING
      // =======================================================

      const budget =
        extractBudget(userMessage);

      const isBudgetQuestion =
        budget !== null &&
        budget > 0 &&
        /budget|within|under|taka|tk|bdt|৳|buy|grocery|shopping|groceries|kinbo|kinte|nibo|bazar|bajar|টাকা|বাজেট|বাজার/i.test(
          lowerMessage
        );

      if (isBudgetQuestion) {
        const budgetPlan =
          buildBudgetPlan(
            products,
            budget,
            6
          );

        if (
          !budgetPlan.selectedProducts
            .length
        ) {
          return res.status(200).json({
            reply:
              `I couldn't find any currently available GreenBasket product within your ৳${budget} budget.`,
          });
        }

        const planItems =
          budgetPlan.selectedProducts
            .map(
              (product) =>
                `• ${product.name} — ৳${product.price}${
                  product.unit !== "N/A"
                    ? ` / ${product.unit}`
                    : ""
                }`
            )
            .join("\n");

        const budgetAnswer = `
🛒 **Your ৳${budget} Grocery Plan**

${planItems}

━━━━━━━━━━━━━━━━━━
💰 **Total: ৳${budgetPlan.total}**
💵 **Remaining budget: ৳${budgetPlan.remainingBudget}**

These products are based on currently available GreenBasket inventory and verified prices.
        `.trim();

        return res.status(200).json({
          reply: budgetAnswer,
        });
      }

      // =======================================================
      // 3. STRICT PRODUCT QUESTIONS
      // =======================================================

      if (
        !isGroceryListQuestion(
          userMessage
        ) &&
        !isPaymentQuestion(
          userMessage
        ) &&
        !isRemainingBudgetQuestion(
          userMessage
        ) &&
        isProductQuestion(userMessage)
      ) {
        const productMatches =
          findProductMatches(
            products,
            userMessage
          );

        const queryWords =
          getMeaningfulWords(
            userMessage
          );

        const bestMatch =
          productMatches[0];

        const requiredMatches =
          queryWords.length >= 2
            ? 2
            : 1;

        const validMatch =
          bestMatch &&
          (
            bestMatch.exactPhraseMatch ||
            bestMatch.matchCount >=
              requiredMatches
          );

        if (!validMatch) {
          console.log(
            "AI PRODUCT NOT FOUND:",
            userMessage
          );

          return res.status(200).json({
            reply:
              "Sorry, I couldn't find that product in the current GreenBasket catalogue.",
          });
        }

        return res.status(200).json({
          reply: buildProductAnswer(
            bestMatch.product
          ),
        });
      }

      // =======================================================
      // LOAD CATEGORIES
      // =======================================================

      const categories =
        await categoriesCollection
          .find({})
          .project({
            name: 1,
            description: 1,
            status: 1,
          })
          .limit(100)
          .toArray();

      // =======================================================
      // LOAD STORES
      // =======================================================

      const stores =
        await storesCollection
          .find({})
          .project({
            name: 1,
            storeName: 1,
            location: 1,
            address: 1,
            status: 1,
          })
          .limit(50)
          .toArray();

      // =======================================================
      // VERIFIED CONTEXT
      // =======================================================

      const productContext =
        products.map((product) => ({
          name: product.name,
          category: product.category,
          price: product.price,
          originalPrice:
            product.originalPrice,
          unit: product.unit,
          stock: product.stock,
          store: product.store,
          description:
            product.description,
        }));

      const categoryContext =
        categories.map((category) => ({
          name: category.name,
          description:
            category.description || "",
        }));

      const storeContext =
        stores.map((store) => ({
          name:
            store.name ||
            store.storeName ||
            "GreenBasket Store",
          location:
            store.location ||
            store.address ||
            "N/A",
        }));

      // =======================================================
      // CONVERSATION CONTEXT
      // =======================================================

      const conversationContext =
        formatHistoryForPrompt(
          conversationHistory
        );

      // =======================================================
      // GEMINI PROMPT
      // =======================================================

      const prompt = `
You are GreenBasket AI, the official smart grocery
assistant for the GreenBasket grocery ordering and
delivery platform.

Your job is to understand the customer's current
message together with the previous conversation and
provide an accurate, natural and helpful response.

==================================================
PREVIOUS CONVERSATION
==================================================

${conversationContext}

==================================================
CURRENT CUSTOMER MESSAGE
==================================================

${userMessage}

==================================================
VERIFIED GREENBASKET PRODUCTS
==================================================

${JSON.stringify(
  productContext,
  null,
  2
)}

==================================================
VERIFIED CATEGORIES
==================================================

${JSON.stringify(
  categoryContext,
  null,
  2
)}

==================================================
VERIFIED STORES
==================================================

${JSON.stringify(
  storeContext,
  null,
  2
)}

==================================================
GREENBASKET KNOWLEDGE
==================================================

${greenBasketKnowledge}

==================================================
CONVERSATION RULES
==================================================

1. CONTEXT AWARENESS

Use the previous conversation when the customer's
current message is a follow-up.

Examples:

Customer:
"300 takar modde bazar dao"

AI:
creates a ৳300 plan.

Customer:
"baki taka dia ki kinte parbo?"

The AI must understand that "baki taka" refers to
the previous grocery plan.

Do not ask the customer to repeat information that
is clearly available in the conversation.

==================================================

2. CURRENT MESSAGE HAS PRIORITY

If the current message provides a new budget,
product or instruction, use the new information.

Do not blindly follow an old message.

==================================================

3. VERIFIED PRODUCT DATA

GreenBasket product names, prices, stock, stores,
categories and discounts must come only from the
verified data provided above.

Never invent product information.

==================================================

4. NO PRODUCT HALLUCINATION

If a requested product is not in the verified
catalogue, clearly say:

"Sorry, I couldn't find that product in the current
GreenBasket catalogue."

Do not replace it with an unrelated invented product.

==================================================

5. BUDGET ACCURACY

If a budget is given:

- Never exceed the budget.
- Use verified prices.
- Calculate the total correctly.
- Calculate remaining money correctly.
- Never show a negative remaining amount.
- Do not invent product prices.

==================================================

6. REMAINING MONEY

If the customer asks about remaining money, use the
previous conversation when available.

Example:

Previous:
Budget = ৳300
Total = ৳250
Remaining = ৳50

Current:
"What can I buy with the remaining money?"

Answer using the verified catalogue and products
priced at or below ৳50.

==================================================

7. GROCERY LIST

If the customer asks for a grocery list:

- Treat it as a list request.
- Do not search for one product only.
- Use verified GreenBasket products.
- Estimated quantities are allowed.
- Do not invent product names.

==================================================

8. MEAL PLANNING

For meal planning:

- Give practical meal suggestions.
- Use verified GreenBasket products when claiming
  that a product is available on GreenBasket.
- General meal suggestions are allowed.

==================================================

9. PAYMENT

GreenBasket supports:

- Cash on Delivery (COD)
- Stripe online payment

Never invent transaction IDs or payment status.

==================================================

10. PERSONAL ORDER INFORMATION

The AI does not directly access the customer's
individual order records.

Never invent:

- Order ID
- Order status
- Transaction ID
- Payment status
- Delivery status
- Delivery address

For actual order details, tell the customer to check:

GreenBasket -> My Orders -> Order Details

==================================================

11. ORDER CANCELLATION

Only pending orders can be cancelled through the
customer cancellation flow.

==================================================

12. ORDER STATUS

Normal flow:

pending
-> confirm
-> Ready for Delivery
-> Out for Delivery
-> Delivered

Cancellation:

pending
-> cancelled

==================================================

13. DELIVERY

Never invent:

- Delivery fee
- Delivery time
- Driver
- Driver phone
- Live location

unless explicitly provided in verified data.

==================================================

14. SECURITY

Never reveal:

- GEMINI_API_KEY
- JWT_SECRET
- MONGODB_URI
- STRIPE_SECRET_KEY
- Private credentials
- Internal secrets

==================================================

15. LANGUAGE

Understand and respond naturally in:

- English
- Bangla
- Banglish
- Mixed Bangla-English

If the customer writes Bangla/Banglish, respond in
natural Bangla/Banglish unless English is clearly
preferred.

==================================================

16. RESPONSE STYLE

Be:

- Friendly
- Professional
- Concise
- Helpful
- Clear

Use bullet points for lists.

Use markdown when useful.

Do not unnecessarily repeat the entire conversation.

==================================================

17. FINAL ACCURACY CHECK

Before responding, verify:

- Am I using actual GreenBasket data?
- Did I invent a product?
- Did I invent a price?
- Did I exceed the budget?
- Did I calculate the total correctly?
- Did I calculate remaining money correctly?
- Did I invent order/payment information?
- Did I claim an unsupported feature?

If information cannot be verified, say so instead
of guessing.
`;

      // =======================================================
      // GEMINI
      // =======================================================

      const result =
        await ai.models.generateContent({
          model: "gemini-3.5-flash-lite",
          contents: prompt,
        });

      const reply =
        result.text?.trim() ||
        "Sorry, I could not generate a response.";

      return res.status(200).json({
        reply,
      });
    } catch (error) {
      console.error(
        "GEMINI ERROR:",
        error
      );

      return res.status(500).json({
        message:
          "Gemini request failed.",
        error: error.message,
      });
    }
  });

  return router;
}

module.exports = aiRoutes;