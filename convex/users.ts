import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

export const countUsers = query({
  args: { ...serverSecretArg },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const all = await ctx.db.query("users").collect();
    return { count: all.length };
  },
});

export const getByEmail = query({
  args: { ...serverSecretArg, email: v.string() },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const normalized = args.email.trim().toLowerCase();
    return await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .first();
  },
});

export const getLoginContext = query({
  args: { ...serverSecretArg, email: v.string(), clientKey: v.string() },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const normalizedEmail = args.email.trim().toLowerCase();
    const [user, throttle] = await Promise.all([
      ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", normalizedEmail)).first(),
      ctx.db.query("loginThrottles").withIndex("by_key", (q) => q.eq("keyHash", `ip:${args.clientKey}`)).first(),
    ]);
    const lockedUntil = throttle?.lockedUntil ?? 0;
    return {
      user,
      lockedUntil: lockedUntil > Date.now() ? lockedUntil : null,
    };
  },
});

export const completeLogin = mutation({
  args: {
    ...serverSecretArg,
    userId: v.id("users"),
    clientKey: v.string(),
    deviceName: v.string(),
    ipAddress: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const throttle = await ctx.db.query("loginThrottles")
      .withIndex("by_key", (q) => q.eq("keyHash", `ip:${args.clientKey}`))
      .first();
    if (throttle?.lockedUntil && throttle.lockedUntil > Date.now()) {
      return { ok: false as const, lockedUntil: throttle.lockedUntil };
    }

    const user = await ctx.db.get(args.userId);
    if (!user || user.status !== "active") return { ok: false as const, lockedUntil: null };

    const devices = await ctx.db.query("userDevices")
      .withIndex("by_userId", (q) => q.eq("userId", String(args.userId)))
      .collect();
    const existing = devices.find((device) =>
      device.deviceName === args.deviceName && device.ipAddress === args.ipAddress
    );
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { lastSeenAt: now, loginCount: existing.loginCount + 1 });
    } else {
      await ctx.db.insert("userDevices", {
        userId: String(args.userId),
        deviceName: args.deviceName,
        ipAddress: args.ipAddress,
        firstSeenAt: now,
        lastSeenAt: now,
        loginCount: 1,
      });
    }
    if (throttle) await ctx.db.delete(throttle._id);
    return { ok: true as const, lockedUntil: null };
  },
});

export const getById = query({
  args: { ...serverSecretArg, userId: v.id("users") },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const user = await ctx.db.get(args.userId);
    if (!user) return null;
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return safeUser;
  },
});

export const listUsers = query({
  args: { ...serverSecretArg },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const users = await ctx.db.query("users").collect();
    return users
      .map(({ passwordHash: _passwordHash, ...safe }) => safe)
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const createInitialSuperadmin = mutation({
  args: {
    ...serverSecretArg,
    name: v.string(),
    email: v.string(),
    passwordHash: v.string(),
    privacyPolicyVersion: v.string(),
    privacyAccepted: v.boolean(),
    termsVersion: v.string(),
    termsAccepted: v.boolean(),
    analyticsConsent: v.union(v.literal("accepted"), v.literal("declined"), v.literal("not_selected")),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (!args.privacyAccepted || !args.termsAccepted) {
      throw new Error("Privacy Policy and Terms acceptance are required to create the account.");
    }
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
      privacyPolicyVersion: args.privacyPolicyVersion,
      privacyAcknowledgedAt: now,
      termsVersion: args.termsVersion,
      termsAcceptedAt: now,
      analyticsConsent: args.analyticsConsent,
      analyticsConsentAt: args.analyticsConsent === "not_selected" ? undefined : now,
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
      analyticsConsent: args.analyticsConsent,
      createdAt: now,
      updatedAt: now,
    };
  },
});

export const getAnalyticsConsent = query({
  args: { ...serverSecretArg, userId: v.id("users") },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User account not found.");
    return {
      preference: user.analyticsConsent ?? "not_selected",
      updatedAt: user.analyticsConsentAt ?? null,
    };
  },
});

export const setAnalyticsConsent = mutation({
  args: {
    ...serverSecretArg,
    userId: v.id("users"),
    preference: v.union(v.literal("accepted"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User account not found.");
    const now = Date.now();
    await ctx.db.patch(args.userId, {
      analyticsConsent: args.preference,
      analyticsConsentAt: now,
      updatedAt: now,
    });
    return { preference: args.preference, updatedAt: now };
  },
});

export const createAccount = mutation({
  args: {
    ...serverSecretArg,
    name: v.string(),
    email: v.string(),
    passwordHash: v.string(),
    role: v.union(v.literal("SUPERADMIN"), v.literal("ADMIN")),
    privacyPolicyVersion: v.string(),
    privacyAccepted: v.boolean(),
    termsVersion: v.string(),
    termsAccepted: v.boolean(),
    analyticsConsent: v.union(v.literal("accepted"), v.literal("declined"), v.literal("not_selected")),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (args.actorRole !== "SUPERADMIN") {
      throw new Error("Forbidden: Only SUPERADMIN accounts can create administrator accounts.");
    }
    if (!args.privacyAccepted || !args.termsAccepted) {
      throw new Error("Privacy Policy and Terms acceptance are required to create the account.");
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
      privacyPolicyVersion: args.privacyPolicyVersion,
      privacyAcknowledgedAt: now,
      termsVersion: args.termsVersion,
      termsAcceptedAt: now,
      analyticsConsent: args.analyticsConsent,
      analyticsConsentAt: args.analyticsConsent === "not_selected" ? undefined : now,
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
      analyticsConsent: args.analyticsConsent,
      createdAt: now,
      updatedAt: now,
    };
  },
});

export const updateAccountStatus = mutation({
  args: {
    ...serverSecretArg,
    targetUserId: v.id("users"),
    status: v.union(v.literal("active"), v.literal("disabled")),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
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

const loginLockDurationMs = 60 * 60 * 1000;
const loginAttemptWindowMs = 15 * 60 * 1000;

export const checkLoginLock = query({
  args: {
    ...serverSecretArg,
    clientKey: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const loginThrottle = await ctx.db
      .query("loginThrottles")
      .withIndex("by_key", (q) => q.eq("keyHash", `ip:${args.clientKey}`))
      .first();
    const lockedUntil = loginThrottle?.lockedUntil ?? 0;
    return lockedUntil > Date.now() ? { lockedUntil } : { lockedUntil: null };
  },
});

export const recordLoginFailure = mutation({
  args: {
    ...serverSecretArg,
    clientKey: v.string(),
    submittedEmail: v.string(),
    ipAddress: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const now = Date.now();
    const keyHash = `ip:${args.clientKey}`;
    const existing = await ctx.db
      .query("loginThrottles")
      .withIndex("by_key", (q) => q.eq("keyHash", keyHash))
      .first();

    if (existing?.lockedUntil && existing.lockedUntil > now) {
      return { lockedUntil: existing.lockedUntil };
    }

    const withinWindow = existing && now - existing.windowStartedAt < loginAttemptWindowMs;
    const attempts = withinWindow ? existing.attempts + 1 : 1;
    const windowStartedAt = withinWindow ? existing.windowStartedAt : now;
    const lockedUntil = attempts >= 3 ? now + loginLockDurationMs : undefined;
    const value = { attempts, windowStartedAt, lockedUntil, updatedAt: now };
    if (existing) await ctx.db.patch(existing._id, value);
    else await ctx.db.insert("loginThrottles", { scope: "ip", keyHash, ...value });

    if (lockedUntil) {
      await ctx.db.insert("activityLogs", {
        userId: "system",
        userName: "Login Security",
        userRole: "SYSTEM",
        action: "Login blocked after 3 failed attempts (1-hour lockout)",
        affectedRecord: args.submittedEmail.slice(0, 254),
        recordType: "security",
        isAiTriggered: false,
        details: `Source IP: ${args.ipAddress.slice(0, 100)} · Locked until ${new Date(lockedUntil).toISOString()}`,
        createdAt: now,
      });
    }

    return { lockedUntil: lockedUntil ?? null };
  },
});

export const clearLoginFailures = mutation({
  args: {
    ...serverSecretArg,
    clientKey: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const existing = await ctx.db
      .query("loginThrottles")
      .withIndex("by_key", (q) => q.eq("keyHash", `ip:${args.clientKey}`))
      .first();
    if (existing) await ctx.db.delete(existing._id);
    return { success: true };
  },
});
