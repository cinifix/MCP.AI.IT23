import { randomUUID } from "node:crypto";
import { GoogleGenAI, type Content } from "@google/genai";
import type { AuthUser } from "./auth.js";
import {
  convertMcpToolsToGeminiDeclarations,
  discoverMcpTools,
  executeMcpTool,
} from "./mcpClient.js";

export interface McpTraceStep {
  step: number;
  toolName: string;
  args: Record<string, unknown>;
  status: "success" | "error" | "awaiting_confirmation";
  durationMs: number;
  summary: string;
  result?: unknown;
}

export interface PendingAdjustmentConfirmation {
  confirmationId: string;
  toolName: "create_inventory_adjustment";
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  currentQuantity: number;
  adjustmentType: "add" | "subtract" | "set";
  quantity: number;
  projectedQuantity: number;
  reason: string;
}

export interface AgentChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AgentResponse {
  reply: string;
  trace: McpTraceStep[];
  pendingConfirmation?: PendingAdjustmentConfirmation;
  mcpConnected: boolean;
  discoveredToolsCount: number;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is missing on the server. Add it to the project root .env file, then restart the dev server."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function isTemporaryGeminiCapacityError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes("503") || message.includes("UNAVAILABLE") || /high demand|overloaded/i.test(message);
}

async function generateGeminiContentWithFallback(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]
) {
  try {
    return await ai.models.generateContent(params);
  } catch (primaryError) {
    if (!isTemporaryGeminiCapacityError(primaryError)) throw primaryError;

    try {
      return await ai.models.generateContent({
        ...params,
        model: "gemini-3.8-flash",
      });
    } catch (fallbackError) {
      const primaryMessage = primaryError instanceof Error ? primaryError.message : String(primaryError);
      const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      throw new Error(
        `Gemini is temporarily unavailable on both gemini-3.5-flash-lite and gemini-3.8-flash. Primary error: ${primaryMessage}. Fallback error: ${fallbackMessage}`
      );
    }
  }
}

const SYSTEM_INSTRUCTION = `You are CINI FIX AI, the operations intelligence assistant for a Retail and Beverage Store using Philippine Peso (PHP / ₱).
You interact with live business records exclusively through Model Context Protocol (MCP) tools connected to the store's Convex Cloud database.

Strict operational rules:
1. NEVER fabricate product counts, SKUs, stock levels, sales figures, expenses, or database results. Always call the appropriate MCP tool first.
2. Format all currency values in Philippine Peso using ₱ (e.g., ₱1,250.00).
3. If the user asks to add, subtract, or set stock for a product (for example "Add 20 units to Coca-Cola 1L"):
   - First call get_inventory with a searchQuery to find the exact productId and current stock level.
   - Then call create_inventory_adjustment with the exact productId, adjustmentType ("add", "subtract", or "set"), integer quantity, and a concise reason.
   - Note that the system automatically pauses create_inventory_adjustment to ask the user for explicit confirmation before mutating the database.
4. Keep normal replies brief: answer in 1-3 short sentences or up to 5 bullets. For data fetches, show only the fields the user asked for and the most relevant figures. Give longer detail only when the user explicitly asks for it.
5. If an MCP tool returns an error (such as disconnected MCP server or missing CONVEX_URL), report the exact operational cause honestly and never claim an action succeeded.`;

export async function runAgentChat(
  messages: AgentChatMessage[],
  actor: AuthUser
): Promise<AgentResponse> {
  const discovery = await discoverMcpTools();
  if (!discovery.connected) {
    return {
      reply: `Unable to reach the CINI FIX AI MCP Server at ${discovery.serverUrl}. Reason: ${discovery.error ?? "Connection refused"}. Verify the MCP server is running and try again.`,
      trace: [],
      mcpConnected: false,
      discoveredToolsCount: 0,
    };
  }

  const declarations = convertMcpToolsToGeminiDeclarations(discovery.tools);
  const ai = createGeminiClient();

  const contents: Content[] = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const trace: McpTraceStep[] = [];
  let stepCounter = 1;

  for (let iteration = 0; iteration < 6; iteration++) {
    const response = await generateGeminiContentWithFallback(ai, {
      model: "gemini-3.5-flash-lite",
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: [{ functionDeclarations: declarations }],
        maxOutputTokens: 180,
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (!functionCalls || functionCalls.length === 0) {
      return {
        reply:
          (response.text || "").trim() ||
          "I checked your store records, but no further details were returned.",
        trace,
        mcpConnected: true,
        discoveredToolsCount: discovery.tools.length,
      };
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const functionResponseParts: Array<{
      functionResponse: { id?: string; name: string; response: Record<string, unknown> };
    }> = [];

    for (const call of functionCalls) {
      const toolName = call.name ?? "";
      const args = (call.args ?? {}) as Record<string, unknown>;

      // Gate sensitive stock mutations behind explicit UI confirmation
      if (toolName === "create_inventory_adjustment") {
        if (actor.role !== "SUPERADMIN" && actor.role !== "ADMIN") {
          const errResult = {
            error: true,
            message: "Forbidden: Your account role cannot perform inventory adjustments.",
          };
          trace.push({
            step: stepCounter++,
            toolName,
            args,
            status: "error",
            durationMs: 0,
            summary: "Authorization denied before MCP mutation.",
            result: errResult,
          });
          functionResponseParts.push({
            functionResponse: { id: call.id, name: toolName, response: errResult },
          });
          continue;
        }

        // Validate product existence and non-negative stock via live MCP get_inventory first
        const invCheck = await executeMcpTool("get_inventory", {});
        if (!invCheck.ok) {
          trace.push({
            step: stepCounter++,
            toolName: "get_inventory",
            args: {},
            status: "error",
            durationMs: invCheck.durationMs,
            summary: invCheck.error ?? "Failed to validate product before confirmation.",
            result: invCheck.data,
          });
          return {
            reply: `Cannot prepare inventory adjustment because the database query failed: ${invCheck.error}`,
            trace,
            mcpConnected: true,
            discoveredToolsCount: discovery.tools.length,
          };
        }

        const invData = invCheck.data as {
          products?: Array<{
            productId: string;
            name: string;
            sku: string;
            availableQuantity: number;
            unit: string;
          }>;
        };

        const targetId = String(args.productId ?? "");
        const matched = (invData.products ?? []).find(
          (p) => p.productId === targetId || p.sku.toLowerCase() === targetId.toLowerCase()
        );

        if (!matched) {
          const notFound = {
            error: true,
            message: `Product ID "${targetId}" was not found in active inventory.`,
          };
          trace.push({
            step: stepCounter++,
            toolName,
            args,
            status: "error",
            durationMs: invCheck.durationMs,
            summary: notFound.message,
            result: notFound,
          });
          functionResponseParts.push({
            functionResponse: { id: call.id, name: toolName, response: notFound },
          });
          continue;
        }

        const adjType = String(args.adjustmentType ?? "add") as "add" | "subtract" | "set";
        const qty = Number(args.quantity ?? 0);
        const reason = String(args.reason ?? "AI-assisted inventory adjustment");
        const projected =
          adjType === "add"
            ? matched.availableQuantity + qty
            : adjType === "subtract"
            ? matched.availableQuantity - qty
            : qty;

        if (!Number.isInteger(qty) || qty < 0 || projected < 0) {
          const invalidStock = {
            error: true,
            message: `Invalid stock operation: ${matched.name} has ${matched.availableQuantity} ${matched.unit}(s), resulting stock (${projected}) cannot be negative.`,
          };
          trace.push({
            step: stepCounter++,
            toolName,
            args,
            status: "error",
            durationMs: invCheck.durationMs,
            summary: invalidStock.message,
            result: invalidStock,
          });
          functionResponseParts.push({
            functionResponse: { id: call.id, name: toolName, response: invalidStock },
          });
          continue;
        }

        const pendingConfirmation: PendingAdjustmentConfirmation = {
          confirmationId: randomUUID(),
          toolName: "create_inventory_adjustment",
          productId: matched.productId,
          productName: matched.name,
          sku: matched.sku,
          unit: matched.unit,
          currentQuantity: matched.availableQuantity,
          adjustmentType: adjType,
          quantity: qty,
          projectedQuantity: projected,
          reason,
        };

        trace.push({
          step: stepCounter++,
          toolName,
          args: {
            productId: matched.productId,
            adjustmentType: adjType,
            quantity: qty,
            reason,
          },
          status: "awaiting_confirmation",
          durationMs: invCheck.durationMs,
          summary: `Prepared ${adjType} ${qty} ${matched.unit}(s) for ${matched.name} (${matched.availableQuantity} → ${projected}). Awaiting explicit user confirmation.`,
          result: pendingConfirmation,
        });

        const verb =
          adjType === "add"
            ? `add ${qty} ${matched.unit}(s) to`
            : adjType === "subtract"
            ? `subtract ${qty} ${matched.unit}(s) from`
            : `set stock to ${qty} ${matched.unit}(s) for`;

        return {
          reply: `I located **${matched.name}** (${matched.sku}), currently at **${matched.availableQuantity} ${matched.unit}(s)**. Please confirm below to ${verb} this item, updating available stock to **${projected} ${matched.unit}(s)**. Reason: *${reason}*.`,
          trace,
          pendingConfirmation,
          mcpConnected: true,
          discoveredToolsCount: discovery.tools.length,
        };
      }

      // Execute read-only MCP tool over Streamable HTTP
      const exec = await executeMcpTool(toolName, args);
      trace.push({
        step: stepCounter++,
        toolName,
        args,
        status: exec.ok ? "success" : "error",
        durationMs: exec.durationMs,
        summary: exec.ok
          ? `Executed ${toolName} via MCP (${exec.durationMs}ms)`
          : exec.error ?? `Tool ${toolName} failed`,
        result: exec.data,
      });

      functionResponseParts.push({
        functionResponse: {
          id: call.id,
          name: toolName,
          response: { result: exec.data },
        },
      });
    }

    contents.push({
      role: "user",
      parts: functionResponseParts,
    });
  }

  return {
    reply: "The assistant reached its maximum tool execution depth for this turn. Please refine your request.",
    trace,
    mcpConnected: true,
    discoveredToolsCount: discovery.tools.length,
  };
}

export async function confirmAgentAdjustment(
  confirmation: PendingAdjustmentConfirmation,
  actor: AuthUser
): Promise<AgentResponse> {
  if (actor.role !== "SUPERADMIN" && actor.role !== "ADMIN") {
    return {
      reply: "Authorization denied: your role cannot execute inventory adjustments.",
      trace: [],
      mcpConnected: true,
      discoveredToolsCount: 0,
    };
  }

  const execArgs = {
    productId: confirmation.productId,
    adjustmentType: confirmation.adjustmentType,
    quantity: confirmation.quantity,
    reason: confirmation.reason,
    confirmed: true,
    actorUserId: String(actor._id),
    actorName: actor.name,
    actorRole: actor.role,
  };

  const exec = await executeMcpTool("create_inventory_adjustment", execArgs);
  const trace: McpTraceStep[] = [
    {
      step: 1,
      toolName: "create_inventory_adjustment",
      args: {
        productId: confirmation.productId,
        adjustmentType: confirmation.adjustmentType,
        quantity: confirmation.quantity,
        reason: confirmation.reason,
        confirmed: true,
      },
      status: exec.ok ? "success" : "error",
      durationMs: exec.durationMs,
      summary: exec.ok
        ? `Confirmed & applied via MCP (${exec.durationMs}ms)`
        : exec.error ?? "MCP adjustment failed",
      result: exec.data,
    },
  ];

  if (!exec.ok) {
    return {
      reply: `Inventory adjustment failed: ${exec.error ?? "Unknown error"}. No changes were saved to Convex.`,
      trace,
      mcpConnected: true,
      discoveredToolsCount: 1,
    };
  }

  try {
    const ai = createGeminiClient();
    const summaryResp = await generateGeminiContentWithFallback(ai, {
      model: "gemini-3.5-flash-lite",
      contents: `Summarize this confirmed MCP inventory adjustment clearly in 2-3 sentences using the exact database numbers returned below. Never invent fields.\n\nResult JSON:\n${exec.rawText}`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        maxOutputTokens: 100,
      },
    });
    return {
      reply:
        (summaryResp.text || "").trim() ||
        `Confirmed: updated ${confirmation.productName} to ${confirmation.projectedQuantity} ${confirmation.unit}(s).`,
      trace,
      mcpConnected: true,
      discoveredToolsCount: 1,
    };
  } catch {
    return {
      reply: `Confirmed: ${confirmation.productName} (${confirmation.sku}) stock has been updated in Convex from ${confirmation.currentQuantity} to ${confirmation.projectedQuantity} ${confirmation.unit}(s).`,
      trace,
      mcpConnected: true,
      discoveredToolsCount: 1,
    };
  }
}
