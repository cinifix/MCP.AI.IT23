import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const expenses = await ctx.db.query("expenses").collect();
    const sorted = expenses.sort((a, b) => b.createdAt - a.createdAt);
    const totalExpenses = sorted.reduce((sum, e) => sum + e.amount, 0);

    const byCategoryMap = new Map<string, number>();
    for (const e of sorted) {
      byCategoryMap.set(e.category, (byCategoryMap.get(e.category) ?? 0) + e.amount);
    }
    const categoryBreakdown = Array.from(byCategoryMap.entries())
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);

    return {
      expenses: sorted,
      totalExpenses,
      categoryBreakdown,
    };
  },
});

export const create = mutation({
  args: {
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
