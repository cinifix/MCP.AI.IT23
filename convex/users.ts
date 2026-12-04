import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";

export const countUsers = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("users").collect();
    return { count: all.length };
  },
});

export const getByEmail = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const normalized = args.email.trim().toLowerCase();
    return await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .first();
  },
});

export const getById = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) return null;
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return safeUser;
  },
});

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    return users
      .map(({ passwordHash: _passwordHash, ...safe }) => safe)
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const createInitialSuperadmin = mutation({
  args: {
    name: v.string(),
    email: v.string(),
    passwordHash: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("users").first();
    if (existing) {
      throw new Error("Initial Superadmin account has already been claimed.");
    }
    const now = Date.now();
    const normalizedEmail = args.email.trim().toLowerCase();
    const userId = await ctx.db.insert("users", {
      name: args.name.trim(),
      email: normalizedEmail,
      passwordHash: args.passwordHash,
      role: "SUPERADMIN",
      status: "active",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: String(userId),
      userName: args.name.trim(),
      userRole: "SUPERADMIN",
      action: "Claimed initial Superadmin workspace account",
      affectedRecord: normalizedEmail,
      recordType: "user",
      isAiTriggered: false,
      createdAt: now,
    });

    return {
      _id: userId,
      name: args.name.trim(),
      email: normalizedEmail,
      role: "SUPERADMIN" as const,
      status: "active" as const,
      createdAt: now,
      updatedAt: now,
    };
  },
});

export const createAccount = mutation({
  args: {
    name: v.string(),
    email: v.string(),
    passwordHash: v.string(),
    role: v.union(v.literal("SUPERADMIN"), v.literal("ADMIN")),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.actorRole !== "SUPERADMIN") {
      throw new Error("Forbidden: Only SUPERADMIN accounts can create administrator accounts.");
    }
    const normalizedEmail = args.email.trim().toLowerCase();
    const duplicate = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .first();
    if (duplicate) {
      throw new Error(`An account with email ${normalizedEmail} already exists.`);
    }
    const now = Date.now();
    const userId = await ctx.db.insert("users", {
      name: args.name.trim(),
      email: normalizedEmail,
      passwordHash: args.passwordHash,
      role: args.role,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: `Created ${args.role} account`,
      affectedRecord: normalizedEmail,
      recordType: "user",
      isAiTriggered: false,
      createdAt: now,
    });

    return {
      _id: userId,
      name: args.name.trim(),
      email: normalizedEmail,
      role: args.role,
      status: "active" as const,
      createdAt: now,
      updatedAt: now,
    };
  },
});

export const updateAccountStatus = mutation({
  args: {
    targetUserId: v.id("users"),
    status: v.union(v.literal("active"), v.literal("disabled")),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.actorRole !== "SUPERADMIN") {
      throw new Error("Forbidden: Only SUPERADMIN accounts can update user status.");
    }
    if (String(args.targetUserId) === args.actorUserId && args.status === "disabled") {
      throw new Error("You cannot disable your own active Superadmin session.");
    }
    const target = await ctx.db.get(args.targetUserId);
    if (!target) {
      throw new Error("Target user account not found.");
    }
    const now = Date.now();
    await ctx.db.patch(args.targetUserId, {
      status: args.status,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: `Updated account status to ${args.status}`,
      affectedRecord: target.email,
      recordType: "user",
      isAiTriggered: false,
      createdAt: now,
    });

    return { success: true };
  },
});
