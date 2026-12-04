import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createConvexClient, convexRefs, formatConvexError } from "../services/convexClient.js";
import { logMcpEvent } from "../services/auditLogger.js";
import { getInventoryShape } from "../validation/toolSchemas.js";
import { mcpError, mcpSuccess } from "../utils/mcpResponse.js";

export function registerGetInventoryTool(server: McpServer): void {
  server.registerTool(
    "get_inventory",
    {
      title: "Get Inventory Records",
      description:
        "Retrieve active retail inventory records from Convex including product name, SKU, category, available quantity, selling price (PHP), cost price (PHP), minimum stock level, and expiration date.",
      inputSchema: getInventoryShape,
    },
    async ({ searchQuery, category, stockStatus }) => {
      const started = Date.now();
      try {
        const convex = createConvexClient();
        const products = (await convex.query(convexRefs.products.list, {
          searchQuery,
          category,
          stockStatus: stockStatus ?? "all",
          includeArchived: false,
        })) as Array<Record<string, unknown>>;

        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_inventory",
          status: "ok",
          durationMs: Date.now() - started,
          message: `Retrieved ${products.length} inventory records from Convex.`,
        });

        return mcpSuccess({
          currency: "PHP",
          count: products.length,
          products: products.map((p) => ({
            productId: p._id,
            name: p.name,
            sku: p.sku,
            category: p.categoryName,
            availableQuantity: p.quantity,
            unit: p.unit,
            sellingPricePHP: p.sellingPrice,
            costPricePHP: p.costPrice,
            minimumStockLevel: p.minStockLevel,
            expirationDate: p.expirationDate ?? null,
            stockStatus: p.computedStatus,
            isExpiringSoon: p.isExpiringSoon,
          })),
        });
      } catch (err) {
        const msg = formatConvexError(err);
        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_inventory",
          status: "error",
          durationMs: Date.now() - started,
          message: msg,
        });
        return mcpError(msg);
      }
    }
  );
}
