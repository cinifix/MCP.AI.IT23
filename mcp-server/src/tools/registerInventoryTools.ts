import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerCreateInventoryAdjustmentTool } from "./createInventoryAdjustmentTool.js";
import { registerGetBusinessOverviewTool } from "./getBusinessOverviewTool.js";
import { registerGetExpiringProductsTool } from "./getExpiringProductsTool.js";
import { registerGetInventoryTool } from "./getInventoryTool.js";
import { registerGetLowStockProductsTool } from "./getLowStockProductsTool.js";
import { registerGetSalesSummaryTool } from "./getSalesSummaryTool.js";

export function registerInventoryTools(server: McpServer): void {
  registerGetInventoryTool(server);
  registerGetSalesSummaryTool(server);
  registerGetLowStockProductsTool(server);
  registerCreateInventoryAdjustmentTool(server);
  registerGetBusinessOverviewTool(server);
  registerGetExpiringProductsTool(server);
}
