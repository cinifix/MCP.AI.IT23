import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { FunctionDeclaration, Schema } from "@google/genai";
import { Type } from "@google/genai";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpDiscoveryResult {
  connected: boolean;
  serverUrl: string;
  tools: McpToolDefinition[];
  error?: string;
}

export interface McpExecutionResult {
  ok: boolean;
  toolName: string;
  durationMs: number;
  data: unknown;
  rawText: string;
  error?: string;
}

const DISCOVERY_CACHE_TTL_MS = 30_000;
let discoveryCache: { serverUrl: string; expiresAt: number; result: McpDiscoveryResult } | null = null;

export function resolveMcpServerUrl(): string | null {
  const configured = (process.env.MCP_SERVER_URL || "").trim();
  return configured || null;
}

function buildTransport(serverUrl: string): StreamableHTTPClientTransport {
  const mcpToken = (process.env.MCP_AUTH_TOKEN || "").trim();
  const requestInit: RequestInit | undefined = mcpToken
    ? { headers: { Authorization: `Bearer ${mcpToken}` } }
    : undefined;

  return new StreamableHTTPClientTransport(new URL(serverUrl), {
    requestInit,
  });
}

export async function discoverMcpTools(
  serverUrl: string | null = resolveMcpServerUrl()
): Promise<McpDiscoveryResult> {
  if (!serverUrl) {
    return {
      connected: false,
      serverUrl: "Not configured (MCP_SERVER_URL unset)",
      tools: [],
      error:
        "Standalone MCP server is not deployed or configured yet. Start mcp-server/ and set MCP_SERVER_URL to connect.",
    };
  }

  if (
    discoveryCache &&
    discoveryCache.serverUrl === serverUrl &&
    discoveryCache.expiresAt > Date.now()
  ) {
    return discoveryCache.result;
  }

  const client = new Client(
    { name: "cini-fix-ai-orchestrator", version: "1.0.0" },
    { capabilities: {} }
  );

  try {
    const transport = buildTransport(serverUrl);
    await client.connect(transport);
    const listed = await client.listTools();
    await client.close();

    const result: McpDiscoveryResult = {
      connected: true,
      serverUrl,
      tools: listed.tools.map((t) => ({
        name: t.name,
        description: t.description ?? "",
        inputSchema: (t.inputSchema as Record<string, unknown>) ?? { type: "object", properties: {} },
      })),
    };
    discoveryCache = {
      serverUrl,
      expiresAt: Date.now() + DISCOVERY_CACHE_TTL_MS,
      result,
    };
    return result;
  } catch (err) {
    try {
      await client.close();
    } catch {
      // ignore close cleanup errors
    }
    return {
      connected: false,
      serverUrl,
      tools: [],
      error: err instanceof Error ? err.message : "Unable to connect to MCP server.",
    };
  }
}

export async function executeMcpTool(
  toolName: string,
  args: Record<string, unknown>,
  serverUrl: string | null = resolveMcpServerUrl()
): Promise<McpExecutionResult> {
  const started = Date.now();
  if (!serverUrl) {
    return {
      ok: false,
      toolName,
      durationMs: 0,
      data: null,
      rawText: "",
      error:
        "Standalone MCP server is not configured (MCP_SERVER_URL unset). Deploy mcp-server/ and configure MCP_SERVER_URL first.",
    };
  }
  const client = new Client(
    { name: "cini-fix-ai-orchestrator", version: "1.0.0" },
    { capabilities: {} }
  );

  try {
    const transport = buildTransport(serverUrl);
    await client.connect(transport);
    const result = await client.callTool({
      name: toolName,
      arguments: args,
    });
    await client.close();

    const durationMs = Date.now() - started;
    const textParts = Array.isArray(result.content)
      ? result.content
          .filter((c): c is { type: "text"; text: string } => c.type === "text")
          .map((c) => c.text)
      : [];
    const rawText = textParts.join("\n");

    let parsed: unknown = rawText;
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsed = { text: rawText };
    }

    const isError = Boolean(result.isError);
    const errorMessage =
      isError && parsed && typeof parsed === "object" && "message" in parsed
        ? String((parsed as { message: unknown }).message)
        : isError
        ? rawText || "MCP tool returned an error."
        : undefined;

    return {
      ok: !isError,
      toolName,
      durationMs,
      data: parsed,
      rawText,
      error: errorMessage,
    };
  } catch (err) {
    try {
      await client.close();
    } catch {
      // ignore cleanup
    }
    return {
      ok: false,
      toolName,
      durationMs: Date.now() - started,
      data: null,
      rawText: "",
      error: err instanceof Error ? err.message : "MCP tool call failed.",
    };
  }
}

function jsonSchemaTypeToGeminiType(schemaType: unknown): Type {
  switch (schemaType) {
    case "string":
      return Type.STRING;
    case "number":
      return Type.NUMBER;
    case "integer":
      return Type.INTEGER;
    case "boolean":
      return Type.BOOLEAN;
    case "array":
      return Type.ARRAY;
    case "object":
    default:
      return Type.OBJECT;
  }
}

// Server-enforced fields must be injected by backend auth, never supplied by the LLM
const SERVER_INJECTED_FIELDS = new Set([
  "confirmed",
  "actorUserId",
  "actorName",
  "actorRole",
]);

export function convertMcpToolsToGeminiDeclarations(
  tools: McpToolDefinition[]
): FunctionDeclaration[] {
  return tools.map((tool) => {
    const schemaObj = tool.inputSchema as {
      properties?: Record<string, Record<string, unknown>>;
      required?: string[];
    };

    const rawProps = schemaObj.properties ?? {};
    const properties: Record<string, Schema> = {};
    const required: string[] = [];

    for (const [key, propDef] of Object.entries(rawProps)) {
      if (tool.name === "create_inventory_adjustment" && SERVER_INJECTED_FIELDS.has(key)) {
        continue;
      }

      const geminiSchema: Schema = {
        type: jsonSchemaTypeToGeminiType(propDef.type),
        description:
          typeof propDef.description === "string" ? propDef.description : undefined,
      };
      if (Array.isArray(propDef.enum)) {
        geminiSchema.enum = propDef.enum.map(String);
      }
      properties[key] = geminiSchema;
    }

    if (Array.isArray(schemaObj.required)) {
      for (const reqKey of schemaObj.required) {
        if (
          !(tool.name === "create_inventory_adjustment" && SERVER_INJECTED_FIELDS.has(reqKey)) &&
          properties[reqKey]
        ) {
          required.push(reqKey);
        }
      }
    }

    // Type.OBJECT cannot be empty in Gemini Schema; inject harmless optional filter if none
    if (Object.keys(properties).length === 0) {
      properties.note = {
        type: Type.STRING,
        description: "Optional context note.",
      };
    }

    return {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: Type.OBJECT,
        properties,
        required: required.length > 0 ? required : undefined,
      },
    };
  });
}
