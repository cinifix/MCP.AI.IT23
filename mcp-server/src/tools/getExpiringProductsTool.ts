import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createConvexClient, convexRefs, formatConvexError } from "../services/convexClient.js";
import { logMcpEvent } from "../services/auditLogger.js";
import { getExpiringProductsShape } from "../validation/toolSchemas.js";
import { mcpError, mcpSuccess } from "../utils/mcpResponse.js";

export function registerGetExpiringProductsTool(server: McpServer): void {
  server.registerTool(
    "get_expiring_products",
    {
      title: "Get Expiring Products",
      description:
        "Identify active products with expiration dates approaching within the requested day window (default 30 days) or already expired.",
      inputSchema: getExpiringProductsShape,
    },
    async ({ days }) => {
      const started = Date.now();
      try {
        const convex = createConvexClient();
        const items = (await convex.query(convexRefs.products.getExpiringSoon, {
          days: days ?? 30,
        })) as Array<Record<string, unknown>>;

        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_expiring_products",
          status: "ok",
          durationMs: Date.now() - started,
          message: `Retrieved ${items.length} expiring products within ${days ?? 30} days.`,
        });

        return mcpSuccess({
          windowDays: days ?? 30,
          count: items.length,
          expiringProducts: items.map((p) => ({
            productId: p._id,
            name: p.name,
            sku: p.sku,
            category: p.categoryName,
            availableQuantity: p.quantity,
            expirationDate: p.expirationDate,
            daysUntilExpiration: p.daysUntilExpiration,
            isExpired: p.isExpired,
          })),
        });
      } catch (err) {
        const msg = formatConvexError(err);
        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_expiring_products",
          status: "error",
          durationMs: Date.now() - started,
          message: msg,
        });
        return mcpError(msg);
      }
    }
  );
}
