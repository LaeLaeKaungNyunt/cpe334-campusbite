# CampusBite — Campus Food Pre-Ordering and Pickup Management System

> **CPE334 Introduction to Software Engineering in the Age of AI Agents**<br>
> **Theme 4:** E-Commerce / Ordering System<br>
> **Current Sprint:** Sprint 3 — Order Filtering, Sales Reporting and Product Hardening

---

## 1. Project Overview

CampusBite is a pickup-only ordering application for a single campus café. Customers can sign in, browse the published menu, place orders with atomic stock reservations, filter their own order history, and cancel pending orders. Operators can maintain the menu and stock, filter café orders, accept orders with preparation estimates, cancel pending orders, advance fulfillment, record simulated payment, and report completed and simulated-paid sales.

This repository implements a full-stack modular monolith:
- **Browser UI:** React + TypeScript + Vite
- **API / Application:** Node.js 24 + Express + TypeScript
- **Relational Database:** PostgreSQL 16 with Prisma ORM v6
- **Test Automation:** Vitest and Supertest for backend tests, Playwright for selected browser workflows

---

## 2. Team Members

| Student ID | Name | GitHub Username | Primary IDE | Assigned Sprint 1 Leads |
|---|---|---|---|---|
| **67070503481** | Lae Lae Kaung Nyunt | [`LaeLaeKaungNyunt`](https://github.com/LaeLaeKaungNyunt) | Google Antigravity | F-01 (Auth), F-04 (Operator) |
| **67070503484** | Naing Zay Linn | [`naingzaylinn`](https://github.com/naingzaylinn) | Visual Studio Code | F-02 (Menu), F-03 (Orders) |

Both team members collaborate on the shared repository, architecture decisions, database migrations, cross-peer pull request reviews, and integration verification.

---

## 3. Technology Stack

- **Runtime & Package Management:** Node.js 24 LTS (`.nvmrc`), npm 11+ with npm workspaces
- **Frontend (`frontend/`):** React 18, TypeScript, Vite, responsive vanilla CSS
- **Backend (`backend/`):** Express 4, TypeScript, Prisma ORM v6 (`6.4.1`), `bcryptjs`, `dotenv`
- **Database (`compose.yaml`):** PostgreSQL 16 Alpine Docker containers:
  - Development database on host port **5433** (`campusbite_dev`)
  - Test database on host port **5434** (`campusbite_test`)
- **Automated Testing:** Vitest 5, Supertest 7, Playwright
- **Database Modeling:** Prisma Schema with custom SQL migration enforcement for numeric `CHECK` constraints

---

## 4. Prerequisites

Before setting up the project, ensure the following software is installed on your workstation:
1. **Node.js 24 LTS:** Verify with `node -v` (e.g. `v24.14.0`).
2. **npm 11+:** Verify with `npm -v` (e.g. `11.9.0`).
3. **Docker Desktop:** Required for running local PostgreSQL 16 services. Verify with `docker --version` and `docker compose version`.
4. **Git:** Verify with `git --version`.

---

## 5. Repository Structure

```
cpe334-campusbite/
├── .gitignore                    # Excludes node_modules, .env, build/dist, coverage, OS clutter
├── .nvmrc                        # Pinned Node.js 24 runtime
├── compose.yaml                  # Local PostgreSQL 16 development (5433) and test (5434) containers
├── package.json                  # Root npm workspace configuration & coordinated scripts
├── package-lock.json             # Pinned reproducible dependency lockfile
├── README.md                     # Comprehensive setup, run, and handoff instructions
├── backend/
│   ├── .env.example              # Safe example configuration for local database URLs and ports
│   ├── package.json              # Express, Prisma v6, TypeScript, Vitest, Supertest
│   ├── tsconfig.json             # Strict TypeScript configuration (NodeNext ESM)
│   ├── prisma/
│   │   ├── schema.prisma         # Data model: User, Session, MenuItem, Order, OrderItem
│   │   ├── migrations/           # Versioned SQL migrations with check constraints
│   │   └── seed.ts               # Idempotent synthetic demo data seed script
│   └── src/
│       ├── app.ts                # Configured Express application (exported without listener)
│       ├── server.ts             # Server entry point listening on PORT (default 4000)
│       ├── lib/
│       │   └── prisma.ts         # Singleton Prisma client instance
│       ├── scripts/
│       │   └── db-check.ts       # Database connectivity check script (exits nonzero on error)
│       └── tests/              # Vitest and Supertest backend suites
├── frontend/
│   ├── index.html                # Application HTML entry point
│   ├── package.json              # React 18, Vite, TypeScript
│   ├── tsconfig.json             # Frontend TypeScript configuration
│   ├── vite.config.ts            # Vite config with proxy: /api -> http://localhost:4000
│   └── src/
│       ├── App.tsx               # CampusBite shell with live API connectivity indicator
│       ├── index.css             # Base responsive application styling
│       └── main.tsx              # React DOM mounting
├── e2e/                          # Playwright browser specs
└── docs/                         # Requirements, SDS, sprint plans, and test specs
    ├── srs.md                    # Software Requirements Specification
    ├── system-sds.md             # System-Level Software Design Specification
    ├── features.md               # Feature inventory (F-01 through F-10)
    ├── traceability.md           # Requirements-to-feature traceability matrix
    └── sprints/                 # Sprint 1–3 feature contracts and test specifications
```

---

## 6. Fresh Setup Guide

Follow these commands in order. Commands are provided for both **macOS / Linux** and **Windows PowerShell**.

### Step 1: Clone and Checkout Branch

Clone the repository for the current release baseline. For Sprint 3 integration work, use `sprint-3-staging` or your assigned branch.

```bash
# macOS / Linux / Windows
git clone https://github.com/LaeLaeKaungNyunt/cpe334-campusbite.git
cd cpe334-campusbite
```

### Step 2: Use Node.js 24

```bash
# macOS / Linux (using nvm)
nvm use

# Windows (ensure Node 24 is active)
node -v
```

### Step 3: Install Dependencies

Install all root, backend, and frontend packages reproducibly from the committed `package-lock.json`:

```bash
# macOS / Linux / Windows
npm ci --include=dev
```

### Step 4: Start Local PostgreSQL Containers

Ensure Docker Desktop is running, then start the development and test databases:

```bash
# macOS / Linux / Windows
docker compose up -d
```

Verify that both containers are running and healthy:
```bash
docker ps
```
You should see `campusbite-db-dev` listening on port `5433` and `campusbite-db-test` on `5434`.

### Step 5: Configure Environment Variables

Create your local backend environment configuration from the safe example file:

**macOS / Linux:**
```bash
cp backend/.env.example backend/.env
```
**Windows PowerShell:**
```powershell
Copy-Item backend/.env.example backend/.env
```

Before seeding the development database, set `SEED_DEMO_PASSWORD` in your local `backend/.env` to a private synthetic password of at least 12 characters. Keep `.env` out of version control. The automated test database uses a separate fixture password as described below.

### Step 6: Apply Database Migrations

Apply the existing schema migrations (including SQL check constraints) to your local development database and generate the Prisma Client:

```bash
# macOS / Linux / Windows
npm run db:migrate
```

### Step 7: Seed Synthetic Demonstration Data

Populate the development database with synthetic accounts and menu items. Repeat seeding preserves existing accounts, menu items and mutable stock.

```bash
# macOS / Linux / Windows
npm run db:seed
```

### Step 8: Verify Database Connection

Verify that the application can query the PostgreSQL database through Prisma:

```bash
# macOS / Linux / Windows
npm run db:check
```
A fresh seed contains three synthetic accounts and four menu items. Counts can increase during normal use.

---

## 7. Running the Application

### Development Mode

Start both the backend API and frontend Vite development server concurrently:

```bash
# macOS / Linux / Windows
npm run dev
```

- **Frontend:** [http://localhost:5173](http://localhost:5173)
- **Backend API:** [http://localhost:4000](http://localhost:4000)
- **Backend Health Check:** [http://localhost:4000/api/v1/health](http://localhost:4000/api/v1/health)

Vite is pre-configured with a development proxy: requests from the browser to `/api/*` on port `5173` are automatically forwarded to `http://localhost:4000/api/*`.

---

## 8. Building and Testing

### Build for Production

Compile backend TypeScript and produce the optimized frontend distribution:

```bash
# macOS / Linux / Windows
npm run build
```

### Run Automated Tests

Use the dedicated PostgreSQL test database `campusbite_test` on port `5434`. Export `TEST_DATABASE_URL` to point to that database using the local test URL in [`backend/.env.example`](backend/.env.example). The login tests in [`backend/src/tests/auth.test.ts`](backend/src/tests/auth.test.ts) expect a fixed synthetic fixture. On a fresh test database, set `SEED_DEMO_PASSWORD` to that test-only fixture in your test shell before seeding and running tests.

**macOS / Linux:**

```bash
(
  export DATABASE_URL="${TEST_DATABASE_URL:?Set TEST_DATABASE_URL for the isolated test database}"
  npm run db:migrate && npm run db:seed && npm test
)
```

**Windows PowerShell** (use a dedicated test shell):

```powershell
if (-not $env:TEST_DATABASE_URL) { throw "Set TEST_DATABASE_URL for the isolated test database" }
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npm run db:migrate
npm run db:seed
npm test
```

After the test database is migrated and seeded, `npm test` runs the full backend suite. To run a specific Vitest file:

```bash
npm --workspace=backend run test -- src/tests/hardening.test.ts
```

---

## 9. Synthetic Demonstration Accounts

All accounts use synthetic demonstration data with passwords securely hashed with `bcryptjs` (salt rounds: 10). Plaintext passwords are never stored in the database.

| Account Type | Email | Default Seed Password | Role |
|---|---|---|---|
| **Customer A** | `customer1@campusbite.test` | Configured privately using SEED_DEMO_PASSWORD | `CUSTOMER` |
| **Customer B** | `customer2@campusbite.test` | Configured privately using SEED_DEMO_PASSWORD | `CUSTOMER` |
| **Operator** | `operator@campusbite.test` | Configured privately using SEED_DEMO_PASSWORD | `OPERATOR` |

### Seeded Menu Items

| Item Name | Price in Satang | Price in THB | Stock Quantity | Status | Note |
|---|---|---|---|---|---|
| **Iced Latte** | 6500 | ฿65.00 | 10 | Active | Available |
| **Chicken Sandwich** | 8500 | ฿85.00 | 5 | Active | Available |
| **Croissant** | 4500 | ฿45.00 | 0 | Active | Displays "Sold Out" |
| **Seasonal Matcha Latte** | 7500 | ฿75.00 | 15 | Inactive | Omitted from customer view |

*(Note: Two Iced Lattes [13,000 satang] + one Chicken Sandwich [8,500 satang] totals 21,500 satang or ฿215.00).*

---

## 10. Troubleshooting

| Symptom | Cause | Solution |
|---|---|---|
| `failed to connect to the docker API` | Docker Desktop daemon is not running | Launch Docker Desktop (`open -a Docker` on macOS or start Docker Desktop on Windows) and wait for the engine to initialize. |
| `Can't reach database server at localhost:5433` | PostgreSQL container is stopped or still starting | Run `docker compose up -d` and check container status with `docker ps`. Wait until the status shows `(healthy)`. |
| Port `5433` or `5434` already in use | Local PostgreSQL or another service is listening on those ports | Check active listeners (`lsof -i :5433` on macOS or `Get-NetTCPConnection -LocalPort 5433` in PowerShell). Stop conflicting processes or adjust host port mappings in `compose.yaml`. |
| `P2023: Error creating UUID` | Non-hex characters used in manually specified UUIDs | Ensure all seed UUIDs conform to RFC 4122 using only hexadecimal digits `[0-9a-fA-F]`. |
| `EADDRINUSE: address already in use :::4000` | Another backend process is holding port 4000 | Terminate the existing process listening on port 4000 before running `npm run dev`. |
| `connect EPERM 127.0.0.1` during `npm test` | Sandbox isolation blocking TCP loopback sockets | Run the tests in an environment where local loopback connections are permitted (`npm test`). |

---

## 11. Current Scope

F-01–F-09 are implemented on `sprint-3-staging`, including Customer date filters, Operator order filters, and completed-sales reporting. Payments are simulated. F-10 hardening is integrated and local verification has passed. Final Cloud Run verification and the release decision remain pending. See the [feature inventory](docs/features.md) and [F-10 execution record](docs/sprints/sprint-3/f10-product-hardening.md#8-execution-record).
