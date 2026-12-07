import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

export const list = query({
  args: { ...serverSecretArg },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const expenses = await ctx.db.query("expenses").collect();
    const sorted = expenses.sort((a, b) => b.createdAt - a.createdAt);
    const activeExpenses = sorted.filter((expense) => expense.archivedAt === undefined);
    const totalExpenses = activeExpenses.reduce((sum, expense) => sum + expense.amount, 0);

    const byCategoryMap = new Map<string, number>();
    for (const e of activeExpenses) {
      byCategoryMap.set(e.category, (byCategoryMap.get(e.category) ?? 0) + e.amount);
    }
    const categoryBreakdown = Array.from(byCategoryMap.entries())
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);

    return {
      expenses: sorted,
      activeExpenses,
      totalExpenses,
      categoryBreakdown,
    };
  },
});

export const update = mutation({
  args: {
    ...serverSecretArg,
    expenseId: v.id("expenses"),
    title: v.string(),
    category: v.string(),
    amount: v.number(),
    expenseDate: v.string(),
    notes: v.optional(v.string()),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const expense = await ctx.db.get(args.expenseId);
    if (!expense) throw new Error("Expense not found.");
    if (expense.archivedAt !== undefined) throw new Error("Archived expenses cannot be edited.");
    if (!Number.isFinite(args.amount) || args.amount <= 0) {
      throw new Error("Expense amount must be greater than zero.");
    }

    const updates = {
      title: args.title.trim(),
      category: args.category.trim(),
      amount: Math.round(args.amount * 100) / 100,
      expenseDate: args.expenseDate.trim(),
      notes: args.notes?.trim() || undefined,
    };
    await ctx.db.patch(args.expenseId, updates);
    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: `Updated expense (PHP ${updates.amount.toFixed(2)})`,
      affectedRecord: updates.title,
      recordType: "expense",
      isAiTriggered: false,
      createdAt: Date.now(),
    });
    return await ctx.db.get(args.expenseId);
  },
});

export const archive = mutation({
  args: {
    ...serverSecretArg,
    expenseId: v.id("expenses"),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const expense = await ctx.db.get(args.expenseId);
    if (!expense) throw new Error("Expense not found.");
    if (expense.archivedAt !== undefined) throw new Error("Expense is already archived.");

    const now = Date.now();
    await ctx.db.patch(args.expenseId, { archivedAt: now });
    await ctx.db.insert("archivedRecords", {
      originalCollection: "expenses",
      originalId: String(expense._id),
      recordTitle: `${expense.title} (${expense.category})`,
      snapshotJson: JSON.stringify(expense),
      archivedByUserId: args.actorUserId,
      archivedByName: args.actorName,
      archivedAt: now,
    });
    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Archived expense",
      affectedRecord: expense.title,
      recordType: "expense",
      isAiTriggered: false,
      createdAt: now,
    });
    return { success: true };
  },
});

export const create = mutation({
  args: {
    ...serverSecretArg,
    title: v.string(),
    category: v.string(),
    amount: v.number(),
    expenseDate: v.string(),
    notes: v.optional(v.string()),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (!Number.isFinite(args.amount) || args.amount <= 0) {
      throw new Error("Expense amount must be greater than zero.");
    }
    const now = Date.now();
    const expenseId = await ctx.db.insert("expenses", {
      title: args.title.trim(),
      category: args.category.trim(),
      amount: Math.round(args.amount * 100) / 100,
      expenseDate: args.expenseDate.trim(),
      notes: args.notes?.trim() || undefined,
      recordedByUserId: args.actorUserId,
      recordedByName: args.actorName,
      createdAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: `Recorded expense (PHP ${args.amount.toFixed(2)})`,
      affectedRecord: args.title.trim(),
      recordType: "expense",
      isAiTriggered: false,
      createdAt: now,
    });

    return await ctx.db.get(expenseId);
  },
});
