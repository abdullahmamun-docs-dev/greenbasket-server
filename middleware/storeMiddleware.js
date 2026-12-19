const { ObjectId } = require("mongodb");

function getStoreForManager(client) {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          message: "Unauthorized access",
        });
      }

      if (req.user.role !== "Store Manager") {
        return res.status(403).json({
          message:
            "Only Store Managers can access this resource",
        });
      }

      const db = client.db("greenbasket");

      const usersCollection =
        db.collection("users");

      const storesCollection =
        db.collection("stores");

      const productsCollection =
        db.collection("products");

      /*
       * ---------------------------------------------------
       * 1. Resolve manager ID
       * ---------------------------------------------------
       */

      const tokenUserId = String(
        req.user.userId || ""
      ).trim();

      let managerUser = null;

      if (
        tokenUserId &&
        ObjectId.isValid(tokenUserId)
      ) {
        managerUser =
          await usersCollection.findOne({
            _id: new ObjectId(tokenUserId),
            role: "Store Manager",
          });
      }

      if (!managerUser && req.user.email) {
        managerUser =
          await usersCollection.findOne({
            email: req.user.email,
            role: "Store Manager",
          });
      }

      if (!managerUser) {
        return res.status(404).json({
          message:
            "Store Manager account was not found",
        });
      }

      const managerObjectId =
        managerUser._id;

      const managerIdString =
        managerObjectId.toString();

      /*
       * ---------------------------------------------------
       * 2. Find active store assigned to manager
       * ---------------------------------------------------
       *
       * Supports both:
       * managerId: "ObjectId string"
       * managerId: ObjectId(...)
       *
       * Also supports:
       * status: "active"
       * status: "Active"
       */

      const managerIdConditions = [
        {
          managerId: managerIdString,
        },
      ];

      if (ObjectId.isValid(managerIdString)) {
        managerIdConditions.push({
          managerId:
            new ObjectId(managerIdString),
        });
      }

      const stores =
        await storesCollection
          .find({
            $and: [
              {
                $or:
                  managerIdConditions,
              },
              {
                status: {
                  $regex: /^active$/i,
                },
              },
            ],
          })
          .toArray();

      if (stores.length === 0) {
        console.error(
          "No active store found for manager:",
          {
            managerId: managerIdString,
            managerEmail:
              managerUser.email,
          }
        );

        return res.status(404).json({
          message:
            "No active store assigned to this manager",
        });
      }

      /*
       * ---------------------------------------------------
       * 3. Select manager store
       * ---------------------------------------------------
       */

      let selectedStore = stores[0];

      if (stores.length > 1) {
        const storeIds = stores.map(
          (store) =>
            store._id.toString()
        );

        const productCounts =
          await productsCollection
            .aggregate([
              {
                $match: {
                  storeId: {
                    $in: storeIds,
                  },
                },
              },
              {
                $group: {
                  _id: "$storeId",
                  count: {
                    $sum: 1,
                  },
                },
              },
            ])
            .toArray();

        const countMap = new Map(
          productCounts.map(
            (item) => [
              String(item._id),
              item.count,
            ]
          )
        );

        selectedStore =
          stores.reduce(
            (
              bestStore,
              currentStore
            ) => {
              const bestCount =
                countMap.get(
                  bestStore._id.toString()
                ) || 0;

              const currentCount =
                countMap.get(
                  currentStore._id.toString()
                ) || 0;

              return currentCount >
                bestCount
                ? currentStore
                : bestStore;
            }
          );
      }

      /*
       * ---------------------------------------------------
       * 4. Attach store information
       * ---------------------------------------------------
       */

      req.store = selectedStore;

      req.storeId =
        selectedStore._id;

      req.managerId =
        managerObjectId;

      console.log(
        "Manager store resolved:",
        {
          manager:
            managerUser.email,
          managerId:
            managerIdString,
          store:
            selectedStore.name ||
            selectedStore.storeName,
          storeId:
            selectedStore._id.toString(),
        }
      );

      next();
    } catch (error) {
      console.error(
        "Failed to find manager store:",
        error
      );

      return res.status(500).json({
        message:
          "Failed to identify manager store",
      });
    }
  };
}

module.exports = {
  getStoreForManager,
};