import { queryGeneric as query } from "convex/server";
import { v } from "convex/values";

export const listActivityLogs = query({
  args: {
    aiOnly: v.optional(v.boolean()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const logs = await ctx.db.query("activityLogs").collect();
    const filtered = logs
      .filter((l) => (args.aiOnly ? l.isAiTriggered : true))
      .sort((a, b) => b.createdAt - a.createdAt);
    return filtered.slice(0, args.limit ?? 150);
  },
});

export const listArchivedRecords = query({
  args: {},
  handler: async (ctx) => {
    const [archivedProducts, archiveEntries] = await Promise.all([
      ctx.db
        .query("products")
        .withIndex("by_status", (q) => q.eq("status", "archived"))
        .collect(),
      ctx.db.query("archivedRecords").collect(),
    ]);
    return {
      archivedProducts: archivedProducts.sort((a, b) => b.updatedAt - a.updatedAt),
      archiveEntries: archiveEntries.sort((a, b) => b.archivedAt - a.archivedAt),
    };
  },
});
