const { MongoClient, ObjectId } = require("mongodb");
require("dotenv").config();

const MONGODB_URI = process.env.MONGODB_URI;

const client = new MongoClient(MONGODB_URI);

const STORE_ID = new ObjectId("6b24187e259bb78a59c1eb2c");

async function migrateProducts() {
  try {
    await client.connect();

    const db = client.db("greenbasket");
    const productsCollection = db.collection("products");

    const result = await productsCollection.updateMany(
      {
        storeName: "GreenBasket Fresh Store",
      },
      {
        $set: {
          storeId: STORE_ID,
        },
      }
    );

    console.log("Migration completed.");
    console.log("Matched products:", result.matchedCount);
    console.log("Modified products:", result.modifiedCount);
  } catch (error) {
    console.error("Migration failed:", error);
  } finally {
    await client.close();
  }
}

migrateProducts();