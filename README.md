# Inventory Management System

**Manage Smarter. Stock Better.**

Inventory Management System is an agentic AI-powered inventory, sales, expense, and investment management platform built for Retail & Beverage Store operations (denominated in Philippine Peso, `PHP` / `₱`). Developed as an academic capstone for **IT23 — System Integration and Architecture II**, it integrates a React + TypeScript operational dashboard with Google Gemini tool calling, an official **Model Context Protocol (MCP)** server over **Streamable HTTP**, and a live **Convex Cloud** database.

---

## Problem Statement

Small and mid-sized retail and beverage stores frequently suffer from fragmented stock tracking, delayed detection of low-stock or near-expiry items, and manual spreadsheet-based financial reconciliation. Traditional chatbots layered onto dashboards often hallucinate figures or lack standardized, auditable boundaries when reading or modifying inventory records.

## Objectives

1. Provide a unified dark-editorial SaaS platform managing products, point-of-sale transactions, operating expenses, capital investments, archived records, and activity logs in `PHP`.
2. Decouple AI reasoning from direct database access using a standalone, standards-compliant **Model Context Protocol (MCP)** server over **Streamable HTTP** (`/mcp`).
3. Enforce strict security controls: `scrypt` password hashing, role-based access control (`SUPERADMIN` vs. `ADMIN`), non-negative stock validation, and explicit user confirmation before any AI-triggered inventory mutation.
4. Eliminate fabricated responses—every analytical reply from Gemini is grounded in real Convex database queries returned by MCP tools.

## Intended Users

- **SUPERADMIN (Store Owner / Lead Administrator)**: Full operational access, creates and disables `ADMIN` accounts, reviews full audit trails, and inspects system diagnostics.
- **ADMIN (Store Manager / Operations Staff)**: Manages inventory, records sales, logs expenses and investments, restores archived records, and operates the AI Assistant with confirmation-gated stock adjustments.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend & Orchestrator**: Node.js, Express, TypeScript (`tsx`)
- **Database**: Convex Cloud (`convex` schema, queries, mutations, and `ConvexHttpClient`)
- **AI Engine**: Google Gemini API (`@google/genai` using `gemini-4-hydrogen` with function calling)
- **Protocol Layer**: Official `@modelcontextprotocol/sdk` (`McpServer`, `StreamableHTTPServerTransport`, `Client`, `StreamableHTTPClientTransport`, `zod`)

---

## System Architecture

```
USER
  │
  ▼
Inventory Management System WEB APPLICATION (React + TypeScript + Tailwind CSS)
  │  Authorization: Bearer <token>
  ▼
BACKEND AGENT ORCHESTRATOR (Express + @google/genai gemini-4-hydrogen)
  │  1. Discovers MCP tools via listTools()
  │  2. Translates MCP JSON schemas -> Gemini FunctionDeclarations
  │  3. Receives Gemini functionCall & enforces confirmation gate
  ▼
MCP CLIENT (StreamableHTTPClientTransport)
  │  HTTP POST / GET / DELETE -> /mcp (mcp-session-id)
  ▼
CUSTOM Inventory Management System MCP SERVER (@modelcontextprotocol/sdk + Zod)
  │  6 Registered Tools (get_inventory, get_sales_summary, etc.)
  ▼
CONVEX CLOUD DATABASE (ConvexHttpClient -> CONVEX_URL)
  │  users, products, categories, sales, saleItems, expenses,
  │  investments, inventoryAdjustments, activityLogs, archivedRecords
  ▼
MCP TOOL RESULT -> GEMINI -> GROUNDED USER RESPONSE
```

See [docs/architecture.md](docs/architecture.md) for the detailed sequence diagram and component responsibilities.

---

## MCP Integration & Tools

The custom MCP server exposes six tools via Streamable HTTP (`/mcp`):

1. `get_inventory` — Search/filter active products, SKUs, PHP prices, stock levels, and expiration dates.
2. `get_sales_summary` — Retrieve daily, weekly, monthly, or custom-range sales totals, transaction counts, and top-selling SKUs.
3. `get_low_stock_products` — Identify products at or below minimum stock thresholds with recommended restock quantities.
4. `get_expiring_products` — Detect products expiring within a configurable day window.
5. `create_inventory_adjustment` — Execute confirmed, role-verified stock adjustments (`add`, `subtract`, `set`) with negative-stock protection and audit logging.
6. `get_business_overview` — Aggregate revenue, expenses, investments, net operating balance, and inventory valuation in `PHP`.

Full schemas and error codes are documented in [docs/mcp-tools.md](docs/mcp-tools.md).

---

## Database Structure (Convex)

Defined in `convex/schema.ts`:
- `users` (indexed by `by_email`)
- `categories` (indexed by `by_name`)
- `products` (indexed by `by_sku`, `by_status`, `by_category`)
- `sales` (indexed by `by_createdAt`) & `saleItems` (indexed by `by_saleId`, `by_productId`)
- `expenses` (indexed by `by_expenseDate`)
- `investments` (indexed by `by_investmentDate`)
- `inventoryAdjustments` (indexed by `by_productId`, `by_createdAt`)
- `activityLogs` (indexed by `by_createdAt`)
- `archivedRecords` (indexed by `by_archivedAt`)

---

## Setup & Environment Configuration

1. **Install root web dependencies**:
   ```bash
   npm install
   ```
2. **Deploy or connect Convex schema & functions**:
   ```bash
   npx convex dev
   ```
   Copy your deployment URL (`https://<your-deployment>.convex.cloud`) for `CONVEX_URL`.
3. **Install & run the standalone MCP server (`mcp-server/`)**:
   ```bash
   cd mcp-server
   npm install
   cp .env.example .env
   # Set CONVEX_URL, MCP_AUTH_TOKEN, and PORT (default 4000) in mcp-server/.env
   npm run dev
   ```
   For production build and start inside `mcp-server/`:
   ```bash
   npm run build
   npm start
   ```
4. **Configure root `.env` (see `.env.example`)**:
   - `GEMINI_API_KEY` — Google Gemini API key (server-side only)
   - `CONVEX_URL` — Your Convex Cloud deployment URL
   - `MCP_SERVER_URL` *(optional until deployed)* — URL of the standalone MCP server (e.g. `http://127.0.0.1:4000/mcp`)
   - `MCP_AUTH_TOKEN` — Matching Bearer secret configured on `mcp-server/`
   - `CINI_FIX_SERVER_SECRET` — Generate 32 random bytes (64 hex characters); use the same value in root `.env`, `mcp-server/.env`, and the Convex deployment environment. Public Convex functions reject calls without it.
   - `SESSION_SECRET` — A separate random value of at least 32 characters for persistent production sessions.
   - Deploy the updated Convex functions after setting the Convex secret with `npx convex deploy` (or `npx convex dev` for development).
5. **Run the Inventory Management System web application**:
   ```bash
   npm run dev
   ```
6. **First-Run Setup**:
   Open the app in your browser, claim the initial `SUPERADMIN` account, and optionally seed the 12-item Retail & Beverage Store catalog from the Dashboard or Settings.

---

## Sample AI Prompts

- *"Show me today's sales."*
- *"Which products are running low?"*
- *"Give me a monthly business overview."*
- *"Which products are expiring soon?"*
- *"How many products do I have?"*
- *"Add 20 units to Coca-Cola 1L."*
- *"Which products generate the most sales?"*

---

## Testing & Verification

Run automated MCP protocol, validation, and security checks:
```bash
npx tsx --test tests/mcp-and-security.test.ts
```

## Screenshots

- **Login & First-Run Superadmin Claim** (`#0A0910` Ink Black editorial split layout)
- **Executive Operations Dashboard** (Daily/Weekly/Monthly PHP KPIs & 14-day Lilac chart)
- **3-Pane AI Assistant & MCP Inspector** (Collapsible tool trace + Lava Orange adjustment confirmation)

## Academic Limitations

- The application intentionally connects strictly to Convex Cloud (`CONVEX_URL`) with no offline/mock database fallback; active internet and a deployed Convex project are required.
- Multi-branch warehouse transfers and barcode scanner hardware drivers are outside the current IT23 capstone scope.
