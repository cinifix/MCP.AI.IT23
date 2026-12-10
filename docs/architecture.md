# Inventory Management System — System Architecture

## 1. End-to-End Agentic MCP Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. USER & WEB CLIENT (React 19 + TypeScript)                            │
│    User submits prompt or clicks "Confirm Adjustment"                   │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ POST /api/ai/chat (Authorization: Bearer)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. EXPRESS AUTH & AGENT ORCHESTRATOR (server.ts + agentOrchestrator.ts) │
│    • Verifies HMAC Bearer token + live Convex user status               │
│    • Connects MCP Client -> discovers live tools via listTools()        │
│    • Converts MCP inputSchemas -> Gemini FunctionDeclarations           │
│    • Strips server-enforced fields (confirmed, actorUserId) from LLM    │
│    • Sends prompt + tools to Gemini (gemini-4-hydrogen)                 │
└───────────┬───────────────────────────────────────────┬─────────────────┘
            │ Gemini returns functionCall               │ Streamable HTTP
            │                                           ▼ (/mcp)
            │                           ┌─────────────────────────────────┐
            │                           │ 3. CUSTOM MCP SERVER            │
            │                           │    (@modelcontextprotocol/sdk)  │
            │                           │    StreamableHTTPServerTransport│
            │                           │    • POST / GET / DELETE /mcp   │
            │                           │    • Zod input validation       │
            │                           │    • Role & confirmation checks │
            │                           └───────────────┬─────────────────┘
            │                                           │ ConvexHttpClient
            │                                           ▼ (CONVEX_URL)
            │                           ┌─────────────────────────────────┐
            │                           │ 4. CONVEX CLOUD DATABASE        │
            │                           │    Real queries & mutations     │
            │                           │    Atomic stock + activityLogs  │
            │                           └───────────────┬─────────────────┘
            │                                           │ Actual DB Payload
            ◄───────────────────────────────────────────┘
            │
            ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 5. GROUNDED RESPONSE & AUDIT TRACE                                      │
│    • Orchestrator returns functionResponse + thoughtSignature to Gemini │
│    • Read tools complete immediately; create_inventory_adjustment       │
│      pauses for explicit user UI confirmation before /api/ai/confirm    │
│    • UI renders answer + collapsible MCP Execution Pipeline             │
└─────────────────────────────────────────────────────────────────────────┘
```

## 2. Two-Step Confirmation Lifecycle for Mutations

1. User asks: `"Add 20 units to Coca-Cola 1L."`
2. Gemini calls `get_inventory({ searchQuery: "Coca-Cola" })` via MCP to locate `productId` and current stock (`12`).
3. Gemini calls `create_inventory_adjustment({ productId, adjustmentType: "add", quantity: 20, reason: "Restock" })`.
4. The Backend Orchestrator intercepts `create_inventory_adjustment`:
   - Validates user role (`ADMIN` or `SUPERADMIN`).
   - Validates non-negative stock math (`12 + 20 = 32 >= 0`).
   - Returns `pendingConfirmation` without executing the Convex mutation yet.
5. The UI renders the **Lava Orange Confirmation Card**.
6. Only when the user clicks **Confirm Adjustment** does `/api/ai/confirm` invoke `client.callTool({ name: "create_inventory_adjustment", arguments: { ..., confirmed: true, actorUserId } })` over Streamable HTTP MCP.
7. The MCP server re-verifies the user in Convex, runs `products:adjustInventory`, writes both `inventoryAdjustments` and `activityLogs` (`source: "ai_mcp"`), and returns the actual post-mutation database record.

## 3. Standalone MCP Microservice Deployment

- `mcp-server/` is an independent Node.js + TypeScript service with its own `package.json`, `tsconfig.json`, and `.env.example`.
- It runs on configurable `HOST` (`0.0.0.0`) and `PORT` (`4000` default) and exposes `/mcp` (Streamable HTTP) and `/health`.
- The web backend (`server.ts`) treats `MCP_SERVER_URL` as optional: when unset, it reports the MCP server as not yet deployed/configured instead of simulating a connection. Once `mcp-server/` is running locally or deployed to cloud, set `MCP_SERVER_URL` and `MCP_AUTH_TOKEN` on the web backend to connect.
