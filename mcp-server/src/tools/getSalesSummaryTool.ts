import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createConvexClient, convexRefs, formatConvexError } from "../services/convexClient.js";
import { logMcpEvent } from "../services/auditLogger.js";
import { getSalesSummaryShape } from "../validation/toolSchemas.js";
import { mcpError, mcpSuccess } from "../utils/mcpResponse.js";

export function registerGetSalesSummaryTool(server: McpServer): void {
  server.registerTool(
    "get_sales_summary",
    {
      title: "Get Sales Summary",
      description:
        "Retrieve real sales analytics from Convex for a timeframe (daily, weekly, monthly, all, or startDate/endDate), including total sales in PHP, transaction count, items sold, best-selling products, and daily breakdown.",
      inputSchema: getSalesSummaryShape,
    },
    async ({ period, startDate, endDate }) => {
      const started = Date.now();
      try {
        const convex = createConvexClient();
        const summary = (await convex.query(convexRefs.sales.getSummary, {
          period: period ?? "monthly",
          startDate,
          endDate,
        })) as Record<string, unknown>;

        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_sales_summary",
          status: "ok",
          durationMs: Date.now() - started,
          message: `Retrieved sales summary for period=${period ?? "monthly"}.`,
        });

        return mcpSuccess({
          currency: "PHP",
          ...summary,
        });
      } catch (err) {
        const msg = formatConvexError(err);
        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_sales_summary",
          status: "error",
          durationMs: Date.now() - started,
          message: msg,
        });
        return mcpError(msg);
      }
    }
  );
}
