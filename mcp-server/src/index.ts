import "dotenv/config";
import express from "express";
import { isConvexConfigured } from "./services/convexClient.js";
import { mountMcpEndpoint } from "./server.js";

const app = express();
app.use(express.json({ limit: "2mb" }));

const mcpPath = "/mcp";
mountMcpEndpoint(app, mcpPath);

app.get("/health", (_req, res) => {
  const convexConfigured = isConvexConfigured();
  const authConfigured = Boolean((process.env.MCP_AUTH_TOKEN || "").trim());

  res.status(200).json({
    service: "cini-fix-ai-mcp",
    status: "ok",
    transport: "streamable-http",
    endpoint: mcpPath,
    convexConfigured,
    authConfigured,
    timestamp: new Date().toISOString(),
  });
});

const port = Number(process.env.PORT || 4000);
const host = (process.env.HOST || "0.0.0.0").trim();

app.listen(port, host, () => {
  console.log(`Inventory Management System MCP Server listening on http://${host}:${port}${mcpPath}`);
  console.log(`Health check available at http://${host}:${port}/health`);
});
