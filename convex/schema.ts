import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    name: v.string(),
    email: v.string(),
    passwordHash: v.string(),
    role: v.union(v.literal("SUPERADMIN"), v.literal("ADMIN")),
    status: v.union(v.literal("active"), v.literal("disabled")),
    privacyPolicyVersion: v.optional(v.string()),
    privacyAcknowledgedAt: v.optional(v.number()),
    termsVersion: v.optional(v.string()),
    termsAcceptedAt: v.optional(v.number()),
    analyticsConsent: v.optional(v.union(v.literal("accepted"), v.literal("declined"), v.literal("not_selected"))),
    analyticsConsentAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_email", ["email"]),

  userDevices: defineTable({
    userId: v.string(),
    deviceName: v.string(),
    ipAddress: v.string(),
    firstSeenAt: v.number(),
    lastSeenAt: v.number(),
    loginCount: v.number(),
  }).index("by_userId", ["userId"]),

  loginThrottles: defineTable({
    scope: v.union(v.literal("ip"), v.literal("login")),
    keyHash: v.string(),
    attempts: v.number(),
    windowStartedAt: v.number(),
    lockedUntil: v.optional(v.number()),
    updatedAt: v.number(),
  }).index("by_key", ["keyHash"]),

  categories: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_name", ["name"]),

  products: defineTable({
    name: v.string(),
    sku: v.string(),
    categoryName: v.string(),
    quantity: v.number(),
    minStockLevel: v.number(),
    costPrice: v.number(),
    sellingPrice: v.number(),
    unit: v.string(),
    supplier: v.optional(v.string()),
    expirationDate: v.optional(v.string()),
    status: v.union(v.literal("active"), v.literal("archived")),
    archivedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_sku", ["sku"])
    .index("by_status", ["status"])
    .index("by_archivedAt", ["archivedAt"])
    .index("by_category", ["categoryName"]),

  sales: defineTable({
    saleNumber: v.string(),
    totalAmount: v.number(),
    itemCount: v.number(),
    paymentMethod: v.string(),
    customerNote: v.optional(v.string()),
    recordedByUserId: v.string(),
    recordedByName: v.string(),
    createdAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_archivedAt", ["archivedAt"]),

  saleItems: defineTable({
    saleId: v.id("sales"),
    productId: v.id("products"),
    productName: v.string(),
    sku: v.string(),
    quantity: v.number(),
    unitPrice: v.number(),
    subtotal: v.number(),
    createdAt: v.number(),
  })
    .index("by_saleId", ["saleId"])
    .index("by_productId", ["productId"]),

  expenses: defineTable({
    title: v.string(),
    category: v.string(),
    amount: v.number(),
    expenseDate: v.string(),
    notes: v.optional(v.string()),
    recordedByUserId: v.string(),
    recordedByName: v.string(),
    createdAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_expenseDate", ["expenseDate"])
    .index("by_archivedAt", ["archivedAt"]),

  investments: defineTable({
    investorOrSource: v.string(),
    amount: v.number(),
    description: v.string(),
    investmentDate: v.string(),
    recordedByUserId: v.string(),
    recordedByName: v.string(),
    createdAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_investmentDate", ["investmentDate"])
    .index("by_archivedAt", ["archivedAt"]),

  inventoryAdjustments: defineTable({
    productId: v.id("products"),
    productName: v.string(),
    sku: v.string(),
    adjustmentType: v.union(v.literal("add"), v.literal("subtract"), v.literal("set")),
    quantityDelta: v.number(),
    previousQuantity: v.number(),
    newQuantity: v.number(),
    reason: v.string(),
    source: v.union(v.literal("manual"), v.literal("ai_mcp")),
    performedByUserId: v.string(),
    performedByName: v.string(),
    createdAt: v.number(),
  })
    .index("by_productId", ["productId"])
    .index("by_createdAt", ["createdAt"]),

  activityLogs: defineTable({
    userId: v.string(),
    userName: v.string(),
    userRole: v.string(),
    action: v.string(),
    affectedRecord: v.string(),
    recordType: v.string(),
    isAiTriggered: v.boolean(),
    details: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),

  analyticsEvents: defineTable({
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
    createdAt: v.number(),
  })
    .index("by_subjectKey_createdAt", ["subjectKey", "createdAt"])
    .index("by_eventKey", ["eventKey"]),

  archivedRecords: defineTable({
    originalCollection: v.string(),
    originalId: v.string(),
    recordTitle: v.string(),
    snapshotJson: v.string(),
    archivedByUserId: v.string(),
    archivedByName: v.string(),
    archivedAt: v.number(),
  }).index("by_archivedAt", ["archivedAt"]),
});
