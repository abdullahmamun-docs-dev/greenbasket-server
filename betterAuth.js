const { betterAuth } = require("better-auth");
const { mongodbAdapter } = require("better-auth/adapters/mongodb");
const { MongoClient } = require("mongodb");

const mongoClient = new MongoClient(process.env.MONGODB_URI);

const auth = betterAuth({
  database: mongodbAdapter(mongoClient.db("greenbasket")),

  secret: process.env.BETTER_AUTH_SECRET,

  baseURL:
    process.env.BETTER_AUTH_URL ||
    "http://localhost:5000",

  basePath: "/api/better-auth",

  account: {
  storeStateStrategy: "cookie",
},

  emailAndPassword: {
    enabled: true,
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
  },

  trustedOrigins: [
    "http://localhost:5173",
    "https://greenbasket-client-two.vercel.app",
  ],
  advanced: {
  defaultCookieAttributes: {
    sameSite: "none",
    secure: true,
    partitioned: true,
  },
},
});

module.exports = { auth };