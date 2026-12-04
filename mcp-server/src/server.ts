import { randomUUID, timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { logMcpEvent } from "./services/auditLogger.js";
import { registerInventoryTools } from "./tools/registerInventoryTools.js";

export function createCiniFixMcpServer(): McpServer {
  const server = new McpServer({
    name: "cini-fix-ai-mcp",
    version: "1.0.0",
  });
  registerInventoryTools(server);
  return server;
}

function verifyBearerToken(authHeader: string, expectedToken: string): boolean {
  if (!authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7).trim();
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expectedToken, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

export function mountMcpEndpoint(app: Express, endpointPath = "/mcp"): void {
  const sessions = new Map<string, StreamableHTTPServerTransport>();

  app.all(endpointPath, async (req: Request, res: Response) => {
    const expectedToken = (process.env.MCP_AUTH_TOKEN || "").trim();
    if (!expectedToken) {
      logMcpEvent({
        event: "mcp_auth_rejected",
        status: "denied",
        message: "MCP_AUTH_TOKEN is not configured on the MCP server.",
      });
      res.status(503).json({
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "MCP_AUTH_TOKEN is not configured on the MCP server.",
        },
        id: null,
      });
      return;
    }

    const authHeader = req.headers.authorization || "";
    if (!verifyBearerToken(authHeader, expectedToken)) {
      logMcpEvent({
        event: "mcp_auth_rejected",
        status: "denied",
        message: "Rejected MCP request with missing or invalid Bearer token.",
      });
      res.status(401).json({
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Unauthorized MCP request. Valid Bearer token required.",
        },
        id: null,
      });
      return;
    }

    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    let transport: StreamableHTTPServerTransport;

    try {
      if (sessionId && sessions.has(sessionId)) {
        transport = sessions.get(sessionId)!;
      } else if (req.method === "POST" && !sessionId) {
        const newSessionId = randomUUID();
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => newSessionId,
          onsessioninitialized: (id) => {
            sessions.set(id, transport);
            logMcpEvent({
              event: "mcp_session",
              status: "ok",
              message: `Streamable HTTP MCP session initialized (${id}).`,
            });
          },
        });
        transport.onclose = () => {
          sessions.delete(newSessionId);
          logMcpEvent({
            event: "mcp_session",
            status: "ok",
            message: `Streamable HTTP MCP session closed (${newSessionId}).`,
          });
        };
        const mcpServer = createCiniFixMcpServer();
        await mcpServer.connect(transport);
      } else if (sessionId && !sessions.has(sessionId) && req.method === "DELETE") {
        res.status(204).send();
        return;
      } else {
        res.status(400).json({
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: "Invalid or missing mcp-session-id header.",
          },
          id: null,
        });
        return;
      }

      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: err instanceof Error ? err.message : "Internal MCP server error.",
          },
          id: null,
        });
      }
    }
  });
}
