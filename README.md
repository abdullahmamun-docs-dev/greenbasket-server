\# GreenBasket Server



Backend API for \*\*GreenBasket – Smart Grocery Marketplace \& Delivery System\*\*.



The GreenBasket backend provides REST APIs for authentication, products, stores, categories, orders, payments, administration, and the AI-powered Grocery Shopping Assistant.



The server is built with Node.js, Express.js, MongoDB, JWT authentication, Stripe, and Google Gemini API.



\## Project Purpose



GreenBasket is a grocery ordering and delivery platform that connects customers with grocery stores.



The backend manages:



\- User authentication and authorization

\- Grocery products and inventory

\- Store and category data

\- Customer orders

\- Payment-related operations

\- Store Manager operations

\- Administrator operations

\- Dashboard analytics

\- AI-powered grocery recommendations



The system follows the project requirements defined for \*\*Assignment-10\_CAT\_0007\*\*.



\## Core Features



\### Authentication \& Authorization



\- User registration

\- User login

\- JWT-based authentication

\- Protected API routes

\- Role-based authorization

\- Customer role

\- Store Manager role

\- Administrator role

\- Account status validation

\- Inactive accounts are blocked from protected resources



\### Product Management



\- Create grocery products

\- Read product information

\- Update products

\- Delete products

\- Product category support

\- Store association

\- Price and discounted price

\- Stock quantity

\- Product availability

\- Product search

\- Product filtering

\- Pagination support



\### Store Management



\- Store information management

\- Store Manager assignment

\- Store-specific product management

\- Store Manager access restricted to the assigned store



\### Category Management



\- Create categories

\- Update categories

\- Delete categories

\- Category-based product filtering

\- Product count information for categories



\### Order Management



\- Create customer orders

\- Store order information in MongoDB

\- Store-related order management

\- Order status management

\- Payment status management

\- Customer order history

\- Manager order details

\- Order validation



Supported order status workflow includes:



\- Pending

\- Confirmed

\- Processing

\- Ready for Delivery

\- Out for Delivery

\- Delivered

\- Cancelled



\### Payment



GreenBasket currently supports:



\- Cash on Delivery

\- Stripe payment



Stripe secret credentials are stored on the server through environment variables.



Payment-related order information is stored and managed through the backend.



> Note: The assignment permits SSLCommerz/Stripe as the payment gateway. The current implementation uses Stripe; SSLCommerz is not claimed as an implemented gateway.



\### Admin Operations



The backend supports administrator functionality for:



\- Dashboard statistics

\- Customer management

\- Store Manager management

\- Store management

\- Category management

\- Transaction monitoring

\- Store Manager assignment

\- Manager account activation/deactivation

\- Product and order analytics



\### Dashboard Analytics



The backend provides data required for dynamic dashboards.



Analytics include information such as:



\- Total customers

\- Total Store Managers

\- Total stores

\- Total products

\- Total orders

\- Pending orders

\- Delivered orders

\- Revenue

\- Store Manager product statistics

\- Stock information

\- Order statistics

\- Sales information



MongoDB aggregation is used for dashboard-related analytics.



\## AI Grocery Shopping Assistant



GreenBasket includes a backend-powered AI Grocery Shopping Assistant using the \*\*Google Gemini API\*\*.



The AI assistant can:



\- Answer grocery-related questions

\- Suggest grocery products

\- Recommend alternative products

\- Suggest weekly shopping items

\- Provide meal-based grocery suggestions

\- Explain product units and quantities

\- Recommend products from the available catalogue



The Gemini API key is stored only on the backend using an environment variable.



The frontend communicates with the backend AI endpoint instead of exposing the Gemini API key to the browser.



\## Security



The backend follows several security practices:



\- JWT authentication

\- Protected routes

\- Role-based authorization

\- User existence validation

\- Account status validation

\- Store-level authorization for Store Managers

\- Environment variables for secrets

\- Backend-only Gemini API key

\- Backend-only Stripe secret key

\- MongoDB credentials stored in environment variables

\- Request validation for important operations



Inactive user accounts cannot access protected resources.



Store Managers can only manage products and orders belonging to their assigned store.



\## Technology Stack



\### Runtime \& Framework



\- Node.js

\- Express.js



\### Database



\- MongoDB



\### Authentication



\- JSON Web Token (JWT)



\### Payment



\- Stripe

\- Cash on Delivery



\### Artificial Intelligence



\- Google Gemini API

\- `@google/genai`



\### Backend Packages



The server uses packages including:



\- `express`

\- `cors`

\- `dotenv`

\- `mongodb`

\- `jsonwebtoken`

\- `bcryptjs`

\- `stripe`

\- `@google/genai`



\## Environment Variables



Create a `.env` file inside the `server` directory.



```env

PORT=5000

MONGODB\_URI=your\_mongodb\_connection\_string

JWT\_SECRET=your\_jwt\_secret

STRIPE\_SECRET\_KEY=your\_stripe\_secret\_key

CLIENT\_URL=http://localhost:5173

GEMINI\_API\_KEY=your\_gemini\_api\_key

```



\### Environment Variable Description



| Variable | Purpose |

|---|---|

| `PORT` | Backend server port |

| `MONGODB\_URI` | MongoDB database connection |

| `JWT\_SECRET` | Secret used for JWT authentication |

| `STRIPE\_SECRET\_KEY` | Server-side Stripe secret key |

| `CLIENT\_URL` | Frontend URL used for server configuration |

| `GEMINI\_API\_KEY` | Backend Gemini API authentication |



\*\*Never commit real secret values to GitHub.\*\*



\## Getting Started



\### Prerequisites



Install the following before running the backend:



\- Node.js

\- npm

\- MongoDB

\- Git



\### Installation



From the GreenBasket project directory:



```bash

cd server

```



Install dependencies:



```bash

npm install

```



Create the environment file:



```text

.env

```



Add the required environment variables.



Start the backend:



```bash

node server.js

```



The server will run on the configured port.



For the default local configuration:



```text

http://localhost:5000

```



\## Frontend Connection



The frontend communicates with the backend API through:



```env

VITE\_API\_URL=http://localhost:5000/api

```



The actual frontend API URL should be configured through the frontend environment file rather than hardcoded into production configuration.



\## API Architecture



The backend is organized around REST API routes.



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



\### Middleware



The middleware layer handles protected API access and JWT-based authentication.



\### Routes



The route modules handle different application domains such as:



\- Authentication

\- Products

\- Orders

\- Payments

\- Categories

\- Administration

\- AI assistant



\## Data Flow



The general backend workflow is:



```text

React Client

&#x20;    |

&#x20;    v

Express REST API

&#x20;    |

&#x20;    +---- JWT Authentication

&#x20;    |

&#x20;    +---- Role Authorization

&#x20;    |

&#x20;    +---- Business Logic

&#x20;    |

&#x20;    +---- MongoDB

&#x20;    |

&#x20;    +---- Stripe

&#x20;    |

&#x20;    +---- Google Gemini API

```



\## Error Handling \& Validation



The backend validates important requests before performing database operations.



Validation includes areas such as:



\- Authentication data

\- Product information

\- Order information

\- Payment method

\- User roles

\- Store ownership

\- Account status



Invalid or unauthorized requests are rejected by the backend.



\## Store Manager Security



Store Managers are restricted to their assigned store.



A Store Manager cannot use their authenticated access to manage another store's products or orders.



This prevents cross-store data access and keeps store-level operations isolated.



\## Development



Run the backend locally:



```bash

node server.js

```



Install new dependencies when required:



```bash

npm install

```



Before committing changes, verify that the working tree and project files are correct.



\## Project Requirements Coverage



The backend contributes to the major assignment requirements:



| Requirement | Backend Support |

|---|---|

| Authentication | JWT authentication |

| Role-based authorization | Customer / Manager / Admin |

| Product management | Implemented |

| Store management | Implemented |

| Category management | Implemented |

| Order management | Implemented |

| Payment | COD + Stripe |

| Dashboard analytics | Implemented |

| MongoDB aggregation | Used for analytics |

| Product search/filtering | Implemented |

| Shop pagination | Supported by backend |

| AI Grocery Assistant | Gemini API integration |

| Environment security | Implemented |

| Store Manager isolation | Implemented |



\## Project Status



The backend is currently developed and tested as part of the GreenBasket full-stack assignment.



The frontend production build has also been tested locally.



Production deployment URLs will be added after the application is deployed and verified.



\## Repository



\*\*Server Repository:\*\* Add the final GitHub repository URL here.



\## Related Project



\*\*Client:\*\* GreenBasket React/Vite frontend



The client communicates with this backend through the REST API.



\## Author



\*\*Abdullah Al Mamun\*\*



Fresher | Botany Honours Student | Full-Stack Web Development Learner



\---



GreenBasket demonstrates practical backend development using REST APIs, MongoDB, JWT authentication, role-based authorization, payment integration, dashboard analytics, and AI-powered grocery assistance.

