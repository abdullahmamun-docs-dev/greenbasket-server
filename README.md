# GreenBasket Server

Backend API for **GreenBasket – Smart Grocery Marketplace & Delivery System**.

GreenBasket is a full-stack grocery marketplace and delivery platform that connects customers with grocery stores and provides role-based management for Customers, Store Managers, and Administrators.

The backend is responsible for authentication, authorization, product management, store management, categories, orders, payments, dashboard analytics, and the AI-powered Grocery Shopping Assistant.

---

## 🔗 Project Links

- **Live Application:** https://greenbasket-client-kp90.onrender.com
- **Client Repository:** https://github.com/abdullahmamun-docs-dev/greenbasket-client
- **Server Repository:** https://github.com/abdullahmamun-docs-dev/greenbasket-server

---

## 🎯 Project Purpose

The purpose of GreenBasket is to provide a modern online grocery shopping experience where customers can:

- Browse grocery products
- Search and filter products
- View product details
- Add products to cart
- Place grocery orders
- Pay using Cash on Delivery or Stripe
- Track order status
- Manage their profile
- Use an AI-powered grocery assistant

The backend provides the secure REST API and business logic required to support these features.

---

## ✨ Core Features

### 🔐 Authentication & Authorization

- User registration and login
- JWT-based authentication
- Protected API routes
- Role-based authorization
- Customer role
- Store Manager role
- Administrator role
- Account status validation
- Deactivated accounts are blocked from protected resources
- Password hashing using bcrypt

### 🛒 Product Management

- Create grocery products
- Read product information
- Update products
- Delete products
- Product category support
- Store association
- Product pricing
- Discounted pricing
- Stock quantity management
- Product availability
- Product search
- Product filtering
- Pagination support

### 🏪 Store Management

- Store information management
- Store Manager assignment
- Store-specific product management
- Store-specific order management
- Store-level authorization
- Store Manager access restricted to the assigned store

### 🗂️ Category Management

- Create categories
- Update categories
- Delete categories
- Category-based product filtering
- Product count information

### 📦 Order Management

- Customer order creation
- Order validation
- Order history
- Store Manager order management
- Manager order details
- Order status management
- Payment status management
- Customer order cancellation
- Store-specific order access

Supported order status workflow:

- Pending
- Confirmed
- Processing
- Ready for Delivery
- Out for Delivery
- Delivered
- Cancelled

### 💳 Payment Integration

GreenBasket currently supports:

- Cash on Delivery
- Stripe Checkout

Stripe payment processing is handled securely through the backend.

Payment amounts are calculated from trusted order data stored in MongoDB instead of relying on client-provided prices.

Stripe secret credentials are stored in environment variables and are never exposed to the frontend.

### 🎟️ Coupon & Discount

The backend supports coupon-based discounts including:

- Percentage discounts
- Fixed discounts
- Minimum order amount
- Maximum discount limits
- Coupon expiration
- Usage limits
- Coupon activation/deactivation
- Authenticated coupon validation
- Secure coupon calculation during order creation

### 📊 Admin Operations

The backend supports administrator functionality including:

- Dashboard statistics
- Customer management
- Store Manager management
- Store management
- Category management
- Transaction monitoring
- Store Manager assignment
- Manager account activation/deactivation
- Product analytics
- Order analytics

### 📈 Dashboard Analytics

The backend provides dynamic data for administrative and Store Manager dashboards.

Analytics include:

- Total customers
- Total Store Managers
- Total stores
- Total products
- Total orders
- Pending orders
- Delivered orders
- Revenue
- Store Manager product statistics
- Stock information
- Order statistics
- Sales information

MongoDB aggregation is used for dashboard-related analytics.

---

## 🤖 AI Grocery Shopping Assistant

GreenBasket includes an AI-powered Grocery Shopping Assistant using the **Google Gemini API**.

The assistant can:

- Answer grocery-related questions
- Suggest grocery products
- Recommend alternative products
- Suggest weekly shopping items
- Provide meal-based grocery suggestions
- Explain product units and quantities
- Recommend products from the available catalogue

The Gemini API key is stored only on the backend through environment variables.

The frontend communicates with the backend AI endpoint, keeping the Gemini API key hidden from the browser.

---

## 🔒 Security

Security is an important part of the backend architecture.

Implemented security measures include:

- JWT authentication
- Protected API routes
- Role-based authorization
- Password hashing with bcrypt
- User existence validation
- Account status validation
- Store-level authorization
- Environment variables for sensitive credentials
- Backend-only Gemini API key
- Backend-only Stripe secret key
- MongoDB credentials stored in environment variables
- Request validation for important operations
- Secure order price calculation
- Secure coupon validation

### Store Manager Isolation

Store Managers can only manage products and orders belonging to their assigned store.

A Store Manager cannot use their authenticated access to manage another store's products or orders.

This prevents unauthorized cross-store data access.

---

## 🧰 Technology Stack

### Runtime & Framework

- Node.js
- Express.js

### Database

- MongoDB

### Authentication

- JSON Web Token (JWT)
- bcryptjs

### Payment

- Stripe
- Cash on Delivery

### Artificial Intelligence

- Google Gemini API
- `@google/genai`

### API & Configuration

- REST API
- CORS
- dotenv

---

## 📦 Backend Packages

Main backend packages include:

```text
express
cors
dotenv
mongodb
jsonwebtoken
bcryptjs
stripe
@google/genai
```

---

## 🌱 Environment Variables

Create a `.env` file inside the `server` directory.

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
STRIPE_SECRET_KEY=your_stripe_secret_key
CLIENT_URL=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key
```

### Environment Variable Description

| Variable | Purpose |
|---|---|
| `PORT` | Backend server port |
| `MONGODB_URI` | MongoDB database connection |
| `JWT_SECRET` | Secret used for JWT authentication |
| `STRIPE_SECRET_KEY` | Server-side Stripe secret key |
| `CLIENT_URL` | Frontend URL used by the backend |
| `GEMINI_API_KEY` | Backend Gemini API authentication |

> **Never commit real secret values to GitHub.**

---

## 🚀 Getting Started

### Prerequisites

Make sure the following are installed:

- Node.js
- npm
- MongoDB
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/abdullahmamun-docs-dev/greenbasket-server.git
```

### 2. Open the Server Directory

```bash
cd greenbasket-server
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file and add the required environment variables.

### 5. Start the Server

```bash
node server.js
```

The backend will run on:

```text
http://localhost:5000
```

---

## 🔗 Frontend Connection

The frontend communicates with the backend through the REST API.

For local development:

```env
VITE_API_URL=http://localhost:5000/api
```

For production, the frontend API URL should be configured through the frontend environment variables.

Sensitive backend credentials must never be stored in frontend environment variables.

---

## 🏗️ Backend Architecture

The backend follows a modular REST API architecture.

```text
GreenBasket Server
│
├── Middleware
│   └── Authentication & Authorization
│
├── Routes
│   ├── Authentication
│   ├── Products
│   ├── Stores
│   ├── Categories
│   ├── Orders
│   ├── Payments
│   ├── Coupons
│   ├── Administration
│   └── AI Assistant
│
├── MongoDB
│   ├── Users
│   ├── Products
│   ├── Stores
│   ├── Categories
│   ├── Orders
│   └── Coupons
│
└── External Services
    ├── Stripe
    └── Google Gemini API
```

### Request Flow

```text
React Client
     │
     ▼
Express REST API
     │
     ├── JWT Authentication
     │
     ├── Role Authorization
     │
     ├── Request Validation
     │
     ├── Business Logic
     │
     ▼
   MongoDB
     │
     ├── Stripe
     │
     └── Google Gemini API
```

---

## 🧪 Validation & Error Handling

The backend validates important requests before performing database operations.

Validation covers areas such as:

- Authentication data
- Product information
- Order information
- Payment method
- Coupon information
- User roles
- Store ownership
- Account status
- Product availability
- Order totals

Invalid or unauthorized requests are rejected by the backend with appropriate HTTP responses and error messages.

---

## 📋 Project Requirements Coverage

| Requirement | Backend Support |
|---|---|
| Authentication | JWT authentication |
| Authorization | Customer / Manager / Admin |
| Account status | Implemented |
| Product management | Implemented |
| Store management | Implemented |
| Category management | Implemented |
| Order management | Implemented |
| Payment | COD + Stripe |
| Coupon / Discount | Implemented |
| Dashboard analytics | Implemented |
| MongoDB aggregation | Implemented |
| Product search/filtering | Implemented |
| Shop pagination | Supported |
| AI Grocery Assistant | Gemini API integration |
| Environment security | Implemented |
| Store Manager isolation | Implemented |

---

## 📁 Project Structure

```text
server/
├── middleware/
├── routes/
├── scripts/
├── .env
├── .gitignore
├── package.json
├── package-lock.json
├── server.js
├── createStores.js
├── migrateProductStoreIds.js
└── seedProducts.js
```

---

## 🛠️ Development

Start the backend locally:

```bash
node server.js
```

Install a new dependency when required:

```bash
npm install package-name
```

Before pushing changes, verify that:

- The server starts successfully
- API routes work correctly
- Authentication works
- Protected routes reject unauthorized access
- Environment variables are configured
- No secret credentials are committed

---

## 📌 Project Status

GreenBasket is a full-stack grocery marketplace and delivery system developed for:

**Assignment-10_CAT_0007**

The backend has been developed with:

- REST APIs
- MongoDB
- JWT authentication
- Role-based authorization
- Store-level security
- Stripe payment integration
- Coupon and discount support
- Dashboard analytics
- MongoDB aggregation
- AI-powered grocery assistance

The application has been tested across its major customer, Store Manager, and Administrator workflows.

---

## 👨‍💻 Author

**Abdullah Al Mamun**

Fresher | Botany Honours Student | Full-Stack Web Development Learner

---

## 📄 License

This project was developed as part of an academic/assignment submission and is intended for educational and portfolio purposes.