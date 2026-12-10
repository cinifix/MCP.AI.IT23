# Inventory Management System — MCP Tools Specification

Transport: **Streamable HTTP** (`@modelcontextprotocol/sdk/server/streamableHttp.js`)  
Endpoint: `/mcp` (`POST`, `GET`, `DELETE` with `mcp-session-id` session header)

## AI Assistant Scope

The AI Assistant is restricted to answers supported by these tools: inventory and stock, low-stock products, expiring products, sales summaries, business overview metrics, and confirmation-gated inventory stock adjustments. For each request, the server only exposes the relevant tool declarations to Gemini. Out-of-scope questions and actions that have no corresponding tool (such as creating sales, expenses, or investment records) receive a fixed scope response without a model-generated answer.

---

## Tool 1: `get_inventory`

Retrieves active inventory records from Convex `products`.

- **Inputs (Zod)**:
  - `searchQuery` *(string, optional)*: Matches product name, SKU, or category.
  - `category` *(string, optional)*: Exact category name filter.
  - `stockStatus` *(`"all" | "in_stock" | "low_stock" | "out_of_stock" | "expiring_soon"`, optional)*
- **Outputs**: Product ID, name, SKU, category, available quantity, unit, selling price (`PHP`), cost price (`PHP`), minimum stock level, expiration date, computed stock status.

---

## Tool 2: `get_sales_summary`

Aggregates sales analytics from Convex `sales` and `saleItems`.

- **Inputs (Zod)**:
  - `period` *(`"daily" | "weekly" | "monthly" | "all"`, optional)*
  - `startDate` *(YYYY-MM-DD, optional)*
  - `endDate` *(YYYY-MM-DD, optional)*
- **Outputs**: Total sales (`PHP`), transaction count, items sold, average order value, top-selling products, and daily sales breakdown.

---

## Tool 3: `get_low_stock_products`

Detects active products at or below their minimum stock threshold.

- **Inputs (Zod)**:
  - `threshold` *(non-negative number, optional)*
  - `category` *(string, optional)*
- **Outputs**: Product name, SKU, category, available stock, minimum stock level, recommended restocking quantity.

---

## Tool 4: `get_expiring_products`

Finds active products with expiration dates inside the lookahead window (or already expired).

- **Inputs (Zod)**:
  - `days` *(positive integer <= 365, optional, default 30)*
- **Outputs**: Product ID, name, SKU, available quantity, expiration date, days until expiration, `isExpired` flag.

---

## Tool 5: `create_inventory_adjustment`

Performs an authorized, confirmation-gated stock mutation in Convex.

- **Inputs (Zod)**:
  - `productId` *(string, required)*
  - `adjustmentType` *(`"add" | "subtract" | "set"`, required)*
  - `quantity` *(non-negative integer, required)*
  - `reason` *(string min 3 chars, required)*
  - `confirmed` *(boolean, required — must be `true`)*
  - `actorUserId` *(string, required — verified against Convex `users`)*
- **Safeguards**:
  - Rejects `confirmed !== true` (`CONFIRMATION_REQUIRED`).
  - Verifies active user existence and `SUPERADMIN`/`ADMIN` role in Convex (`UNAUTHORIZED`/`FORBIDDEN`).
  - Prevents negative stock (`newQuantity < 0`).
  - Records `inventoryAdjustments` (`source: "ai_mcp"`) and `activityLogs` (`isAiTriggered: true`).

---

## Tool 6: `get_business_overview`

Returns holistic business performance metrics in `PHP`.

- **Inputs (Zod)**:
  - `period` *(`"daily" | "weekly" | "monthly" | "all"`, optional)*
- **Outputs**: Daily/weekly/monthly sales, period expenses, period investments, net operating balance, inventory valuation, active product count, low-stock count, and expiring-soon count.
