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
        content: item.content.trim().slice(0, 2500),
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
              (queryWord.length >= 5 &&
                nameWord.length >= 5 &&
                (nameWord.startsWith(queryWord) ||
                  queryWord.startsWith(nameWord)))
          );

          if (matched) {
            matchedWords.push(queryWord);
          }
        }

        const uniqueMatches = [
          ...new Set(matchedWords),
        ];

        let score = uniqueMatches.length;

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
      .filter((item) => item.matchCount > 0)
      .sort((a, b) => {
        if (
          b.exactPhraseMatch !==
          a.exactPhraseMatch
        ) {
          return b.exactPhraseMatch ? 1 : -1;
        }

        return b.score - a.score;
      });
  };

  // =========================================================
  // CATEGORY / ALTERNATIVE MATCHING
  // =========================================================

  const categoryAliases = {
    fruit: [
      "fruit",
      "fruits",
      "ফল",
      "fol",
      "folfol",
    ],
    vegetable: [
      "vegetable",
      "vegetables",
      "veggie",
      "veggies",
      "সবজি",
      "shobji",
      "sobji",
    ],
    meat: [
      "meat",
      "মাংস",
      "mangsho",
    ],
    chicken: [
      "chicken",
      "মুরগি",
      "murgi",
    ],
    fish: [
      "fish",
      "মাছ",
      "mach",
    ],
    dairy: [
      "dairy",
      "milk",
      "দুধ",
      "dudh",
    ],
    bakery: [
      "bakery",
      "bread",
      "বেকারি",
      "রুটি",
      "পাউরুটি",
    ],
    grocery: [
      "grocery",
      "groceries",
      "গrocery",
      "মুদি",
      "bazar",
      "bajar",
      "বাজার",
    ],
  };

  const detectCategory = (message, categories = []) => {
    const text = normalizeText(message);

    for (const [key, aliases] of Object.entries(
      categoryAliases
    )) {
      if (
        aliases.some((alias) =>
          text.includes(normalizeText(alias))
        )
      ) {
        return key;
      }
    }

    const matchedDbCategory = categories.find(
      (category) => {
        const name = normalizeText(
          category.name || ""
        );

        return (
          name &&
          text.includes(name)
        );
      }
    );

    return matchedDbCategory?.name || null;
  };

  const isCategoryQuestion = (message) => {
    const text = normalizeText(message);

    return (
      /what.*(fruit|fruits|vegetable|vegetables|meat|fish|dairy|bakery)/i.test(
        text
      ) ||
      /which.*(fruit|fruits|vegetable|vegetables|meat|fish|dairy|bakery)/i.test(
        text
      ) ||
      /show.*(fruit|fruits|vegetable|vegetables|meat|fish|dairy|bakery)/i.test(
        text
      ) ||
      /do you have.*(fruit|fruits|vegetable|vegetables|meat|fish|dairy|bakery)/i.test(
        text
      ) ||
      /ফল|সবজি|মাংস|মাছ|দুধ/i.test(message)
    );
  };

  const isAlternativeQuestion = (message) => {
    const text = normalizeText(message);

    return (
      /if not/i.test(text) ||
      /instead/i.test(text) ||
      /alternative/i.test(text) ||
      /another/i.test(text) ||
      /similar/i.test(text) ||
      /অন্য/i.test(message) ||
      /বিকল্প/i.test(message) ||
      /পরিবর্তে/i.test(message)
    );
  };

  const getCategoryProducts = (
    products,
    categoryKey
  ) => {
    if (!categoryKey) {
      return [];
    }

    const aliases =
      categoryAliases[categoryKey] || [
        categoryKey,
      ];

    return products.filter((product) => {
      const productCategory =
        normalizeText(product.category);

      const productName =
        normalizeText(product.name);

      return aliases.some((alias) => {
        const normalizedAlias =
          normalizeText(alias);

        return (
          productCategory.includes(
            normalizedAlias
          ) ||
          normalizedAlias.includes(
            productCategory
          ) ||
          productName.includes(
            normalizedAlias
          )
        );
      });
    });
  };

  const buildCategoryAnswer = (
    products,
    categoryKey
  ) => {
    const availableProducts =
      getCategoryProducts(
        products,
        categoryKey
      ).filter(
        (product) => product.stock > 0
      );

    if (!availableProducts.length) {
      return null;
    }

    const displayProducts =
      availableProducts.slice(0, 10);

    const title =
      categoryKey === "fruit"
        ? "🍎 Available Fruits"
        : categoryKey === "vegetable"
          ? "🥬 Available Vegetables"
          : categoryKey === "meat"
            ? "🥩 Available Meat"
            : categoryKey === "chicken"
              ? "🍗 Available Chicken Products"
              : categoryKey === "fish"
                ? "🐟 Available Fish"
                : categoryKey === "dairy"
                  ? "🥛 Available Dairy Products"
                  : categoryKey === "bakery"
                    ? "🍞 Available Bakery Products"
                    : "🛒 Available Products";

    const lines = displayProducts
      .map(
        (product) =>
          `• ${product.name} — ৳${product.price}${product.unit !== "N/A"
            ? ` / ${product.unit}`
            : ""
          } — ${product.stock} in stock`
      )
      .join("\n");

    return `${title}\n\n${lines}\n\nThese products are based on the current GreenBasket catalogue.`;
  };

  const findAlternativeProducts = (
    products,
    userMessage
  ) => {
    const categoryKey = detectCategory(userMessage);

    if (!categoryKey) {
      return [];
    }

    return getCategoryProducts(
      products,
      categoryKey
    )
      .filter(
        (product) => product.stock > 0
      )
      .slice(0, 5);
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
  // MONEY / BUDGET
  // =========================================================
  const extractMoney = (message) => {
    if (!message) {
      return null;
    }

    const text = String(message).toLowerCase();

    // Only treat a number as money when it is explicitly
    // connected to a currency or a clear budget phrase.
    const patterns = [
      // ৳500 / ₹500 / Rs.500
      /(?:৳|rs\.?|₹)\s*(\d+(?:\.\d+)?)/i,

      // 500 taka / 500 tk / 500 bdt
      /(\d+(?:\.\d+)?)\s*(?:taka|tk|bdt|টাকা)/i,

      // budget 500 / budget is 500 / budget of 500
      /(?:budget)\s*(?:is|of|:)?\s*(?:৳|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i,

      // within 500 / under 500 / within ৳500 / under ৳500
      /(?:within|under)\s*(?:৳|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i,

      // have 500 taka / have ৳500
      /(?:have|has)\s*(?:৳|rs\.?|₹)?\s*(\d+(?:\.\d+)?)\s*(?:taka|tk|bdt|টাকা)?/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);

      if (!match) {
        continue;
      }

      const amount = Number(match[1]);

      if (
        Number.isFinite(amount) &&
        amount > 0
      ) {
        // The "have 500" pattern is only valid if the
        // number is explicitly followed by a currency.
        if (
          /(?:have|has)/i.test(pattern.source) &&
          !/(?:৳|rs\.?|₹|\btaka\b|\btk\b|\bbdt\b|টাকা)/i.test(
            text
          )
        ) {
          continue;
        }

        return amount;
      }
    }

    return null;
  };

  const extractBudget = (message) => {
    return extractMoney(message);
  };

  // =========================================================
  // PREVIOUS BUDGET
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
  // BUDGET PLAN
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
  // PRODUCTS WITHIN BUDGET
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

CUSTOMER FEATURES:

- Browse grocery products
- Search products
- View product details
- Add products to cart
- Manage cart
- Checkout
- Enter delivery information
- Place orders
- View order history
- Track order status
- Cancel pending orders
- Use payment methods
- Use wishlist
- Use coupons when available

CART:

Customers can add products to the cart, increase or
decrease quantities, remove products, view subtotal,
apply available discounts/coupons and continue to
checkout.

The AI does not directly see the customer's live cart
contents unless that information is explicitly provided
to the AI request.

Never invent the customer's cart items, quantities or
cart total.

PRODUCT DISCOVERY:

The assistant can help with:

- Product search
- Category search
- Product recommendations
- Product alternatives
- Price information
- Discount information
- Stock information
- Budget shopping
- Meal-based suggestions
- Grocery planning

IMPORTANT:

Never invent GreenBasket-specific product information.

The verified MongoDB catalogue is the source of truth.

GROCERY LISTS:

The assistant can create:

- Daily grocery lists
- Weekly grocery lists
- Monthly grocery lists
- Family grocery lists
- Budget grocery lists
- Meal-based grocery lists

For GreenBasket-specific recommendations, use verified
products only.

Estimated quantities are allowed but must be described
as estimates.

BUDGET:

Use actual GreenBasket prices.

Never exceed the requested budget.

MEAL PLANNING:

The assistant can help with:

- Breakfast
- Lunch
- Dinner
- Healthy meals
- Affordable meals
- Weekly meal plans
- Monthly meal plans
- Cooking ingredient suggestions

QUANTITY:

General household quantity guidance may be provided.

Examples:

- kg
- grams
- litres
- millilitres
- pieces
- packs

Do not claim a package size exists unless verified.

ORDER PROCESS:

1. Browse/search products
2. View product details
3. Add products to cart
4. Open cart
5. Checkout
6. Enter delivery information
7. Select payment method
8. Place order
9. Check My Orders / Order Details

PAYMENT:

GreenBasket supports:

- Cash on Delivery (COD)
- Stripe online payment

Never invent transaction IDs.

ORDER INFORMATION:

The AI does not directly access personal order records.

Never invent:

- Order IDs
- Order status
- Transaction IDs
- Payment status
- Delivery status
- Delivery address
- Personal order history

For actual order details:
GreenBasket -> My Orders -> Order Details

ORDER CANCELLATION:

Only pending orders can be cancelled through the
customer cancellation flow.

SECURITY:

Never reveal:

- GEMINI_API_KEY
- JWT_SECRET
- MONGODB_URI
- STRIPE_SECRET_KEY
- Private credentials
- Internal secrets

LANGUAGE:

Understand and respond naturally in:

- English
- Bangla
- Banglish
- Mixed Bangla-English
- Common spelling mistakes

Be friendly, professional, concise, helpful and natural.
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
      // 1. REMAINING BUDGET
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
              "Your previous grocery plan used the full budget, so there is no money remaining.",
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
                `• ${product.name} — ৳${product.price}${product.unit !== "N/A"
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
      // 2. EXPLICIT NEW BUDGET
      // =======================================================

      const budget =
        extractBudget(userMessage);

      const hasExplicitBudgetTerm =
        /budget|within|under|taka|tk|bdt|৳|টাকা|বাজেট/i.test(
          lowerMessage
        );

      const isBudgetQuestion =
        budget !== null &&
        budget > 0 &&
        hasExplicitBudgetTerm;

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
                `• ${product.name} — ৳${product.price}${product.unit !== "N/A"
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
      // 3. CATEGORY QUESTIONS
      // =======================================================

      if (
        isCategoryQuestion(userMessage)
      ) {
        const categoryKey =
          detectCategory(
            userMessage,
            categories
          );

        const categoryAnswer =
          buildCategoryAnswer(
            products,
            categoryKey
          );

        if (categoryAnswer) {
          return res.status(200).json({
            reply: categoryAnswer,
          });
        }
      }
      const isQuantityQuestion = (message) => {
        const text = normalizeText(message);

        return (
          /how much.*(should i|do i need|need to|buy|need)/i.test(text) ||
          /how many.*(should i|do i need|need to|buy|need)/i.test(text) ||
          /(family|people|person|members|জন|পরিবার).*(week|month|দিন|সপ্তাহ|মাস)/i.test(
            text
          ) ||
          /(week|weekly|month|monthly|সপ্তাহ|মাস).*(family|people|person|members|জন|পরিবার)/i.test(
            text
          )
        );
      };

      // =======================================================
      // 4. PRODUCT / ALTERNATIVE QUESTIONS
      // =======================================================

      if (
        isProductQuestion(userMessage) &&
        !isQuantityQuestion(userMessage)
      ) {
        const productMatches =
          findProductMatches(
            products,
            userMessage
          );

        const bestMatch =
          productMatches[0];

        if (bestMatch) {
          return res.status(200).json({
            reply: buildProductAnswer(
              bestMatch.product
            ),
          });
        }

        if (
          isAlternativeQuestion(
            userMessage
          )
        ) {
          const alternatives =
            findAlternativeProducts(
              products,
              userMessage
            );

          if (alternatives.length) {
            const lines =
              alternatives
                .map(
                  (product) =>
                    `• ${product.name} — ৳${product.price}${product.unit !== "N/A"
                      ? ` / ${product.unit}`
                      : ""
                    }`
                )
                .join("\n");

            return res.status(200).json({
              reply:
                `I couldn't find the requested product in the current GreenBasket catalogue.\n\nHere are some available alternatives:\n\n${lines}`,
            });
          }
        }

        // Do NOT stop here.
        // Let Gemini understand the complete request.
      }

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

      const conversationContext =
        formatHistoryForPrompt(
          conversationHistory
        );

      // =======================================================
      // GEMINI PROMPT
      // =======================================================

      const prompt = `
You are GreenBasket AI, the official smart grocery
assistant for GreenBasket.

You must answer the customer's actual question.
Do not assume every question is a product lookup.

==================================================
PREVIOUS CONVERSATION
==================================================

${conversationContext}

==================================================
CURRENT CUSTOMER MESSAGE
==================================================

${userMessage}

==================================================
VERIFIED PRODUCTS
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
IMPORTANT RESPONSE RULES
==================================================

1. UNDERSTAND THE QUESTION FIRST

Determine whether the customer wants:

- A specific product
- A category
- An alternative
- A grocery list
- A meal suggestion
- A quantity recommendation
- A budget plan
- A cart explanation
- A payment explanation
- An order explanation
- General grocery advice
- Something else

Do not answer every question as:
"I couldn't find that product."

==================================================
CATEGORY QUESTIONS

If the customer asks:

"What fruits do you have?"

"Which vegetables are available?"

"Do you have any meat?"

Use the verified product catalogue and list actual
available products from that category.

==================================================
ALTERNATIVES

If a requested product is unavailable:

1. Clearly say it is not currently available.
2. Identify its likely category from the request.
3. Suggest available products from the same or closely
   related category.
4. Use only verified catalogue products.
5. Never invent an alternative.

==================================================
MEAL QUESTIONS

If the customer asks:

"What groceries do I need for chicken curry?"

Give practical ingredients and quantities.

If recommending GreenBasket products, use verified
catalogue products.

Example format:

🍗 Chicken Curry Shopping List

• Chicken — estimated 1 kg
• Onion — estimated 500 g
• Tomato — estimated 250 g
• Cooking oil — estimated 250 ml

Clearly label quantities as estimates.

==================================================
QUANTITY QUESTIONS

If the customer asks:

"How much rice should I buy for a family of 4?"

Give a reasonable general estimate.

Do NOT invent a budget.

For example:

For 4 people for one week, approximately 4–6 kg of
rice may be reasonable depending on how often rice is
eaten.

If GreenBasket products are mentioned, use verified
product units.

==================================================
BUDGET

If the customer gives a budget:

- Never exceed it.
- Use actual GreenBasket prices.
- Calculate totals correctly.
- Show remaining amount.

If NO budget is given, never invent one.

==================================================
GROCERY LIST

Create useful grocery lists for:

- Daily
- Weekly
- Monthly
- Family
- Meal-based
- Budget-based shopping

Use actual GreenBasket products when product
availability is claimed.

==================================================
CART

You may explain:

- How to add products to cart
- How to change quantity
- How to remove products
- How checkout works
- How subtotal and total work
- How coupons/discounts affect checkout

You DO NOT have access to the customer's live cart
unless cart data is explicitly supplied.

Never invent their cart items, quantities or total.

==================================================
PAYMENT

GreenBasket supports:

- Cash on Delivery
- Stripe online payment

Never invent payment records or transaction IDs.

==================================================
ORDERS

The AI does not directly access personal orders.

Never invent:

- Order IDs
- Payment status
- Delivery status
- Transaction IDs
- Delivery address

For actual order information, tell the customer:

GreenBasket -> My Orders -> Order Details

==================================================
GENERAL QUESTIONS

For general grocery questions, answer normally and
helpfully.

Examples:

"What should I look for when buying fresh vegetables?"

"How should I store potatoes?"

"What is a healthy breakfast?"

Answer the question directly.

==================================================
LANGUAGE

Understand:

- English
- Bangla
- Banglish
- Mixed language
- Common spelling mistakes

Reply naturally in the customer's language.

==================================================
TRUTHFULNESS

Never invent:

- Product names
- Prices
- Stock
- Discounts
- Stores
- Order data
- Payment data

If GreenBasket-specific information cannot be verified,
say so clearly.

==================================================
STYLE

Be:

- Professional
- Friendly
- Specific
- Concise
- Helpful

Use bullets and headings when useful.

Do not respond with a generic refusal when you can
actually answer the customer's question.

==================================================
FINAL CHECK

Before answering:

- Did I understand the question?
- Am I answering the actual question?
- Did I invent GreenBasket data?
- Did I invent a budget?
- Did I invent personal order/cart data?
- If recommending products, are they verified?
`;

      // =======================================================
      // GEMINI
      // =======================================================

      let reply = "";

      if (ai) {
        const modelsToTry = [
          "gemini-3.5-flash-lite",
          "gemini-3.8-flash",
        ];

        let lastError = null;

        for (const model of modelsToTry) {
          try {
            const result =
              await ai.models.generateContent({
                model,
                contents: prompt,
              });

            reply =
              result.text?.trim() || "";

            if (reply) {
              break;
            }
          } catch (error) {
            lastError = error;

            console.error(
              `GEMINI ERROR (${model}):`,
              error?.message || error
            );
          }
        }

        if (!reply && lastError) {
          console.error(
            "ALL GEMINI MODELS FAILED:",
            lastError?.message || lastError
          );
        }
      }

      // =======================================================
      // FALLBACK RESPONSE
      // =======================================================

      if (!reply) {
        const categoryKey =
          detectCategory(
            userMessage,
            categories
          );

        if (categoryKey) {
          const categoryAnswer =
            buildCategoryAnswer(
              products,
              categoryKey
            );

          if (categoryAnswer) {
            return res.status(200).json({
              reply: categoryAnswer,
            });
          }
        }

        const productMatches =
          findProductMatches(
            products,
            userMessage
          );

        if (productMatches.length) {
          return res.status(200).json({
            reply: buildProductAnswer(
              productMatches[0].product
            ),
          });
        }

        if (
          isPaymentQuestion(
            userMessage
          )
        ) {
          return res.status(200).json({
            reply:
              "GreenBasket supports two payment methods: Cash on Delivery (COD) and Stripe online payment.",
          });
        }

        return res.status(200).json({
          reply:
            "I'm here to help with GreenBasket products, categories, prices, availability, alternatives, grocery lists, meal planning, quantities, budgets, cart, checkout and payments. Please tell me what you need, and I'll help you.",
        });
      }

      return res.status(200).json({
        reply,
      });
    } catch (error) {
      console.error(
        "AI ROUTE ERROR:",
        error
      );

      return res.status(200).json({
        reply:
          "I'm sorry, I couldn't complete that request right now. I can still help you with GreenBasket products, prices, availability, grocery lists, meal suggestions, budgets, cart and checkout.",
      });
    }
  });

  return router;
}

module.exports = aiRoutes;