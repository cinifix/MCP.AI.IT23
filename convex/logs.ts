import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

export const listActivityLogs = query({
  args: {
    ...serverSecretArg,
    aiOnly: v.optional(v.boolean()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const logs = await ctx.db.query("activityLogs").collect();
    const filtered = logs
      .filter((l) => (args.aiOnly ? l.isAiTriggered : true))
      .sort((a, b) => b.createdAt - a.createdAt);
    return filtered.slice(0, args.limit ?? 150);
  },
});

export const listArchivedRecords = query({
  args: { ...serverSecretArg },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const [archivedProducts, archiveEntries, expenseRecords, investmentRecords] = await Promise.all([
      ctx.db
        .query("products")
        .withIndex("by_status", (q) => q.eq("status", "archived"))
        .collect(),
      ctx.db.query("archivedRecords").collect(),
      ctx.db.query("expenses").collect(),
      ctx.db.query("investments").collect(),
    ]);

    // Include legacy soft-archived financial rows even if they predate the archive ledger.
    const recordedArchiveKeys = new Set(
      archiveEntries.map((entry) => `${entry.originalCollection}:${entry.originalId}`)
    );
    const legacyFinancialEntries = [
      ...expenseRecords
        .filter((expense) => expense.archivedAt !== undefined)
        .filter((expense) => !recordedArchiveKeys.has(`expenses:${String(expense._id)}`))
        .map((expense) => ({
          _id: `legacy-expense:${String(expense._id)}`,
          originalCollection: "expenses",
          originalId: String(expense._id),
          recordTitle: `${expense.title} (${expense.category})`,
          snapshotJson: JSON.stringify(expense),
          archivedByUserId: expense.recordedByUserId,
          archivedByName: expense.recordedByName,
          archivedAt: expense.archivedAt!,
        })),
      ...investmentRecords
        .filter((investment) => investment.archivedAt !== undefined)
        .filter((investment) => !recordedArchiveKeys.has(`investments:${String(investment._id)}`))
        .map((investment) => ({
          _id: `legacy-investment:${String(investment._id)}`,
          originalCollection: "investments",
          originalId: String(investment._id),
          recordTitle: `${investment.investorOrSource} (${investment.description})`,
          snapshotJson: JSON.stringify(investment),
          archivedByUserId: investment.recordedByUserId,
          archivedByName: investment.recordedByName,
          archivedAt: investment.archivedAt!,
        })),
    ];

    return {
      archivedProducts: archivedProducts.sort((a, b) => b.updatedAt - a.updatedAt),
      archiveEntries: [...archiveEntries, ...legacyFinancialEntries].sort(
        (a, b) => b.archivedAt - a.archivedAt
      ),
    };
  },
});

export const restoreArchivedRecord = mutation({
  args: {
    ...serverSecretArg,
    originalCollection: v.union(
      v.literal("sales"),
      v.literal("expenses"),
      v.literal("investments"),
      v.literal("activityLogs")
    ),
    originalId: v.string(),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const ledgerRows = await ctx.db.query("archivedRecords").collect();
    const entry = ledgerRows.find(
      (row) => row.originalCollection === args.originalCollection && row.originalId === args.originalId
    );

    if (args.originalCollection === "activityLogs") {
      if (!entry) throw new Error("Archived activity log was not found.");
      let snapshot: Record<string, unknown>;
      try {
        snapshot = JSON.parse(entry.snapshotJson) as Record<string, unknown>;
      } catch {
        throw new Error("The archived activity log snapshot is invalid.");
      }
      if (
        typeof snapshot.userId !== "string" ||
        typeof snapshot.userName !== "string" ||
        typeof snapshot.userRole !== "string" ||
        typeof snapshot.action !== "string" ||
        typeof snapshot.affectedRecord !== "string" ||
        typeof snapshot.recordType !== "string" ||
        typeof snapshot.createdAt !== "number"
      ) {
        throw new Error("The archived activity log is missing required fields.");
      }
      await ctx.db.insert("activityLogs", {
        userId: snapshot.userId,
        userName: snapshot.userName,
        userRole: snapshot.userRole,
        action: snapshot.action,
        affectedRecord: snapshot.affectedRecord,
        recordType: snapshot.recordType,
        isAiTriggered: snapshot.isAiTriggered === true,
        details: typeof snapshot.details === "string" ? snapshot.details : undefined,
        createdAt: snapshot.createdAt,
      });
    } else if (args.originalCollection === "sales") {
      const id = ctx.db.normalizeId("sales", args.originalId);
      const record = id ? await ctx.db.get(id) : null;
      if (!record && !entry) throw new Error("Archived sale was not found.");
      if (record?.archivedAt !== undefined) await ctx.db.patch(id!, { archivedAt: undefined });
    } else if (args.originalCollection === "expenses") {
      const id = ctx.db.normalizeId("expenses", args.originalId);
      const record = id ? await ctx.db.get(id) : null;
      if (record) {
        // Treat an already-active row as a stale archive entry and clean it up.
        if (record.archivedAt !== undefined) await ctx.db.patch(id!, { archivedAt: undefined });
      } else if (entry) {
        // Recover the archived snapshot if the original row was removed or its ID
        // no longer resolves. This prevents an archive entry from becoming unrestorable.
        let snapshot: Record<string, unknown>;
        try {
          snapshot = JSON.parse(entry.snapshotJson) as Record<string, unknown>;
        } catch {
          throw new Error("The archived expense snapshot is invalid.");
        }
        if (
          typeof snapshot.title !== "string" ||
          typeof snapshot.category !== "string" ||
          typeof snapshot.amount !== "number" ||
          !Number.isFinite(snapshot.amount) ||
          typeof snapshot.expenseDate !== "string"
        ) {
          throw new Error("The archived expense snapshot is missing required fields.");
        }
        await ctx.db.insert("expenses", {
          title: snapshot.title,
          category: snapshot.category,
          amount: snapshot.amount,
          expenseDate: snapshot.expenseDate,
          notes: typeof snapshot.notes === "string" ? snapshot.notes : undefined,
          recordedByUserId: typeof snapshot.recordedByUserId === "string"
            ? snapshot.recordedByUserId
            : entry.archivedByUserId,
          recordedByName: typeof snapshot.recordedByName === "string"
            ? snapshot.recordedByName
            : entry.archivedByName,
          createdAt: typeof snapshot.createdAt === "number" ? snapshot.createdAt : entry.archivedAt,
        });
      } else {
        throw new Error("Archived expense was not found.");
      }
    } else if (args.originalCollection === "investments") {
      const id = ctx.db.normalizeId("investments", args.originalId);
      const record = id ? await ctx.db.get(id) : null;
      if (record) {
        if (record.archivedAt !== undefined) await ctx.db.patch(id!, { archivedAt: undefined });
      } else if (entry) {
        let snapshot: Record<string, unknown>;
        try {
          snapshot = JSON.parse(entry.snapshotJson) as Record<string, unknown>;
        } catch {
          throw new Error("The archived investment snapshot is invalid.");
        }
        if (
          typeof snapshot.investorOrSource !== "string" ||
          typeof snapshot.amount !== "number" ||
          !Number.isFinite(snapshot.amount) ||
          typeof snapshot.description !== "string" ||
          typeof snapshot.investmentDate !== "string"
        ) {
          throw new Error("The archived investment snapshot is missing required fields.");
        }
        await ctx.db.insert("investments", {
          investorOrSource: snapshot.investorOrSource,
          amount: snapshot.amount,
          description: snapshot.description,
          investmentDate: snapshot.investmentDate,
          recordedByUserId: typeof snapshot.recordedByUserId === "string"
            ? snapshot.recordedByUserId
            : entry.archivedByUserId,
          recordedByName: typeof snapshot.recordedByName === "string"
            ? snapshot.recordedByName
            : entry.archivedByName,
          createdAt: typeof snapshot.createdAt === "number" ? snapshot.createdAt : entry.archivedAt,
        });
      } else {
        throw new Error("Archived investment was not found.");
      }
    }

    if (entry) await ctx.db.delete(entry._id);
    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: `Restored ${args.originalCollection} from archive`,
      affectedRecord: entry?.recordTitle ?? args.originalId,
      recordType: "archive",
      isAiTriggered: false,
      createdAt: Date.now(),
    });
    return { success: true };
  },
});

// Retained for compatibility with any previously scheduled invocation. This
// cleanup is intentionally a no-op: archived records must never be auto-deleted.
export const purgeExpiredArchiveRecords = internalMutation({
  args: {},
  handler: async () => ({ purgedCount: 0 }),
});

// Keep activity log rows in their source table indefinitely as well.
export const archiveExpiredActivityLogs = internalMutation({
  args: {},
  handler: async () => ({ archivedCount: 0 }),
});