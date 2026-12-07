import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

export const list = query({
  args: { ...serverSecretArg },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const investments = await ctx.db.query("investments").collect();
    const sorted = investments.sort((a, b) => b.createdAt - a.createdAt);
    const totalInvestments = sorted.reduce((sum, i) => sum + i.amount, 0);
    return {
      investments: sorted,
      activeInvestments: sorted.filter((investment) => investment.archivedAt === undefined),
      totalInvestments,
    };
  },
});

export const update = mutation({
  args: {
    ...serverSecretArg,
    investmentId: v.id("investments"),
    investorOrSource: v.string(),
    amount: v.number(),
    description: v.string(),
    investmentDate: v.string(),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const investment = await ctx.db.get(args.investmentId);
    if (!investment) throw new Error("Investment not found.");
    if (investment.archivedAt !== undefined) throw new Error("Archived investments cannot be edited.");
    if (!Number.isFinite(args.amount) || args.amount <= 0) {
      throw new Error("Investment amount must be greater than zero.");
    }

    const updates = {
      investorOrSource: args.investorOrSource.trim(),
      amount: Math.round(args.amount * 100) / 100,
      description: args.description.trim(),
      investmentDate: args.investmentDate.trim(),
    };
    await ctx.db.patch(args.investmentId, updates);
    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: `Updated investment (PHP ${updates.amount.toFixed(2)})`,
      affectedRecord: updates.investorOrSource,
      recordType: "investment",
      isAiTriggered: false,
      createdAt: Date.now(),
    });
    return await ctx.db.get(args.investmentId);
  },
});

export const archive = mutation({
  args: {
    ...serverSecretArg,
    investmentId: v.id("investments"),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const investment = await ctx.db.get(args.investmentId);
    if (!investment) throw new Error("Investment not found.");
    if (investment.archivedAt !== undefined) throw new Error("Investment is already archived.");

    const now = Date.now();
    await ctx.db.patch(args.investmentId, { archivedAt: now });
    await ctx.db.insert("archivedRecords", {
      originalCollection: "investments",
      originalId: String(investment._id),
      recordTitle: `${investment.investorOrSource} (${investment.description})`,
      snapshotJson: JSON.stringify(investment),
      archivedByUserId: args.actorUserId,
      archivedByName: args.actorName,
      archivedAt: now,
    });
    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Archived investment",
      affectedRecord: investment.investorOrSource,
      recordType: "investment",
      isAiTriggered: false,
      createdAt: now,
    });
    return { success: true };
  },
});

export const create = mutation({
  args: {
    ...serverSecretArg,
    investorOrSource: v.string(),
    amount: v.number(),
    description: v.string(),
    investmentDate: v.string(),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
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
