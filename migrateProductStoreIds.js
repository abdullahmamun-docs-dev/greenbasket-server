const { MongoClient } = require("mongodb");
require("dotenv").config();

const client = new MongoClient(process.env.MONGODB_URI);

async function migrateProductStoreIds() {
  try {
    await client.connect();

    const db = client.db("greenbasket");

    const productsCollection = db.collection("products");
    const storesCollection = db.collection("stores");

    const stores = await storesCollection.find({}).toArray();

    const storeMap = new Map(
      stores.map((store) => [store.name, store._id.toString()])
    );

    const products = await productsCollection.find({}).toArray();

    let updatedCount = 0;
    let skippedCount = 0;

    for (const product of products) {
      const storeId = storeMap.get(product.storeName);

      if (!storeId) {
        console.log(
          `Store not found for product: ${product.name}`
        );
        skippedCount++;
        continue;
      }

      const result = await productsCollection.updateOne(
        {
          _id: product._id,
        },
        {
          $set: {
            storeId,
            updatedAt: new Date(),
          },
        }
      );

      if (result.modifiedCount > 0) {
        updatedCount++;
      }
    }

    console.log("Product store migration completed.");
    console.log(`Updated products: ${updatedCount}`);
    console.log(`Skipped products: ${skippedCount}`);
  } catch (error) {
    console.error(
      "Product store migration failed:",
      error
    );
  } finally {
    await client.close();
  }
}

migrateProductStoreIds();