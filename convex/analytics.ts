import { mutationGeneric as mutation } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

export const recordEvent = mutation({
  args: {
    ...serverSecretArg,
    userId: v.id("users"),
    subjectKey: v.string(),
    eventName: v.union(
      v.literal("page_view"),
      v.literal("registration_success"),
      v.literal("login_success"),
      v.literal("navigation"),
      v.literal("feature_usage")
    ),
    route: v.string(),
    deviceCategory: v.union(v.literal("mobile"), v.literal("tablet"), v.literal("desktop")),
    browserCategory: v.union(v.literal("chromium"), v.literal("firefox"), v.literal("safari"), v.literal("other")),
    eventKey: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const user = await ctx.db.get(args.userId);
    if (!user || user.analyticsConsent !== "accepted") {
      return { recorded: false, reason: "consent_required" as const };
    }
    const priorEvent = await ctx.db
      .query("analyticsEvents")
      .withIndex("by_eventKey", (q) => q.eq("eventKey", args.eventKey))
      .first();
    if (priorEvent) return { recorded: false, reason: "duplicate" as const };

    await ctx.db.insert("analyticsEvents", {
      subjectKey: args.subjectKey,
      eventName: args.eventName,
      route: args.route,
      deviceCategory: args.deviceCategory,
      browserCategory: args.browserCategory,
      eventKey: args.eventKey,
      createdAt: Date.now(),
    });
    return { recorded: true };
  },
});
