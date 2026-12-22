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
          `• ${product.name} — ৳${product.price}${
            product.unit !== "N/A"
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
      "family groceries",
      "groceries for family",
      "shopping for family",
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

  // =========================================================
  // MEAL / FOOD / RECOMMENDATION INTENT
  // =========================================================

  const isMealQuestion = (message) => {
    const text = normalizeText(message);

    return (
      /healthy.*(breakfast|lunch|dinner|meal|food)/i.test(
        text
      ) ||
      /(breakfast|lunch|dinner|meal).*(healthy|family|people|person)/i.test(
        text
      ) ||
      /suggest.*(breakfast|lunch|dinner|meal|food)/i.test(
        text
      ) ||
      /recommend.*(breakfast|lunch|dinner|meal|food)/i.test(
        text
      ) ||
      /what.*(cook|meal|dinner|lunch|breakfast)/i.test(
        text
      ) ||
      /what.*should.*(cook|eat)/i.test(text) ||
      /meal.*plan/i.test(text) ||
      /meal.*suggest/i.test(text) ||
      /family.*(dinner|meal|food)/i.test(text) ||
      /(dinner|lunch|breakfast).*for.*\d+/i.test(
        text
      ) ||
      /healthy food/i.test(text) ||
      /healthy meal/i.test(text) ||
      /healthy grocery/i.test(text) ||
      /healthy groceries/i.test(text) ||
      /recipe/i.test(text) ||
      /recipes/i.test(text) ||
      /ingredients.*for/i.test(text) ||
      /what.*ingredients/i.test(text) ||
      /কি রান্না/i.test(message) ||
      /কি খাব/i.test(message) ||
      /কী রান্না/i.test(message) ||
      /কী খাব/i.test(message) ||
      /স্বাস্থ্যকর/i.test(message) ||
      /রেসিপি/i.test(message) ||
      /উপকরণ/i.test(message)
    );
  };

  const isRecommendationQuestion = (message) => {
    const text = normalizeText(message);

    return (
      /recommend/i.test(text) ||
      /suggest/i.test(text) ||
      /what.*should.*i.*buy/i.test(text) ||
      /what.*should.*i.*get/i.test(text) ||
      /what.*do.*you.*recommend/i.test(text) ||
      /best.*for/i.test(text) ||
      /good.*for/i.test(text) ||
      /healthy/i.test(text) ||
      /recommend.*food/i.test(text) ||
      /suggest.*food/i.test(text) ||
      /recommend.*grocery/i.test(text) ||
      /suggest.*grocery/i.test(text) ||
      /পরামর্শ/i.test(message) ||
      /কি কিনব/i.test(message) ||
      /কী কিনব/i.test(message)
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

    const patterns = [
      /(?:৳|rs\.?|₹)\s*(\d+(?:\.\d+)?)/i,

      /(\d+(?:\.\d+)?)\s*(?:taka|tk|bdt|টাকা)/i,

      /(?:budget)\s*(?:is|of|:)?\s*(?:৳|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i,

      /(?:within|under)\s*(?:৳|rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i,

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
- Healthy food suggestions
- Family meal planning
- Cooking ingredient suggestions
- Quantity planning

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
- Healthy grocery lists

For GreenBasket-specific recommendations, use verified
products only.

Estimated quantities are allowed but must be described
as estimates.

BUDGET:

Use actual GreenBasket prices.

Never exceed the requested budget.

When a budget is combined with a meal or grocery
planning request, optimize the recommendation around
the customer's actual goal instead of generating a
generic cheapest-products list.

MEAL PLANNING:

The assistant can help with:

- Breakfast
- Lunch
- Dinner
- Healthy meals
- Affordable meals
- Family meals
- Weekly meal plans
- Monthly meal plans
- Cooking ingredient suggestions
- Recipe ingredient planning

The assistant should consider:

- Number of people
- Meal type
- Budget
- Health preference
- Food preference
- Requested ingredients
- Available GreenBasket products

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
      // INTENT FLAGS
      // =======================================================

      const mealQuestion =
        isMealQuestion(userMessage);

      const groceryListQuestion =
        isGroceryListQuestion(userMessage);

      const recommendationQuestion =
        isRecommendationQuestion(userMessage);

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
      // 2. EXPLICIT NEW BUDGET
      // =======================================================

      const budget =
        extractBudget(userMessage);

      const hasExplicitBudgetTerm =
        /budget|within|under|taka|tk|bdt|৳|টাকা|বাজেট/i.test(
          lowerMessage
        );

      /*
       * IMPORTANT:
       *
       * A plain budget question should still use the
       * deterministic budget planner.
       *
       * But if the customer combines the budget with:
       * - meal planning
       * - healthy food
       * - grocery list
       * - recommendation
       *
       * then Gemini must understand the complete goal.
       *
       * Example:
       *
       * "I have 1000 taka. What groceries can I buy?"
       * -> deterministic budget planner
       *
       * "Suggest a healthy dinner for 4 people under
       * 1000 taka."
       * -> Gemini meal planning
       *
       * "Give me a healthy grocery list under 1000 taka."
       * -> Gemini grocery planning
       */

      const isBudgetQuestion =
        budget !== null &&
        budget > 0 &&
        hasExplicitBudgetTerm &&
        !mealQuestion &&
        !groceryListQuestion &&
        !recommendationQuestion;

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
      // 3. CATEGORY QUESTIONS
      // =======================================================

      /*
       * Do not intercept category questions when the user is
       * asking for a recommendation/meal.
       *
       * Example:
       * "Which vegetables do you recommend for a healthy dinner?"
       *
       * This should go to Gemini instead of simply listing
       * vegetables.
       */

      if (
        isCategoryQuestion(userMessage) &&
        !mealQuestion &&
        !recommendationQuestion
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

      // =======================================================
      // QUANTITY QUESTION
      // =======================================================

      const isQuantityQuestion = (message) => {
        const text = normalizeText(message);

        return (
          /how much.*(should i|do i need|need to|buy|need)/i.test(
            text
          ) ||
          /how many.*(should i|do i need|need to|buy|need)/i.test(
            text
          ) ||
          /(family|people|person|members|জন|পরিবার).*(week|month|দিন|সপ্তাহ|মাস)/i.test(
            text
          ) ||
          /(week|weekly|month|monthly|সপ্তাহ|মাস).*(family|people|person|members|জন|পরিবার)/i.test(
            text
          ) ||
          /(family|people|person|members|জন|পরিবার).*(kg|gram|grams|liter|litre|piece|pieces|pack)/i.test(
            text
          ) ||
          /(kg|gram|grams|liter|litre|piece|pieces|pack).*(family|people|person|members|জন|পরিবার)/i.test(
            text
          )
        );
      };

      // =======================================================
      // 4. PRODUCT / ALTERNATIVE QUESTIONS
      // =======================================================

      /*
       * Meal/recommendation questions should reach Gemini
       * even if they contain words like "price", "available",
       * "how much" or product names.
       */

      if (
        isProductQuestion(userMessage) &&
        !isQuantityQuestion(userMessage) &&
        !mealQuestion &&
        !recommendationQuestion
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
                    `• ${product.name} — ৳${product.price}${
                      product.unit !== "N/A"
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

Your most important job is to understand the customer's
actual intent before answering.

Do NOT treat every message as a simple product lookup.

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
STEP 1 — UNDERSTAND CUSTOMER INTENT
==================================================

First understand what the customer is actually asking.

Possible intents include:

- Specific product lookup
- Product availability
- Product price
- Product stock
- Category discovery
- Product alternative
- Grocery list
- Weekly grocery planning
- Monthly grocery planning
- Family grocery planning
- Meal planning
- Breakfast planning
- Lunch planning
- Dinner planning
- Healthy food recommendation
- Budget shopping
- Budget meal planning
- Quantity recommendation
- Recipe/ingredient planning
- Cart help
- Checkout help
- Payment information
- Order guidance
- General grocery advice

A single question may contain multiple intents.

Example:

"Suggest a healthy dinner for 4 people under 1000 taka."

This contains:

- meal planning
- healthy preference
- dinner
- 4 people
- budget of ৳1000

You MUST consider all of these together.

==================================================
STEP 2 — MEAL PLANNING
==================================================

When the customer asks for a meal, dinner, lunch,
breakfast, recipe or food recommendation:

DO NOT give a generic grocery list.

Instead:

1. Understand the meal.
2. Understand number of people if provided.
3. Understand budget if provided.
4. Understand health/diet preference if provided.
5. Choose a practical meal or meals.
6. Identify required ingredients.
7. Match ingredients to verified GreenBasket products
   whenever possible.
8. Calculate the estimated cost using actual verified
   GreenBasket prices.
9. Never exceed the requested budget.
10. Clearly identify estimated quantities.

Example request:

"Suggest a healthy dinner for 4 people under 1000 taka."

A useful response should contain:

🍽️ Suggested Dinner

A practical healthy meal suitable for 4 people.

🛒 Ingredients

• Verified GreenBasket product
• Estimated quantity
• Verified price/unit

💰 Estimated total

Show the calculation.

💵 Remaining budget

Show the remaining amount.

If an ingredient needed for the meal is not available
in the verified catalogue, say that clearly.

DO NOT invent a GreenBasket product or price.

==================================================
STEP 3 — HEALTHY FOOD QUESTIONS
==================================================

If the customer asks:

- "What healthy food do you recommend?"
- "Suggest healthy groceries."
- "What should I eat for dinner?"
- "I want healthy food."

Do NOT return a generic budget plan.

Give useful food recommendations.

If GreenBasket products are recommended, only use products
from the verified catalogue.

If the customer does not specify a budget, DO NOT invent
one.

==================================================
STEP 4 — FAMILY / PEOPLE COUNT
==================================================

Pay attention to phrases such as:

- for 2 people
- for 4 people
- for 5 persons
- family of 4
- family of 6
- 3 members
- 2 জন
- ৪ জন
- ৫ জনের পরিবার

Use this information when estimating quantities.

If the number of people is not provided, do not invent
one.

==================================================
STEP 5 — BUDGET + MEAL
==================================================

If the customer gives both a meal request and a budget:

Example:

"Healthy dinner for 4 under 1000 taka."

The budget is a HARD LIMIT.

Rules:

- Total must not exceed ৳1000.
- Use verified product prices.
- Calculate quantities carefully.
- Prefer practical combinations.
- Do not simply choose the cheapest unrelated products.
- The recommended products should actually make sense
  for the requested meal.
- Show the estimated total.
- Show remaining budget.

If the exact meal cannot be created within the budget,
say so and suggest a cheaper alternative meal using
verified products.

==================================================
STEP 6 — BUDGET + GROCERY LIST
==================================================

If the customer asks:

"I have 1000 taka. Suggest a healthy grocery list."

Treat this as:

- budget planning
- grocery planning
- health preference

Do NOT simply return the generic cheapest-products list.

Choose products that make sense for the customer's goal.

==================================================
STEP 7 — GROCERY LIST
==================================================

For grocery list requests, consider:

- requested time period
- family size
- meal purpose
- budget
- health preference
- product categories

Possible lists:

- Daily grocery list
- Weekly grocery list
- Monthly grocery list
- Family grocery list
- Healthy grocery list
- Budget grocery list
- Meal-based grocery list

When recommending GreenBasket products, use verified
catalogue data.

==================================================
STEP 8 — QUANTITY QUESTIONS
==================================================

For questions like:

"How much rice do I need for a family of 4?"

Give a reasonable general estimate.

For example:

For 4 people for one week, approximately 4–6 kg of
rice may be reasonable depending on how often rice
is eaten.

If a GreenBasket product is mentioned, use its verified
unit and price.

Do not claim an unavailable package size.

==================================================
STEP 9 — PRODUCT QUESTIONS
==================================================

If the customer asks about a specific product:

- Check the verified catalogue.
- Give actual name.
- Give actual price.
- Give actual stock.
- Give actual unit.
- Give actual store if available.

Never invent information.

==================================================
STEP 10 — ALTERNATIVES
==================================================

If a requested product is unavailable:

1. Say it is unavailable.
2. Identify its category.
3. Suggest similar available products.
4. Use only verified products.
5. Do not invent alternatives.

==================================================
STEP 11 — CATEGORY QUESTIONS
==================================================

For:

"What fruits do you have?"

"Which vegetables are available?"

"Do you have meat?"

Use actual available products from the catalogue.

==================================================
STEP 12 — BUDGET WITHOUT MEAL INTENT
==================================================

For a simple request such as:

"I have 1000 taka. What groceries can I buy?"

Create a practical grocery plan.

Rules:

- Never exceed the budget.
- Use actual prices.
- Calculate total.
- Show remaining budget.

==================================================
STEP 13 — CART
==================================================

You may explain:

- Add to cart
- Remove from cart
- Change quantity
- Checkout
- Coupon
- Discount
- Subtotal
- Total

But you DO NOT have live cart access unless the cart
data is explicitly provided.

Never invent:

- Cart items
- Cart quantities
- Cart total

==================================================
STEP 14 — PAYMENT
==================================================

GreenBasket supports:

- Cash on Delivery
- Stripe online payment

Never invent:

- Transaction ID
- Payment status
- Payment record

==================================================
STEP 15 — ORDERS
==================================================

The AI does not directly access personal order records.

Never invent:

- Order ID
- Order status
- Delivery status
- Transaction ID
- Delivery address
- Personal order history

For actual order details:

GreenBasket -> My Orders -> Order Details

==================================================
STEP 16 — GENERAL GROCERY QUESTIONS
==================================================

For general questions, answer directly.

Examples:

"What should I look for when buying fresh vegetables?"

"How should I store potatoes?"

"What is a healthy breakfast?"

Do not unnecessarily mention products if the customer
is asking a general knowledge question.

==================================================
STEP 17 — LANGUAGE UNDERSTANDING
==================================================

Understand:

- English
- Bangla
- Banglish
- Mixed Bangla-English
- Common spelling mistakes
- Informal wording

Examples:

"healthy dinner chai"

"4 jon er jonno dinner"

"1000 takar moddhe"

"ki ki kinte pari"

"bazarer list dao"

Understand the intended meaning.

Reply naturally in the customer's language.

==================================================
STEP 18 — VERIFIED CATALOGUE IS THE SOURCE OF TRUTH
==================================================

The verified product data above is the only source of
truth for GreenBasket-specific:

- Product names
- Prices
- Stock
- Units
- Categories
- Stores
- Discounts

Never invent catalogue information.

If a requested product is not present, say so.

==================================================
STEP 19 — PRICE CALCULATION
==================================================

When calculating a recommendation:

Example:

Product A = ৳100
Product B = ৳150
Product C = ৳200

Total = ৳450

Always calculate correctly.

If the customer provides a budget:

Total <= Budget

Never exceed the budget.

==================================================
STEP 20 — ESTIMATED QUANTITIES
==================================================

For meal planning, quantities may be estimated.

Examples:

- approximately 500 g
- approximately 1 kg
- approximately 250 ml
- approximately 4 pieces

Clearly say that the quantity is an estimate.

Do NOT claim that GreenBasket sells an exact package
size unless that package/unit is verified.

==================================================
STEP 21 — DO NOT OVER-ANSWER
==================================================

Answer the customer's actual question.

Use:

- headings
- bullets
- short explanations
- calculations

when helpful.

Do not give unnecessary long explanations.

==================================================
STEP 22 — FINAL SAFETY CHECK
==================================================

Before sending the answer, verify:

1. Did I understand the actual intent?
2. Did I consider all constraints?
3. Did I consider the number of people?
4. Did I consider the meal type?
5. Did I consider health/diet preference?
6. Did I consider the budget?
7. Did I stay within the budget?
8. Are GreenBasket products actually verified?
9. Are prices actually verified?
10. Did I avoid inventing stock?
11. Did I avoid inventing order/cart/payment data?
12. Did I answer the customer's actual question?

Now provide the best helpful answer.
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
            "I'm here to help with GreenBasket products, categories, prices, availability, alternatives, grocery lists, meal planning, quantities, budgets, healthy food recommendations, cart, checkout and payments. Please tell me what you need, and I'll help you.",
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