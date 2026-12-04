import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { mountMcpEndpoint } from "../mcp-server/src/server.js";
import {
  convertMcpToolsToGeminiDeclarations,
  discoverMcpTools,
  executeMcpTool,
  resolveMcpServerUrl,
} from "../server/mcpClient.js";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../server/auth.js";

test("Web client never pretends MCP is online when MCP_SERVER_URL is unset", async () => {
  const prevUrl = process.env.MCP_SERVER_URL;
  delete process.env.MCP_SERVER_URL;

  try {
    assert.equal(resolveMcpServerUrl(), null);
    const status = await discoverMcpTools();
    assert.equal(status.connected, false);
    assert.equal(status.tools.length, 0);
    assert.ok(status.error?.includes("MCP_SERVER_URL"));
  } finally {
    if (prevUrl) process.env.MCP_SERVER_URL = prevUrl;
  }
});

test("Standalone MCP server enforces Bearer token auth, validates inputs, and never returns fake data", async () => {
  const prevConvexUrl = process.env.CONVEX_URL;
  const prevAuthToken = process.env.MCP_AUTH_TOKEN;
  delete process.env.CONVEX_URL;

  const app = express();
  app.use(express.json());
  mountMcpEndpoint(app, "/mcp");
  app.get("/health", (_req, res) => {
    res.json({ status: "ok", endpoint: "/mcp" });
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  try {
    const { port } = server.address() as AddressInfo;
    const mcpUrl = `http://127.0.0.1:${port}/mcp`;
    const healthUrl = `http://127.0.0.1:${port}/health`;

    // 1. Health endpoint works
    const healthRes = await fetch(healthUrl);
    assert.equal(healthRes.status, 200);

    // 2. Fail closed when MCP_AUTH_TOKEN is unset
    delete process.env.MCP_AUTH_TOKEN;
    const noConfigRes = await fetch(mcpUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    assert.equal(noConfigRes.status, 503);

    // 3. Reject missing or invalid Bearer token with 401
    process.env.MCP_AUTH_TOKEN = "test-mcp-secret-token";
    const unauthRes = await fetch(mcpUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    assert.equal(unauthRes.status, 401);

    const wrongTokenRes = await fetch(mcpUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer wrong-token",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    assert.equal(wrongTokenRes.status, 401);

    // 4. Live Streamable HTTP discovery with valid Bearer token
    const discovery = await discoverMcpTools(mcpUrl);
    assert.equal(discovery.connected, true);
    const toolNames = discovery.tools.map((t) => t.name);
    for (const expected of [
      "get_inventory",
      "get_sales_summary",
      "get_low_stock_products",
      "create_inventory_adjustment",
      "get_business_overview",
    ]) {
      assert.ok(toolNames.includes(expected), `Missing MCP tool: ${expected}`);
    }

    // 5. Gemini declaration translation strips server-injected auth/confirm fields
    const declarations = convertMcpToolsToGeminiDeclarations(discovery.tools);
    const adjDecl = declarations.find((d) => d.name === "create_inventory_adjustment");
    assert.ok(adjDecl?.parameters?.properties);
    assert.equal("confirmed" in adjDecl.parameters.properties, false);
    assert.equal("actorUserId" in adjDecl.parameters.properties, false);
    assert.equal("productId" in adjDecl.parameters.properties, true);

    // 6. Zero fake data: without CONVEX_URL, get_inventory returns a real error
    const invResult = await executeMcpTool("get_inventory", {}, mcpUrl);
    assert.equal(invResult.ok, false);
    assert.ok(
      invResult.error?.includes("CONVEX_URL is not configured"),
      `Expected missing CONVEX_URL error, got: ${invResult.error}`
    );

    // 7. Reject unconfirmed adjustment
    const unconfirmed = await executeMcpTool(
      "create_inventory_adjustment",
      {
        productId: "prod-1",
        adjustmentType: "add",
        quantity: 10,
        reason: "Restock test",
        confirmed: false,
        actorUserId: "user-1",
      },
      mcpUrl
    );
    assert.equal(unconfirmed.ok, false);
    assert.ok(unconfirmed.error?.includes("confirmation is required"));

    // 8. Reject invalid negative quantity via Zod schema validation
    const client = new Client({ name: "test-client", version: "1.0.0" }, { capabilities: {} });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpUrl), {
        requestInit: {
          headers: { Authorization: "Bearer test-mcp-secret-token" },
        },
      })
    );
    const invalidParamRes = await client.callTool({
      name: "create_inventory_adjustment",
      arguments: {
        productId: "prod-1",
        adjustmentType: "add",
        quantity: -5,
        reason: "Negative test",
        confirmed: true,
        actorUserId: "user-1",
      },
    });
    assert.equal(Boolean(invalidParamRes.isError), true);
    await client.close();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevConvexUrl) process.env.CONVEX_URL = prevConvexUrl;
    if (prevAuthToken) process.env.MCP_AUTH_TOKEN = prevAuthToken;
    else delete process.env.MCP_AUTH_TOKEN;
  }
});

test("Password scrypt hashing and HMAC Bearer token signing reject tampering", async () => {
  const hash = await hashPassword("SuperSecret123!");
  assert.equal(await verifyPassword("SuperSecret123!", hash), true);
  assert.equal(await verifyPassword("WrongPass", hash), false);

  const token = signSessionToken({
    _id: "u123",
    name: "Owner",
    email: "owner@store.ph",
    role: "SUPERADMIN",
    status: "active",
  });
  const payload = verifySessionToken(token);
  assert.equal(payload?.userId, "u123");
  assert.equal(payload?.role, "SUPERADMIN");

  const tampered = token.slice(0, -4) + "aaaa";
  assert.equal(verifySessionToken(tampered), null);
});
