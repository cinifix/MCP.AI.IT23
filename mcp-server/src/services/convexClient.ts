import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

export class ConvexConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConvexConfigError";
  }
}

export function getConvexUrl(): string {
  const url = (process.env.CONVEX_URL || "").trim();
  if (!url) {
    throw new ConvexConfigError(
      "CONVEX_URL is not configured. Set CONVEX_URL in your environment variables or Settings > Secrets."
    );
  }
  return url;
}

export function isConvexConfigured(): boolean {
  return Boolean((process.env.CONVEX_URL || "").trim());
}

export function createConvexClient(): ConvexHttpClient {
  const serverSecret = (process.env.CINI_FIX_SERVER_SECRET || "").trim();
  if (serverSecret.length < 32) {
    throw new ConvexConfigError(
      "CINI_FIX_SERVER_SECRET must be a unique, random secret of at least 32 characters in the MCP server and Convex deployment."
    );
  }
  const client = new ConvexHttpClient(getConvexUrl());
  const rawQuery = client.query.bind(client);
  const rawMutation = client.mutation.bind(client);
  (client as any).query = (reference: unknown, args: Record<string, unknown>) =>
    rawQuery(reference as any, { ...args, serverSecret } as any);
  (client as any).mutation = (reference: unknown, args: Record<string, unknown>) =>
    rawMutation(reference as any, { ...args, serverSecret } as any);
  return client;
}

export function formatConvexError(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Convex query/mutation failed.";
  if (raw.includes("Could not find public function")) {
    return "Convex Cloud URL is reachable, but the required functions in convex/ are not deployed to that Convex project yet. Deploy convex/ or verify CONVEX_URL.";
  }
  return raw;
}

export const convexRefs = {
  users: {
    countUsers: makeFunctionReference<"query">("users:countUsers"),
    getByEmail: makeFunctionReference<"query">("users:getByEmail"),
    getById: makeFunctionReference<"query">("users:getById"),
    listUsers: makeFunctionReference<"query">("users:listUsers"),
    createInitialSuperadmin: makeFunctionReference<"mutation">("users:createInitialSuperadmin"),
    createAccount: makeFunctionReference<"mutation">("users:createAccount"),
    updateAccountStatus: makeFunctionReference<"mutation">("users:updateAccountStatus"),
  },
  products: {
    list: makeFunctionReference<"query">("products:list"),
    listCategories: makeFunctionReference<"query">("products:listCategories"),
    getById: makeFunctionReference<"query">("products:getById"),
    create: makeFunctionReference<"mutation">("products:create"),
    update: makeFunctionReference<"mutation">("products:update"),
    archive: makeFunctionReference<"mutation">("products:archive"),
    restore: makeFunctionReference<"mutation">("products:restore"),
    adjustInventory: makeFunctionReference<"mutation">("products:adjustInventory"),
    getLowStock: makeFunctionReference<"query">("products:getLowStock"),
    getExpiringSoon: makeFunctionReference<"query">("products:getExpiringSoon"),
  },
  sales: {
    list: makeFunctionReference<"query">("sales:list"),
    getSummary: makeFunctionReference<"query">("sales:getSummary"),
    recordSale: makeFunctionReference<"mutation">("sales:recordSale"),
  },
  expenses: {
    list: makeFunctionReference<"query">("expenses:list"),
    create: makeFunctionReference<"mutation">("expenses:create"),
  },
  investments: {
    list: makeFunctionReference<"query">("investments:list"),
    create: makeFunctionReference<"mutation">("investments:create"),
  },
  dashboard: {
    getOverview: makeFunctionReference<"query">("dashboard:getOverview"),
  },
  logs: {
    listActivityLogs: makeFunctionReference<"query">("logs:listActivityLogs"),
    listArchivedRecords: makeFunctionReference<"query">("logs:listArchivedRecords"),
  },
  seed: {
    seedRetailCatalog: makeFunctionReference<"mutation">("seed:seedRetailCatalog"),
  },
};
