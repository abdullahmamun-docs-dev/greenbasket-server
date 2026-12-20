const { MongoClient } = require("mongodb");
require("dotenv").config();

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
    console.error("MONGODB_URI is missing in .env");
    process.exit(1);
}

const client = new MongoClient(MONGODB_URI);

const products = [
    // ==========================================
    // VEGETABLES
    // ==========================================

    {
        name: "Fresh Potatoes",
        category: "Vegetables",
        storeName: "GreenBasket Fresh Store",
        description:
            "Fresh and quality potatoes, perfect for everyday cooking.",
        price: 70,
        discountedPrice: 60,
        unit: "kg",
        stock: 45,
        image:
            "https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=800",
    },

    {
        name: "Fresh Tomatoes",
        category: "Vegetables",
        storeName: "GreenBasket Fresh Store",
        description:
            "Juicy and fresh tomatoes selected for daily cooking.",
        price: 120,
        discountedPrice: 100,
        unit: "kg",
        stock: 50,
        image:
            "https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=800",
    },

    {
        name: "Fresh Carrots",
        category: "Vegetables",
        storeName: "GreenBasket Fresh Store",
        description:
            "Crisp and naturally sweet carrots packed with freshness.",
        price: 110,
        discountedPrice: 95,
        unit: "kg",
        stock: 35,
        image:
            "https://images.unsplash.com/photo-1445282768818-728615cc910a?w=800",
    },

    {
        name: "Fresh Cucumbers",
        category: "Vegetables",
        storeName: "GreenBasket Fresh Store",
        description:
            "Fresh and crunchy cucumbers, ideal for salads and meals.",
        price: 90,
        discountedPrice: 75,
        unit: "kg",
        stock: 40,
        image:
            "https://images.unsplash.com/photo-1449300079323-02e209d9d3a6?w=800",
    },

    {
        name: "Fresh Spinach",
        category: "Vegetables",
        storeName: "GreenBasket Fresh Store",
        description:
            "Fresh green spinach leaves carefully selected every day.",
        price: 50,
        discountedPrice: 40,
        unit: "bundle",
        stock: 30,
        image:
            "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=800",
    },

    {
        name: "Fresh Onions",
        category: "Vegetables",
        storeName: "GreenBasket Grocery Store",
        description:
            "Quality onions suitable for everyday cooking.",
        price: 100,
        discountedPrice: 90,
        unit: "kg",
        stock: 60,
        image:
            "https://images.unsplash.com/photo-1508747703725-719777637510?w=800",
    },

    // ==========================================
    // FRUITS
    // ==========================================

    {
        name: "Fresh Apples",
        category: "Fruits",
        storeName: "GreenBasket Fresh Store",
        description:
            "Crisp, juicy and naturally sweet fresh apples.",
        price: 280,
        discountedPrice: 250,
        unit: "kg",
        stock: 30,
        image:
            "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=800",
    },

    {
        name: "Fresh Bananas",
        category: "Fruits",
        storeName: "GreenBasket Fresh Store",
        description:
            "Fresh ripe bananas perfect for breakfast and snacks.",
        price: 80,
        discountedPrice: 70,
        unit: "dozen",
        stock: 35,
        image:
            "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=800",
    },

    {
        name: "Fresh Oranges",
        category: "Fruits",
        storeName: "GreenBasket Fresh Store",
        description:
            "Juicy and refreshing oranges with a naturally sweet taste.",
        price: 220,
        discountedPrice: 195,
        unit: "kg",
        stock: 28,
        image:
            "https://images.unsplash.com/photo-1547514701-42782101795e?w=800",
    },

    {
        name: "Ripe Mangoes",
        category: "Fruits",
        storeName: "GreenBasket Fresh Store",
        description:
            "Sweet and flavorful ripe mangoes selected for quality.",
        price: 300,
        discountedPrice: 270,
        unit: "kg",
        stock: 25,
        image:
            "https://images.unsplash.com/photo-1553279768-865429fa0078?w=800",
    },

    {
        name: "Fresh Grapes",
        category: "Fruits",
        storeName: "GreenBasket Fresh Store",
        description:
            "Fresh and juicy grapes, perfect for healthy snacking.",
        price: 350,
        discountedPrice: 320,
        unit: "kg",
        stock: 22,
        image:
            "https://images.unsplash.com/photo-1537640538966-79f369143f8f?w=800",
    },

    {
        name: "Fresh Papayas",
        category: "Fruits",
        storeName: "GreenBasket Fresh Store",
        description:
            "Naturally sweet and fresh papayas for your daily diet.",
        price: 140,
        discountedPrice: 120,
        unit: "kg",
        stock: 20,
        image:
            "https://images.unsplash.com/photo-1526318472351-c75fcf070305?w=800",
    },

    // ==========================================
    // DAIRY
    // ==========================================

    {
        name: "Fresh Milk",
        category: "Dairy",
        storeName: "GreenBasket Dairy Store",
        description:
            "Fresh and creamy milk suitable for everyday use.",
        price: 100,
        discountedPrice: 90,
        unit: "liter",
        stock: 25,
        image:
            "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=800",
    },

    {
        name: "Fresh Yogurt",
        category: "Dairy",
        storeName: "GreenBasket Dairy Store",
        description:
            "Creamy and refreshing yogurt made from quality milk.",
        price: 120,
        discountedPrice: 105,
        unit: "500g",
        stock: 30,
        image:
            "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=800",
    },

    {
        name: "Salted Butter",
        category: "Dairy",
        storeName: "GreenBasket Dairy Store",
        description:
            "Rich and creamy salted butter for cooking and breakfast.",
        price: 220,
        discountedPrice: 195,
        unit: "pack",
        stock: 18,
        image:
            "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=800",
    },

    {
        name: "Cheddar Cheese",
        category: "Dairy",
        storeName: "GreenBasket Dairy Store",
        description:
            "Rich and flavorful cheddar cheese for sandwiches and meals.",
        price: 450,
        discountedPrice: 420,
        unit: "pack",
        stock: 15,
        image:
            "https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?w=800",
    },

    {
        name: "Fresh Cream",
        category: "Dairy",
        storeName: "GreenBasket Dairy Store",
        description:
            "Smooth fresh cream for desserts, cooking and baking.",
        price: 180,
        discountedPrice: 160,
        unit: "pack",
        stock: 20,
        image:
            "https://images.unsplash.com/photo-1628088062854-d1870b4553da?w=800",
    },

    {
        name: "Paneer Cheese",
        category: "Dairy",
        storeName: "GreenBasket Dairy Store",
        description:
            "Soft and fresh paneer cheese for delicious homemade dishes.",
        price: 320,
        discountedPrice: 290,
        unit: "500g",
        stock: 16,
        image:
            "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=800",
    },

    // ==========================================
    // MEAT
    // ==========================================

    {
        name: "Fresh Chicken Breast",
        category: "Meat",
        storeName: "GreenBasket Meat Store",
        description:
            "Fresh boneless chicken breast, cleaned and ready to cook.",
        price: 420,
        discountedPrice: 390,
        unit: "kg",
        stock: 18,
        image:
            "https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=800",
    },

    {
        name: "Beef Curry Cut",
        category: "Meat",
        storeName: "GreenBasket Meat Store",
        description:
            "Fresh beef curry pieces prepared for everyday cooking.",
        price: 780,
        discountedPrice: 740,
        unit: "kg",
        stock: 20,
        image:
            "https://images.unsplash.com/photo-1551028150-64b9f398f678?w=800",
    },

    {
        name: "Fresh Chicken Legs",
        category: "Meat",
        storeName: "GreenBasket Meat Store",
        description:
            "Fresh chicken legs, cleaned and carefully packed.",
        price: 360,
        discountedPrice: 330,
        unit: "kg",
        stock: 22,
        image:
            "https://images.unsplash.com/photo-1532550907401-a500c9a57435?w=800",
    },

    {
        name: "Beef Mince",
        category: "Meat",
        storeName: "GreenBasket Meat Store",
        description:
            "Fresh minced beef perfect for burgers, meatballs and curries.",
        price: 820,
        discountedPrice: 780,
        unit: "kg",
        stock: 14,
        image:
            "https://images.unsplash.com/photo-1588347818036-558601350947?w=800",
    },

    {
        name: "Fresh Fish Fillet",
        category: "Meat",
        storeName: "GreenBasket Meat Store",
        description:
            "Fresh fish fillets carefully cleaned and packed.",
        price: 650,
        discountedPrice: 600,
        unit: "kg",
        stock: 12,
        image:
            "https://images.unsplash.com/photo-1510130387422-82bed34b37e9?w=800",
    },

    {
        name: "Fresh Chicken Wings",
        category: "Meat",
        storeName: "GreenBasket Meat Store",
        description:
            "Fresh chicken wings, ideal for frying and grilling.",
        price: 390,
        discountedPrice: 360,
        unit: "kg",
        stock: 17,
        image:
            "https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=800",
    },

    // ==========================================
    // BAKERY
    // ==========================================

    {
        name: "Whole Wheat Bread",
        category: "Bakery",
        storeName: "GreenBasket Bakery",
        description:
            "Soft and healthy whole wheat bread for everyday breakfast.",
        price: 120,
        discountedPrice: 105,
        unit: "loaf",
        stock: 20,
        image:
            "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
    },

    {
        name: "Fresh Croissants",
        category: "Bakery",
        storeName: "GreenBasket Bakery",
        description:
            "Buttery and flaky croissants freshly prepared for breakfast.",
        price: 180,
        discountedPrice: 160,
        unit: "pack",
        stock: 15,
        image:
            "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800",
    },

    {
        name: "Chocolate Cake",
        category: "Bakery",
        storeName: "GreenBasket Bakery",
        description:
            "Rich and delicious chocolate cake for special occasions.",
        price: 850,
        discountedPrice: 780,
        unit: "cake",
        stock: 8,
        image:
            "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800",
    },

    {
        name: "Burger Buns",
        category: "Bakery",
        storeName: "GreenBasket Bakery",
        description:
            "Soft burger buns perfect for homemade burgers.",
        price: 150,
        discountedPrice: 135,
        unit: "pack",
        stock: 18,
        image:
            "https://images.unsplash.com/photo-1572802419224-296b0aeee0d9?w=800",
    },

    {
        name: "Fresh Muffins",
        category: "Bakery",
        storeName: "GreenBasket Bakery",
        description:
            "Soft and freshly baked muffins for breakfast or snacks.",
        price: 220,
        discountedPrice: 195,
        unit: "pack",
        stock: 16,
        image:
            "https://images.unsplash.com/photo-1607958996333-41aef7caefaa?w=800",
    },

    // ==========================================
    // PANTRY
    // ==========================================

    {
        name: "Premium Basmati Rice",
        category: "Pantry",
        storeName: "GreenBasket Grocery Store",
        description:
            "Premium quality basmati rice with a naturally fragrant aroma.",
        price: 320,
        discountedPrice: 295,
        unit: "kg",
        stock: 40,
        image:
            "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800",
    },

    {
        name: "Premium Atta",
        category: "Pantry",
        storeName: "GreenBasket Grocery Store",
        description:
            "High-quality wheat flour for roti, paratha and baking.",
        price: 90,
        discountedPrice: 80,
        unit: "kg",
        stock: 45,
        image:
            "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
    },


    {
        name: "Red Lentils",
        category: "Pantry",
        storeName: "GreenBasket Grocery Store",
        description:
            "High-quality red lentils, perfect for everyday cooking and healthy meals.",
        price: 160,
        discountedPrice: 145,
        unit: "kg",
        stock: 35,
        image:
            "https://images.unsplash.com/photo-1585996749305-1f8f6d4f1f5b?w=800",
    },

    {
        name: "Cooking Oil",
        category: "Pantry",
        storeName: "GreenBasket Grocery Store",
        description:
            "Quality cooking oil suitable for everyday family meals.",
        price: 190,
        discountedPrice: 175,
        unit: "liter",
        stock: 30,
        image:
            "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800",
    },

    {
        name: "Premium Sugar",
        category: "Pantry",
        storeName: "GreenBasket Grocery Store",
        description:
            "Fine quality sugar for tea, desserts and everyday cooking.",
        price: 130,
        discountedPrice: 120,
        unit: "kg",
        stock: 50,
        image:
            "https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=800",
    },

    {
        name: "Green Tea",
        category: "Pantry",
        storeName: "GreenBasket Grocery Store",
        description:
            "Refreshing green tea leaves for a healthy daily drink.",
        price: 280,
        discountedPrice: 250,
        unit: "pack",
        stock: 25,
        image:
            "https://images.unsplash.com/photo-1594631252845-29fc4cc8cde9?w=800",
    },
    {
        name: "Fresh Lemons",
        category: "Fruits",
        storeName: "GreenBasket Fresh Store",
        description:
            "Fresh and juicy lemons, perfect for drinks, salads and cooking.",
        price: 120,
        discountedPrice: 105,
        unit: "kg",
        stock: 30,
        image:
            "https://images.unsplash.com/photo-1590502593747-42a996133562?w=800",
    },

    {
        name: "Brown Eggs",
        category: "Dairy",
        storeName: "GreenBasket Dairy Store",
        description:
            "Fresh quality brown eggs, perfect for breakfast and everyday meals.",
        price: 180,
        discountedPrice: 165,
        unit: "dozen",
        stock: 25,
        image:
            "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=800",
    },

    {
        name: "Peanut Butter",
        category: "Pantry",
        storeName: "GreenBasket Grocery Store",
        description:
            "Creamy peanut butter for toast, snacks and healthy breakfasts.",
        price: 350,
        discountedPrice: 320,
        unit: "jar",
        stock: 18,
        image:
            "https://images.unsplash.com/photo-1590080875515-8a3a8dc5735e?w=800",
    },
      {
    name: "Fresh Garlic",
    category: "Vegetables",
    storeName: "GreenBasket Fresh Store",
    description: "Fresh garlic cloves for everyday cooking and seasoning.",
    price: 220,
    discountedPrice: 200,
    unit: "kg",
    stock: 25,
    image:
      "https://images.unsplash.com/photo-1540148426945-6cf22a6b2383?w=800",
  },

  {
    name: "Fresh Ginger",
    category: "Vegetables",
    storeName: "GreenBasket Fresh Store",
    description: "Fresh ginger roots, perfect for cooking, tea and healthy drinks.",
    price: 280,
    discountedPrice: 250,
    unit: "kg",
    stock: 20,
    image:
      "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=800",
  },

  {
    name: "Green Chillies",
    category: "Vegetables",
    storeName: "GreenBasket Fresh Store",
    description: "Fresh green chillies to add natural flavor and spice to meals.",
    price: 160,
    discountedPrice: 140,
    unit: "kg",
    stock: 30,
    image:
      "https://images.unsplash.com/photo-1588252303782-cb80119abd6d?w=800",
  },

  {
    name: "Fresh Lemons",
    category: "Fruits",
    storeName: "GreenBasket Fresh Store",
    description: "Fresh juicy lemons for drinks, salads and everyday cooking.",
    price: 120,
    discountedPrice: 105,
    unit: "kg",
    stock: 30,
    image:
      "https://images.unsplash.com/photo-1590502593747-42a996133562?w=800",
  },

  {
    name: "Pineapple",
    category: "Fruits",
    storeName: "GreenBasket Fresh Store",
    description: "Sweet and juicy fresh pineapple, perfect for snacks and desserts.",
    price: 180,
    discountedPrice: 160,
    unit: "piece",
    stock: 18,
    image:
      "https://images.unsplash.com/photo-1550258987-190a2d41a8ba?w=800",
  },

  {
    name: "Watermelon",
    category: "Fruits",
    storeName: "GreenBasket Fresh Store",
    description: "Fresh and refreshing watermelon, perfect for hot days.",
    price: 120,
    discountedPrice: 100,
    unit: "kg",
    stock: 25,
    image:
      "https://images.unsplash.com/photo-1563114773-84221bd62daa?w=800",
  },

  {
    name: "Fresh Eggs",
    category: "Dairy",
    storeName: "GreenBasket Dairy Store",
    description: "Fresh quality eggs for breakfast, baking and everyday meals.",
    price: 180,
    discountedPrice: 165,
    unit: "dozen",
    stock: 25,
    image:
      "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=800",
  },

  {
    name: "Mozzarella Cheese",
    category: "Dairy",
    storeName: "GreenBasket Dairy Store",
    description: "Soft mozzarella cheese, ideal for pizza, pasta and sandwiches.",
    price: 520,
    discountedPrice: 480,
    unit: "500g",
    stock: 15,
    image:
      "https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?w=800",
  },

  {
    name: "Fresh Orange Juice",
    category: "Dairy",
    storeName: "GreenBasket Dairy Store",
    description: "Refreshing orange juice made for a delicious and healthy drink.",
    price: 220,
    discountedPrice: 195,
    unit: "liter",
    stock: 18,
    image:
      "https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=800",
  },

  {
    name: "Garlic Bread",
    category: "Bakery",
    storeName: "GreenBasket Bakery",
    description: "Soft freshly baked garlic bread with a delicious buttery flavor.",
    price: 180,
    discountedPrice: 160,
    unit: "pack",
    stock: 15,
    image:
      "https://images.unsplash.com/photo-1619535860434-cf9b902a7f1d?w=800",
  },

  {
    name: "Chocolate Cookies",
    category: "Bakery",
    storeName: "GreenBasket Bakery",
    description: "Crunchy chocolate cookies, perfect for snacks and tea time.",
    price: 180,
    discountedPrice: 160,
    unit: "pack",
    stock: 22,
    image:
      "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=800",
  },

  {
    name: "Sandwich Bread",
    category: "Bakery",
    storeName: "GreenBasket Bakery",
    description: "Soft fresh sandwich bread for breakfast and quick meals.",
    price: 110,
    discountedPrice: 95,
    unit: "loaf",
    stock: 25,
    image:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
  },

  {
    name: "Corn Flakes",
    category: "Pantry",
    storeName: "GreenBasket Grocery Store",
    description: "Crunchy corn flakes for a quick and delicious breakfast.",
    price: 320,
    discountedPrice: 290,
    unit: "box",
    stock: 20,
    image:
      "https://images.unsplash.com/photo-1521483451569-e33803c0330c?w=800",
  },

  {
    name: "Peanut Butter",
    category: "Pantry",
    storeName: "GreenBasket Grocery Store",
    description: "Creamy peanut butter for toast, snacks and healthy breakfasts.",
    price: 350,
    discountedPrice: 320,
    unit: "jar",
    stock: 18,
    image:
      "https://images.unsplash.com/photo-1590080875515-8a3a8dc5735e?w=800",
  },

  {
    name: "Instant Noodles",
    category: "Pantry",
    storeName: "GreenBasket Grocery Store",
    description: "Quick and convenient instant noodles for an easy meal.",
    price: 120,
    discountedPrice: 105,
    unit: "pack",
    stock: 40,
    image:
      "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=800",
  },
];


async function seedProducts() {
    try {
        await client.connect();

        console.log("MongoDB connected.");

        const db = client.db("greenbasket");
        const productsCollection = db.collection("products");

        let added = 0;
        let updated = 0;

        for (const product of products) {
            const existingProduct =
                await productsCollection.findOne({
                    name: product.name,
                });

            if (existingProduct) {
                await productsCollection.updateOne(
                    { _id: existingProduct._id },
                    {
                        $set: {
                            ...product,
                            updatedAt: new Date(),
                        },
                    }
                );

                updated++;
            } else {
                await productsCollection.insertOne({
                    ...product,
                    createdAt: new Date(),
                });

                added++;
            }
        }

        const totalProducts =
            await productsCollection.countDocuments();

        console.log("--------------------------------");
        console.log("Product seeding completed.");
        console.log(`New products added: ${added}`);
        console.log(`Existing products updated: ${updated}`);
        console.log(`Total products in database: ${totalProducts}`);
        console.log("--------------------------------");
    } catch (error) {
        console.error("Product seeding failed:", error);
    } finally {
        await client.close();
    }
}

seedProducts();