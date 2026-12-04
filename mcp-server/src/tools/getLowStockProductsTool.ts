import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createConvexClient, convexRefs, formatConvexError } from "../services/convexClient.js";
import { logMcpEvent } from "../services/auditLogger.js";
import { getLowStockProductsShape } from "../validation/toolSchemas.js";
import { mcpError, mcpSuccess } from "../utils/mcpResponse.js";

export function registerGetLowStockProductsTool(server: McpServer): void {
  server.registerTool(
    "get_low_stock_products",
    {
      title: "Get Low Stock Products",
      description:
        "Identify active products whose available stock is at or below their minimum stock level (or custom threshold), returning recommended restocking quantities.",
      inputSchema: getLowStockProductsShape,
    },
    async ({ threshold, category }) => {
      const started = Date.now();
      try {
        const convex = createConvexClient();
        const items = (await convex.query(convexRefs.products.getLowStock, {
          threshold,
          category,
        })) as Array<Record<string, unknown>>;

        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_low_stock_products",
          status: "ok",
          durationMs: Date.now() - started,
          message: `Identified ${items.length} low-stock products.`,
        });

        return mcpSuccess({
          currency: "PHP",
          count: items.length,
          lowStockProducts: items,
        });
      } catch (err) {
        const msg = formatConvexError(err);
        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_low_stock_products",
          status: "error",
          durationMs: Date.now() - started,
          message: msg,
        });
        return mcpError(msg);
      }
    }
  );
}
