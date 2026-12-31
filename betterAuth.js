const { betterAuth } = require("better-auth");
const { mongodbAdapter } = require("better-auth/adapters/mongodb");
const { MongoClient } = require("mongodb");

const mongoClient = new MongoClient(process.env.MONGODB_URI);

const auth = betterAuth({
  database: mongodbAdapter(mongoClient.db("greenbasket")),

  secret: process.env.BETTER_AUTH_SECRET,

  baseURL: {
    allowedHosts: [
      "localhost:5000",
      "localhost:5173",
      "greenbasket-client-two.vercel.app",
      "greenbasket-server-kqa6.onrender.com",
      "*.vercel.app",
    ],
    protocol: "auto",
    fallback: "https://greenbasket-client-two.vercel.app",
  },

  basePath: "/api/better-auth",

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
    "https://greenbasket-server-kqa6.onrender.com",
  ],

  account: {
    storeStateStrategy: "database",
  },

  advanced: {
    defaultCookieAttributes: {
      sameSite: "none",
      secure: true,
    },
  },
});

module.exports = { auth };