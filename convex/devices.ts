import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

export const listForUser = query({
  args: { ...serverSecretArg, userId: v.string() },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const devices = await ctx.db
      .query("userDevices")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    return devices.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  },
});

export const registerLogin = mutation({
  args: {
    ...serverSecretArg,
    userId: v.string(),
    deviceName: v.string(),
    ipAddress: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const devices = await ctx.db
      .query("userDevices")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    const existing = devices.find(
      (device) => device.deviceName === args.deviceName && device.ipAddress === args.ipAddress
    );
    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        lastSeenAt: now,
        loginCount: existing.loginCount + 1,
      });
      return existing._id;
    }

    return await ctx.db.insert("userDevices", {
      userId: args.userId,
      deviceName: args.deviceName,
      ipAddress: args.ipAddress,
      firstSeenAt: now,
      lastSeenAt: now,
      loginCount: 1,
    });
  },
});
