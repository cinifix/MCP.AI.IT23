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
      "CINI_FIX_SERVER_SECRET must be a unique, random secret of at least 32 characters in the app server and Convex deployment."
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
  const raw = err instanceof Error ? err.message : "Unable to reach Convex deployment.";
  if (raw.includes("Could not find public function")) {
    return "Convex Cloud URL is reachable, but the functions in convex/ (e.g. users:countUsers) are not deployed to this Convex project yet. Run `npx convex dev` or `npx convex deploy` against your project, or verify CONVEX_URL points to the right deployment.";
  }
  return raw;
}

export const convexRefs = {
  users: {
    countUsers: makeFunctionReference<"query">("users:countUsers"),
    getByEmail: makeFunctionReference<"query">("users:getByEmail"),
    getLoginContext: makeFunctionReference<"query">("users:getLoginContext"),
    completeLogin: makeFunctionReference<"mutation">("users:completeLogin"),
    getById: makeFunctionReference<"query">("users:getById"),
    listUsers: makeFunctionReference<"query">("users:listUsers"),
    createInitialSuperadmin: makeFunctionReference<"mutation">("users:createInitialSuperadmin"),
    getAnalyticsConsent: makeFunctionReference<"query">("users:getAnalyticsConsent"),
    setAnalyticsConsent: makeFunctionReference<"mutation">("users:setAnalyticsConsent"),
    createAccount: makeFunctionReference<"mutation">("users:createAccount"),
    updateAccountStatus: makeFunctionReference<"mutation">("users:updateAccountStatus"),
    checkLoginLock: makeFunctionReference<"query">("users:checkLoginLock"),
    recordLoginFailure: makeFunctionReference<"mutation">("users:recordLoginFailure"),
    clearLoginFailures: makeFunctionReference<"mutation">("users:clearLoginFailures"),
  },
  analytics: {
    recordEvent: makeFunctionReference<"mutation">("analytics:recordEvent"),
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
    archive: makeFunctionReference<"mutation">("sales:archive"),
  },
  expenses: {
    list: makeFunctionReference<"query">("expenses:list"),
    create: makeFunctionReference<"mutation">("expenses:create"),
    update: makeFunctionReference<"mutation">("expenses:update"),
    archive: makeFunctionReference<"mutation">("expenses:archive"),
  },
  investments: {
    list: makeFunctionReference<"query">("investments:list"),
    create: makeFunctionReference<"mutation">("investments:create"),
    update: makeFunctionReference<"mutation">("investments:update"),
    archive: makeFunctionReference<"mutation">("investments:archive"),
  },
  devices: {
    listForUser: makeFunctionReference<"query">("devices:listForUser"),
    registerLogin: makeFunctionReference<"mutation">("devices:registerLogin"),
  },
  dashboard: {
    getOverview: makeFunctionReference<"query">("dashboard:getOverview"),
  },
  logs: {
    listActivityLogs: makeFunctionReference<"query">("logs:listActivityLogs"),
    listArchivedRecords: makeFunctionReference<"query">("logs:listArchivedRecords"),
    restoreArchivedRecord: makeFunctionReference<"mutation">("logs:restoreArchivedRecord"),
  },
  seed: {
    seedRetailCatalog: makeFunctionReference<"mutation">("seed:seedRetailCatalog"),
  },
};
