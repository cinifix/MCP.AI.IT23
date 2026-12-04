import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const investments = await ctx.db.query("investments").collect();
    const sorted = investments.sort((a, b) => b.createdAt - a.createdAt);
    const totalInvestments = sorted.reduce((sum, i) => sum + i.amount, 0);
    return {
      investments: sorted,
      totalInvestments,
    };
  },
});

export const create = mutation({
  args: {
    investorOrSource: v.string(),
    amount: v.number(),
    description: v.string(),
    investmentDate: v.string(),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    if (!Number.isFinite(args.amount) || args.amount <= 0) {
      throw new Error("Investment amount must be greater than zero.");
    }
    const now = Date.now();
    const investmentId = await ctx.db.insert("investments", {
      investorOrSource: args.investorOrSource.trim(),
      amount: Math.round(args.amount * 100) / 100,
      description: args.description.trim(),
      investmentDate: args.investmentDate.trim(),
      recordedByUserId: args.actorUserId,
      recordedByName: args.actorName,
      createdAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: `Recorded investment (PHP ${args.amount.toFixed(2)})`,
      affectedRecord: args.investorOrSource.trim(),
      recordType: "investment",
      isAiTriggered: false,
      createdAt: now,
    });

    return await ctx.db.get(investmentId);
  },
});
