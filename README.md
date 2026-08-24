# Last-Mile Delivery Tracker

> A full-stack logistics operations platform for intelligent last-mile delivery management, configurable pricing, agent assignment, real-time delivery tracking, and failed-delivery recovery.

**Built with React + TypeScript + Express + PostgreSQL + Drizzle ORM**

---

## Overview

Last-mile delivery involves more than simply creating an order and assigning a driver.

A production delivery operation needs to answer questions such as:

* How much should this shipment cost?
* Which pricing rule applies to this order?
* Which delivery zone does an address belong to?
* Which available agent should receive the order?
* What happened during the delivery?
* What happens when delivery fails?
* Can the customer reschedule without losing the original delivery history?
* Can administrators change pricing without corrupting historical orders?

**Last-Mile Delivery Tracker** addresses these operational requirements through a role-based logistics platform for:

* Customers
* Delivery Agents
* Administrators

The platform combines a configurable pricing engine, zone-based logistics, intelligent agent assignment, immutable delivery tracking, failed-delivery recovery, and operational administration in a single system.

---

# Key Highlights

### Configurable Pricing Engine

The platform calculates delivery charges dynamically using:

* Pickup and drop zones
* Intra-zone / inter-zone classification
* B2B / B2C rate cards
* Actual package weight
* Volumetric weight
* Chargeable weight
* Weight-based pricing slabs
* COD surcharge rules

Pricing configuration is stored in PostgreSQL rather than hardcoded into application logic.

---

### Intelligent Agent Assignment

Orders can be assigned:

* manually by an administrator
* automatically through the assignment engine

The assignment system considers agent availability and geographic/zone suitability using the logistics data available to the platform.

The assignment engine is deliberately separated from database and HTTP concerns, making the strategy replaceable and independently testable.

---

### Immutable Delivery History

Every delivery status transition is recorded as an append-only tracking event containing:

* previous status
* new status
* timestamp
* actor
* actor role
* relevant delivery information

Historical tracking information is preserved rather than overwritten.

---

### Failed Delivery Recovery

A failed delivery does not simply terminate the order.

The platform supports:

```text
Failed Delivery
      ↓
Customer Notification
      ↓
Reschedule
      ↓
New Delivery Attempt
      ↓
Agent Reassignment
      ↓
Delivery Continues
```

Previous delivery attempts remain part of the order history.

---

### Role-Based Product Experiences

Each user role receives a purpose-built workflow rather than a shared generic dashboard.

| Role           | Primary Responsibilities                                                      |
| -------------- | ----------------------------------------------------------------------------- |
| Customer       | Create orders, review pricing, track deliveries, reschedule failed deliveries |
| Delivery Agent | View assignments, manage availability, update delivery status                 |
| Admin          | Manage operations, pricing, zones, agents, assignments, orders and overrides  |

---

# Feature Overview

## Customer

### Account Management

* Customer registration
* Secure login
* JWT-based authentication
* Role-based route protection

### Order Creation

Customers can enter:

* Pickup address
* Drop address
* Pickup pincode
* Drop pincode
* Package length
* Package breadth
* Package height
* Actual weight
* B2B / B2C
* Prepaid / COD

Before confirmation, the customer can review the calculated delivery charge.

### Delivery Tracking

Customers can view:

* Current delivery status
* Complete tracking timeline
* Status timestamps
* Delivery events
* Delivery attempts
* Rescheduling information

### Order Management

Customers can:

* View their orders
* Open individual order details
* Track deliveries
* View pricing information
* Handle failed-delivery rescheduling

---

# Delivery Agent

Agents have a dedicated operational workflow rather than an administrator-style interface.

### Agent Dashboard

Provides visibility into:

* Assigned deliveries
* Current delivery workload
* Delivery status
* Operational state

### Delivery Management

Agents can:

* View assigned deliveries
* Open delivery details
* View pickup/drop information
* Update delivery status
* Report failed deliveries
* Manage availability

### Delivery Lifecycle

The supported delivery progression includes:

```text
Created
   ↓
Picked Up
   ↓
In Transit
   ↓
Out for Delivery
   ↓
Delivered
```

A delivery can enter:

```text
Failed
```

when delivery cannot be completed.

---

# Administrator

The administration interface acts as the operational control center.

### Order Operations

Administrators can:

* View orders
* Search orders
* Filter orders
* Inspect order details
* Monitor delivery status
* Assign agents
* Trigger automatic assignment
* Override delivery status

### Zone Management

Administrators can manage:

* Zones
* Areas
* Pincode-to-area mappings
* Area-to-zone relationships

The current seed configuration includes:

| Pincode | Area       | Zone            |
| ------- | ---------- | --------------- |
| 600040  | Anna Nagar | North Chennai   |
| 600011  | Perambur   | North Chennai   |
| 600020  | Adyar      | South Chennai   |
| 600042  | Velachery  | South Chennai   |
| 600017  | T Nagar    | Central Chennai |
| 600008  | Egmore     | Central Chennai |

### Rate Card Management

Administrators can configure separate pricing rules for:

* B2B intra-zone
* B2B inter-zone
* B2C intra-zone
* B2C inter-zone

### COD Configuration

COD surcharge rules support configurable:

* surcharge type
* percentage/flat value
* minimum charge
* maximum charge

### Agent Management

Administrators can monitor:

* Delivery agents
* Availability
* Assignments
* Operational state

---

# Pricing Engine

Pricing is implemented as a dedicated business-rule engine rather than being embedded inside API controllers.

## 1. Volumetric Weight

```text
Volumetric Weight =
Length × Breadth × Height / 5000
```

Dimensions are provided in centimeters and the resulting value is expressed in kilograms.

---

## 2. Chargeable Weight

```text
Chargeable Weight =
MAX(Actual Weight, Volumetric Weight)
```

The higher of actual and volumetric weight is used for billing.

---

## 3. Zone Classification

Pickup and drop pincodes are resolved through:

```text
Pincode
   ↓
Area
   ↓
Zone
```

If both locations belong to the same zone:

```text
INTRA-ZONE
```

Otherwise:

```text
INTER-ZONE
```

---

## 4. Rate Card Selection

The system selects the active rate card using:

```text
Order Type
+
Zone Relationship
```

Resulting in four pricing combinations:

```text
B2B × Intra-zone
B2B × Inter-zone
B2C × Intra-zone
B2C × Inter-zone
```

---

## 5. Weight-Slab Pricing

Each rate card can define:

* Base weight
* Base charge
* Additional weight step
* Additional charge per step

Conceptually:

```text
Extra Weight
    ↓
Required Weight Slabs
    ↓
Additional Charge
    ↓
Base Charge + Additional Charge
```

Partial weight slabs are rounded upward.

---

## 6. COD Surcharge

For COD orders, the configured COD rule is applied.

The surcharge can be:

* Flat
* Percentage-based

Minimum and maximum surcharge limits can also be configured.

Prepaid orders do not receive a COD surcharge.

---

## 7. Historical Pricing

One of the important design decisions is that an order does not depend on the current rate card forever.

At order creation, the applicable pricing information is persisted as an order-pricing record/snapshot.

Therefore:

```text
Rate Card changes
       ↓
Future orders use new pricing

Existing orders
       ↓
Retain their original pricing
```

This preserves financial auditability.

---

# Assignment Engine

The assignment system is separated into:

```text
Assignment Engine
       +
Assignment Service
```

The engine contains the assignment strategy, while the service handles application/database integration.

This separation makes it possible to replace or improve the assignment strategy without rewriting order-management APIs.

The assignment process considers the available logistics information, including agent availability and zone/location suitability.

Administrators can also manually assign an agent when operational intervention is required.

---

# Delivery Status & Tracking

The tracking architecture is designed around append-only history.

A status change creates a tracking event containing information such as:

```text
Order
Previous Status
New Status
Timestamp
Actor
Actor Role
Metadata
```

This creates an auditable delivery timeline instead of simply storing the latest status.

For example:

```text
Created
08:42 AM
   │
   ▼
Picked Up
10:15 AM
   │
   ▼
In Transit
11:03 AM
   │
   ▼
Out for Delivery
03:18 PM
   │
   ▼
Delivered
05:02 PM
```

---

# Failed Delivery & Rescheduling

Failed deliveries are modeled as a separate operational workflow.

A failure can result in:

1. Failed status
2. Failure event
3. Customer notification
4. Reschedule request
5. New delivery attempt
6. Agent reassignment
7. Continued tracking

Previous attempts are retained so administrators and customers can understand what happened during the complete delivery journey.

---

# Notifications

The project includes a notification abstraction layer.

The default development provider is a console-based provider so that the complete application can run locally without requiring external messaging credentials.

Notification records are persisted with a delivery lifecycle such as:

```text
PENDING
   ↓
SENT

or

PENDING
   ↓
FAILED
```

The notification architecture is intentionally provider-independent so an external email/SMS provider can be integrated without coupling notification logic to order-management code.

For production deployment, configure a real email/SMS provider and its credentials through environment variables.

---

# Architecture

```text
┌───────────────────────────────────────────────┐
│                   Frontend                    │
│                                               │
│ React + TypeScript + Vite                     │
│ Customer │ Agent │ Admin                      │
└──────────────────────┬────────────────────────┘
                       │ HTTP / JSON
                       ▼
┌───────────────────────────────────────────────┐
│                  REST API                     │
│                                               │
│ Express + TypeScript                          │
│                                               │
│ Auth │ Orders │ Pricing │ Agents │ Admin      │
└──────────────────────┬────────────────────────┘
                       │
                       ▼
┌───────────────────────────────────────────────┐
│               Business Services               │
│                                               │
│ Pricing Engine                                │
│ Assignment Engine                             │
│ Tracking / Status State Machine               │
│ Rescheduling                                  │
│ Notifications                                 │
└──────────────────────┬────────────────────────┘
                       │
                       ▼
┌───────────────────────────────────────────────┐
│                 Data Layer                    │
│                                               │
│ Drizzle ORM                                   │
│ PostgreSQL                                    │
└───────────────────────────────────────────────┘
```

---

# Technology Stack

| Layer             | Technology             |
| ----------------- | ---------------------- |
| Frontend          | React 18               |
| Frontend Language | TypeScript             |
| Frontend Build    | Vite                   |
| Backend           | Node.js                |
| Backend Language  | TypeScript             |
| API Framework     | Express 4              |
| Database          | PostgreSQL             |
| Database Access   | Drizzle ORM            |
| Authentication    | JWT                    |
| Password Security | bcryptjs               |
| Validation        | Zod                    |
| Security Headers  | Helmet                 |
| Compression       | Express Compression    |
| Rate Limiting     | express-rate-limit     |
| Logging           | Morgan                 |
| Testing           | Node Test Runner + tsx |
| Development       | ts-node-dev            |

The application does not require Docker for the local setup described below.

---

# Project Structure

```text
Last-Mile-Delivery-Tracker/
│
├── src/
│   ├── app.ts
│   ├── server.ts
│   │
│   ├── config/
│   │   └── env.ts
│   │
│   ├── db/
│   │   ├── client.ts
│   │   ├── migrate.ts
│   │   ├── seed.ts
│   │   ├── migrations/
│   │   └── schema/
│   │
│   ├── middleware/
│   │
│   ├── common/
│   │
│   └── modules/
│       ├── auth/
│       ├── zones/
│       ├── pricing/
│       ├── orders/
│       ├── assignment/
│       ├── tracking/
│       ├── reschedule/
│       ├── notifications/
│       ├── agents/
│       └── admin/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── guards/
│   │   ├── layout/
│   │   ├── lib/
│   │   └── pages/
│   │       ├── customer/
│   │       ├── agent/
│   │       └── admin/
│   └── package.json
│
├── docs/
│   ├── api.md
│   ├── architecture.md
│   ├── database-schema.md
│   ├── pricing-engine.md
│   ├── setup.md
│   └── testing.md
│
├── .env.example
├── package.json
└── README.md
```

---

# Prerequisites

Install the following before running the project:

* Node.js 20+
* npm
* PostgreSQL 14+
* Git

The application uses PostgreSQL directly.

Docker is **not required**.

---

# Local Installation

## 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd Last-Mile-Delivery-Tracker
```

---

## 2. Install backend dependencies

```bash
npm install
```

---

## 3. Install frontend dependencies

```bash
cd frontend
npm install
cd ..
```

---

# PostgreSQL Setup

Make sure PostgreSQL is installed and the PostgreSQL service is running.

Open PostgreSQL using `psql` or pgAdmin.

Create the application user:

```sql
CREATE USER delivery WITH PASSWORD 'delivery';
```

Create the database:

```sql
CREATE DATABASE delivery_platform OWNER delivery;
```

If the user already exists, skip the `CREATE USER` statement.

The default local connection is:

```text
Host: localhost
Port: 5432
Database: delivery_platform
Username: delivery
Password: delivery
```

---

# Environment Configuration

Copy the example environment file.

### Windows PowerShell

```powershell
Copy-Item .env.example .env
```

### macOS/Linux

```bash
cp .env.example .env
```

Open `.env` and configure:

```env
DATABASE_URL="postgresql://delivery:delivery@localhost:5432/delivery_platform?schema=public"

JWT_ACCESS_SECRET="replace-with-a-long-random-string"
JWT_REFRESH_SECRET="replace-with-a-different-long-random-string"

JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"

PORT=4000
NODE_ENV=development
CORS_ORIGIN="http://localhost:5173"

NOTIFICATION_PROVIDER="console"
```

For local development, the notification provider can remain:

```env
NOTIFICATION_PROVIDER="console"
```

Never commit `.env`.

---

# Database Migration

Run:

```bash
npm run db:migrate:dev
```

This applies the checked-in SQL migrations to PostgreSQL.

If the database schema is changed during development, generate a migration with:

```bash
npm run db:generate
```

Review the generated migration before applying it.

---

# Seed Demo Data

Run:

```bash
npm run db:seed
```

The seed creates:

* 3 delivery zones
* 6 areas
* pincode-to-zone mappings
* B2B/B2C intra/inter-zone rate cards
* COD configuration
* admin account
* delivery-agent accounts
* customer accounts

---

# Demo Accounts

These credentials are intended for **local development only**.

| Role     | Email                             | Password         |
| -------- | --------------------------------- | ---------------- |
| Admin    | `admin@delivery.local`            | `Admin@12345`    |
| Agent    | `ravi.agent@delivery.local`       | `Agent@12345`    |
| Agent    | `priya.agent@delivery.local`      | `Agent@12345`    |
| Agent    | `arjun.agent@delivery.local`      | `Agent@12345`    |
| Customer | `meena.customer@delivery.local`   | `Customer@12345` |
| Customer | `karthik.customer@delivery.local` | `Customer@12345` |

---

# Running the Application

The application consists of a backend API and a frontend development server.

## Terminal 1 — Backend

From the project root:

```bash
npm run dev
```

The API runs on:

```text
http://localhost:4000
```

Health check:

```text
http://localhost:4000/health
```

---

## Terminal 2 — Frontend

Open another terminal:

```bash
cd frontend
npm run dev
```

Vite will provide the frontend URL, normally:

```text
http://localhost:5173
```

Open that URL in the browser.

---

# Production Build

## Backend

From the project root:

```bash
npm run build
```

Then:

```bash
npm run db:migrate
```

Then:

```bash
npm start
```

## Frontend

From `frontend/`:

```bash
npm run build
```

The production frontend build will be generated by Vite.

---

# API

The REST API is versioned under:

```text
/api/v1
```

Major API areas include:

```text
/auth
/pricing
/orders
/agents
/admin
```

Health endpoint:

```text
GET /health
```

Detailed API documentation is available in:

[`docs/api.md`](docs/api.md)

---

# Database

The database is PostgreSQL with Drizzle ORM.

Major domain areas include:

```text
Identity
    ├── Users
    ├── Customers
    └── Delivery Agents

Geography
    ├── Zones
    └── Areas

Pricing
    ├── Rate Cards
    └── COD Rules

Orders
    ├── Orders
    ├── Order Pricing
    ├── Assignments
    ├── Delivery Attempts
    └── Tracking History

Communication
    └── Notifications
```

Detailed schema documentation:

[`docs/database-schema.md`](docs/database-schema.md)

---

# Testing

Run the automated test suite:

```bash
npm test
```

The test suite focuses on critical business behavior, particularly:

* pricing calculations
* volumetric weight
* chargeable weight
* rate-card selection
* COD calculations
* assignment logic
* order lifecycle
* tracking behavior

Detailed testing instructions and manual lifecycle tests are available in:

[`docs/testing.md`](docs/testing.md)

---

# Documentation

| Document                                             | Purpose                                                   |
| ---------------------------------------------------- | --------------------------------------------------------- |
| [`README.md`](README.md)                             | Project overview and complete setup guide                 |
| [`docs/setup.md`](docs/setup.md)                     | Detailed local setup and troubleshooting                  |
| [`docs/api.md`](docs/api.md)                         | API reference                                             |
| [`docs/architecture.md`](docs/architecture.md)       | System architecture and design decisions                  |
| [`docs/database-schema.md`](docs/database-schema.md) | Database entities, relationships, indexes and constraints |
| [`docs/pricing-engine.md`](docs/pricing-engine.md)   | Detailed pricing calculation logic                        |
| [`docs/testing.md`](docs/testing.md)                 | Automated and manual testing                              |

---

# Design Decisions

## Business Logic Is Separated from HTTP

Pricing and assignment logic are not embedded directly inside route handlers.

Instead:

```text
HTTP Controller
      ↓
Business Service
      ↓
Domain Engine
      ↓
Database / External Provider
```

This makes critical business rules easier to:

* test
* reason about
* modify
* reuse

---

## Pricing Is Configuration-Driven

Rates are stored in the database.

This means administrators can modify pricing configuration without changing application source code.

The application therefore separates:

```text
Pricing Rules
```

from:

```text
Pricing Implementation
```

---

## Historical Pricing Is Preserved

Order pricing is stored when an order is created.

Changing the active rate card affects future calculations without rewriting historical financial information.

This is important for:

* auditability
* reconciliation
* customer disputes
* operational reporting

---

## Tracking Is Append-Only

The current order status represents the latest state.

Tracking history represents the complete state transition history.

This separation prevents the system from losing operational context.

---

## Assignment Is Replaceable

The assignment strategy is isolated from the rest of the order workflow.

This allows future strategies such as:

* GPS-distance assignment
* workload balancing
* ETA optimization
* route-aware assignment
* capacity-aware assignment

to be introduced without rewriting the entire order service.

---

# Security

The backend includes security measures including:

* JWT authentication
* bcrypt password hashing
* role-based authorization
* request validation with Zod
* Helmet security headers
* API rate limiting
* CORS configuration
* environment-based secrets
* protected role-specific routes

Never use development credentials in production.

Generate strong production JWT secrets and configure the production frontend origin.

---

# Deployment

The backend can be deployed to platforms such as:

* Render
* Railway
* other Node.js-compatible hosting providers

A production deployment requires:

1. Hosted PostgreSQL
2. Backend deployment
3. Frontend deployment
4. Production environment variables
5. Correct CORS configuration
6. Database migrations
7. Notification provider configuration if real messaging is enabled

Example backend build command:

```bash
npm install && npm run build && npm run db:migrate
```

Example backend start command:

```bash
npm start
```

For the frontend, use:

```bash
npm install
npm run build
```

The actual hosted URL should be added here once deployment is completed:

```text
Production URL:
<ADD_DEPLOYED_APPLICATION_URL>
```

Do not substitute a fake URL.

---

# Troubleshooting

## PostgreSQL connection refused

If you see:

```text
ECONNREFUSED 127.0.0.1:5432
```

check that PostgreSQL is running.

On Windows:

```powershell
Get-Service *postgres*
```

The PostgreSQL service should show:

```text
Running
```

---

## Database authentication failure

Verify:

```env
DATABASE_URL="postgresql://delivery:delivery@localhost:5432/delivery_platform?schema=public"
```

Also verify that the PostgreSQL user and database exist.

---

## Migration failure

Check that:

* PostgreSQL is running
* `DATABASE_URL` is correct
* the database exists
* the configured user has access

Then run:

```bash
npm run db:migrate:dev
```

---

## Frontend cannot reach backend

Verify that the backend is running:

```text
http://localhost:4000/health
```

Then check:

```env
CORS_ORIGIN="http://localhost:5173"
```

---

# Project Status

The project is designed as a full-stack logistics management platform demonstrating:

* configurable logistics pricing
* zone-based delivery operations
* role-based workflows
* agent assignment
* delivery lifecycle management
* immutable tracking
* failed-delivery recovery
* operational administration
* auditable order pricing
* API-driven architecture

The repository is structured so the application can be run locally with PostgreSQL and developed/deployed independently across its frontend and backend layers.

---

# License

This project was developed as an academic/portfolio implementation of a last-mile delivery management platform.
