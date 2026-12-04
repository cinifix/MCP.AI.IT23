import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createConvexClient, convexRefs, formatConvexError } from "../services/convexClient.js";
import { logMcpEvent } from "../services/auditLogger.js";
import { createInventoryAdjustmentShape } from "../validation/toolSchemas.js";
import { mcpError, mcpSuccess } from "../utils/mcpResponse.js";

export function registerCreateInventoryAdjustmentTool(server: McpServer): void {
  server.registerTool(
    "create_inventory_adjustment",
    {
      title: "Create Inventory Adjustment",
      description:
        "Perform an authorized stock adjustment (add, subtract, or set) on an active product in Convex. Requires explicit user confirmation, valid user authorization, and rejects negative stock.",
      inputSchema: createInventoryAdjustmentShape,
    },
    async ({ productId, adjustmentType, quantity, reason, confirmed, actorUserId }) => {
      const started = Date.now();
      try {
        if (!confirmed) {
          logMcpEvent({
            event: "mcp_tool_call",
            toolName: "create_inventory_adjustment",
            actorUserId,
            status: "denied",
            durationMs: Date.now() - started,
            message: "Rejected unconfirmed inventory adjustment request.",
          });
          return mcpError(
            "Explicit user confirmation is required before modifying inventory.",
            "CONFIRMATION_REQUIRED"
          );
        }

        const convex = createConvexClient();
        const actor = (await convex.query(convexRefs.users.getById, {
          userId: actorUserId,
        })) as { _id: string; name: string; role: string; status: string } | null;

        if (!actor) {
          logMcpEvent({
            event: "mcp_tool_call",
            toolName: "create_inventory_adjustment",
            actorUserId,
            status: "denied",
            durationMs: Date.now() - started,
            message: "Actor account not found in Convex users table.",
          });
          return mcpError(
            "Unauthorized: User account could not be verified in database.",
            "UNAUTHORIZED"
          );
        }

        if (actor.status !== "active") {
          logMcpEvent({
            event: "mcp_tool_call",
            toolName: "create_inventory_adjustment",
            actorUserId: String(actor._id),
            actorRole: actor.role,
            status: "denied",
            durationMs: Date.now() - started,
            message: "Actor account is disabled.",
          });
          return mcpError("Unauthorized: User account is disabled.", "UNAUTHORIZED");
        }

        if (actor.role !== "SUPERADMIN" && actor.role !== "ADMIN") {
          logMcpEvent({
            event: "mcp_tool_call",
            toolName: "create_inventory_adjustment",
            actorUserId: String(actor._id),
            actorRole: actor.role,
            status: "denied",
            durationMs: Date.now() - started,
            message: `Role ${actor.role} is not authorized to adjust inventory.`,
          });
          return mcpError(
            "Forbidden: Role does not permit inventory adjustments.",
            "FORBIDDEN"
          );
        }

        const result = (await convex.mutation(convexRefs.products.adjustInventory, {
          productId,
          adjustmentType,
          quantity,
          reason,
          source: "ai_mcp",
          actorUserId: String(actor._id),
          actorName: actor.name,
          actorRole: actor.role,
        })) as Record<string, unknown>;

        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "create_inventory_adjustment",
          actorUserId: String(actor._id),
          actorRole: actor.role,
          status: "ok",
          durationMs: Date.now() - started,
          message: `Applied ${adjustmentType} ${quantity} on product ${productId} and logged to Convex activityLogs.`,
        });

        return mcpSuccess({
          status: "ADJUSTMENT_APPLIED",
          currency: "PHP",
          ...result,
        });
      } catch (err) {
        const msg = formatConvexError(err);
        logMcpEvent({
          event: "mcp_tool_call",
          toolName: "create_inventory_adjustment",
          actorUserId,
          status: "error",
          durationMs: Date.now() - started,
          message: msg,
        });
        return mcpError(msg, "ADJUSTMENT_FAILED");
      }
    }
  );
}
