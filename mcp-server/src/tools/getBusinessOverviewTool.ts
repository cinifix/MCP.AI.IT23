import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createConvexClient, convexRefs, formatConvexError } from "../services/convexClient.js";
import { logMcpEvent } from "../services/auditLogger.js";
import { getBusinessOverviewShape } from "../validation/toolSchemas.js";
import { mcpError, mcpSuccess } from "../utils/mcpResponse.js";

export function registerGetBusinessOverviewTool(server: McpServer): void {
  server.registerTool(
    "get_business_overview",
    {
      title: "Get Business Overview",
      description:
        "Retrieve overall business performance from Convex including total sales, total expenses, total investments, active product count, low-stock count, expiring count, and operating balance in PHP.",
      inputSchema: getBusinessOverviewShape,
    },
    async ({ period }) => {
      const started = Date.now();
      try {
        const convex = createConvexClient();
        const overview = (await convex.query(convexRefs.dashboard.getOverview, {
          period: period ?? "monthly",
        })) as Record<string, unknown>;

        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_business_overview",
          status: "ok",
          durationMs: Date.now() - started,
          message: `Retrieved business overview for period=${period ?? "monthly"}.`,
        });

        return mcpSuccess({
          currency: "PHP",
          period: overview.period,
          dailySalesPHP: overview.dailySales,
          weeklySalesPHP: overview.weeklySales,
          monthlySalesPHP: overview.monthlySales,
          periodSalesPHP: overview.periodSales,
          periodExpensesPHP: overview.periodExpenses,
          periodInvestmentsPHP: overview.periodInvestments,
          totalExpensesPHP: overview.totalExpenses,
          totalInvestmentsPHP: overview.totalInvestments,
          netOperatingBalancePHP: overview.netOperatingBalance,
          inventoryValuationPHP: overview.totalInventoryValuation,
          totalActiveProducts: overview.totalProducts,
          lowStockCount: overview.lowStockCount,
          expiringSoonCount: overview.expiringCount,
        });
      } catch (err) {
        const msg = formatConvexError(err);
        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "get_business_overview",
          status: "error",
          durationMs: Date.now() - started,
          message: msg,
        });
        return mcpError(msg);
      }
    }
  );
}
