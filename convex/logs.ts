import { queryGeneric as query } from "convex/server";
import { internalMutation } from "./_generated/server";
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

// Move old activity entries into the shared archive ledger in bounded batches.
// Keeping the original record in snapshotJson preserves the full audit details.
export const archiveExpiredActivityLogs = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const expiredLogs = await ctx.db
      .query("activityLogs")
      .withIndex("by_createdAt", (q) => q.lt("createdAt", cutoff))
      .take(200);
    const archivedAt = Date.now();

    for (const log of expiredLogs) {
      await ctx.db.insert("archivedRecords", {
        originalCollection: "activityLogs",
        originalId: String(log._id),
        recordTitle: `${log.action} — ${log.affectedRecord}`,
        snapshotJson: JSON.stringify(log),
        archivedByUserId: "system",
        archivedByName: "System · 30-day retention",
        archivedAt,
      });
      await ctx.db.delete(log._id);
    }

    return { archivedCount: expiredLogs.length };
  },
});
