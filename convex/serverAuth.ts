import { v } from "convex/values";

export const serverSecretArg = { serverSecret: v.string() };

export function assertServerSecret(serverSecret: string): void {
  const expected = (process.env.CINI_FIX_SERVER_SECRET || "").trim();
  if (!expected || serverSecret !== expected) {
    throw new Error("Unauthorized backend request.");
  }
}
