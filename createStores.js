const { MongoClient } = require("mongodb");
require("dotenv").config();

const client = new MongoClient(process.env.MONGODB_URI);

async function createStores() {
  try {
    await client.connect();

    const db = client.db("greenbasket");
    const storesCollection = db.collection("stores");

    const stores = [
      {
        name: "GreenBasket Dairy Store",
        managerId: null,
        status: "active",
        createdAt: new Date(),
      },
      {
        name: "GreenBasket Grocery Store",
        managerId: null,
        status: "active",
        createdAt: new Date(),
      },
      {
        name: "GreenBasket Bakery",
        managerId: null,
        status: "active",
        createdAt: new Date(),
      },
      {
        name: "GreenBasket Meat Store",
        managerId: null,
        status: "active",
        createdAt: new Date(),
      },
    ];

    const existingStores = await storesCollection
      .find({
        name: {
          $in: stores.map((store) => store.name),
        },
      })
      .toArray();

    const existingNames = existingStores.map(
      (store) => store.name
    );

    const newStores = stores.filter(
      (store) => !existingNames.includes(store.name)
    );

    if (newStores.length === 0) {
      console.log("All stores already exist.");
      return;
    }

    const result = await storesCollection.insertMany(newStores);

    console.log(
      `${result.insertedCount} stores created successfully.`
    );
  } catch (error) {
    console.error("Failed to create stores:", error);
  } finally {
    await client.close();
  }
}

createStores();