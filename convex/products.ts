import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

async function uniqueProductSku(
  ctx: MutationCtx,
  requestedSku: string,
  excludedProductId?: Id<"products">
): Promise<string> {
  const base = requestedSku.trim().toUpperCase();
  if (!base) throw new Error("A product SKU is required.");

  // Check active and archived products, case-insensitively, so archived SKUs
  // cannot be accidentally reused and duplicates cannot enter through the API.
  const products = await ctx.db.query("products").collect();
  const used = new Set(
    products
      .filter((product) => product._id !== excludedProductId)
      .map((product) => product.sku.trim().toUpperCase())
  );
  if (!used.has(base)) return base;

  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function isExpiringWithinDays(expirationDate: string | undefined, days: number): boolean {
  if (!expirationDate) return false;
  const target = new Date(expirationDate + "T23:59:59Z").getTime();
  if (Number.isNaN(target)) return false;
  const now = Date.now();
  const limit = now + days * 24 * 60 * 60 * 1000;
  return target <= limit;
}

function computeStockStatus(quantity: number, minStockLevel: number): "out_of_stock" | "low_stock" | "in_stock" {
  if (quantity <= 0) return "out_of_stock";
  if (quantity <= minStockLevel) return "low_stock";
  return "in_stock";
}

export const list = query({
  args: {
    ...serverSecretArg,
    searchQuery: v.optional(v.string()),
    category: v.optional(v.string()),
    stockStatus: v.optional(v.string()),
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const allProducts = await ctx.db.query("products").collect();
    const q = (args.searchQuery ?? "").trim().toLowerCase();
    const cat = (args.category ?? "").trim().toLowerCase();
    const statusFilter = (args.stockStatus ?? "all").trim().toLowerCase();

    const filtered = allProducts
      .filter((p) => (args.includeArchived ? true : p.status === "active"))
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
        );
      })
      .filter((p) => {
        if (!cat || cat === "all") return true;
        return p.categoryName.toLowerCase() === cat;
      })
      .map((p) => ({
        ...p,
        computedStatus: computeStockStatus(p.quantity, p.minStockLevel),
        isExpiringSoon: isExpiringWithinDays(p.expirationDate, 30),
      }))
      .filter((p) => {
        if (!statusFilter || statusFilter === "all") return true;
        if (statusFilter === "expiring_soon") return p.isExpiringSoon;
        if (statusFilter === "low_stock") return p.computedStatus === "low_stock" || p.computedStatus === "out_of_stock";
        return p.computedStatus === statusFilter;
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return filtered;
  },
});

export const listCategories = query({
  args: { ...serverSecretArg },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const categories = await ctx.db.query("categories").collect();
    return categories.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const getById = query({
  args: { ...serverSecretArg, productId: v.id("products") },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const product = await ctx.db.get(args.productId);
    if (!product) return null;

    const adjustments = await ctx.db
      .query("inventoryAdjustments")
      .withIndex("by_productId", (q) => q.eq("productId", args.productId))
      .collect();

    const saleItems = await ctx.db
      .query("saleItems")
      .withIndex("by_productId", (q) => q.eq("productId", args.productId))
      .collect();

    return {
      product: {
        ...product,
        computedStatus: computeStockStatus(product.quantity, product.minStockLevel),
        isExpiringSoon: isExpiringWithinDays(product.expirationDate, 30),
      },
      adjustments: adjustments.sort((a, b) => b.createdAt - a.createdAt),
      saleItems: saleItems.sort((a, b) => b.createdAt - a.createdAt).slice(0, 25),
    };
  },
});

export const create = mutation({
  args: {
    ...serverSecretArg,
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
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (args.quantity < 0 || args.minStockLevel < 0 || args.costPrice < 0 || args.sellingPrice < 0) {
      throw new Error("Quantities and prices must be zero or positive.");
    }
    const cleanSku = await uniqueProductSku(ctx, args.sku);

    const now = Date.now();
    const cleanCat = args.categoryName.trim();
    const existingCat = await ctx.db
      .query("categories")
      .withIndex("by_name", (q) => q.eq("name", cleanCat))
      .first();
    if (!existingCat) {
      await ctx.db.insert("categories", { name: cleanCat, createdAt: now });
    }

    const productId = await ctx.db.insert("products", {
      name: args.name.trim(),
      sku: cleanSku,
      categoryName: cleanCat,
      quantity: args.quantity,
      minStockLevel: args.minStockLevel,
      costPrice: args.costPrice,
      sellingPrice: args.sellingPrice,
      unit: args.unit.trim() || "unit",
      supplier: args.supplier?.trim() || undefined,
      expirationDate: args.expirationDate?.trim() || undefined,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });

    if (args.quantity > 0) {
      await ctx.db.insert("inventoryAdjustments", {
        productId,
        productName: args.name.trim(),
        sku: cleanSku,
        adjustmentType: "set",
        quantityDelta: args.quantity,
        previousQuantity: 0,
        newQuantity: args.quantity,
        reason: "Initial catalog stock",
        source: "manual",
        performedByUserId: args.actorUserId,
        performedByName: args.actorName,
        createdAt: now,
      });
    }

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Added product",
      affectedRecord: `${args.name.trim()} (${cleanSku})`,
      recordType: "product",
      isAiTriggered: false,
      createdAt: now,
    });

    return await ctx.db.get(productId);
  },
});

export const update = mutation({
  args: {
    ...serverSecretArg,
    productId: v.id("products"),
    name: v.string(),
    sku: v.string(),
    categoryName: v.string(),
    minStockLevel: v.number(),
    costPrice: v.number(),
    sellingPrice: v.number(),
    unit: v.string(),
    supplier: v.optional(v.string()),
    expirationDate: v.optional(v.string()),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const existing = await ctx.db.get(args.productId);
    if (!existing) {
      throw new Error("Product not found.");
    }
    if (args.minStockLevel < 0 || args.costPrice < 0 || args.sellingPrice < 0) {
      throw new Error("Stock threshold and prices cannot be negative.");
    }

    const cleanSku = await uniqueProductSku(ctx, args.sku, args.productId);

    const now = Date.now();
    const cleanCat = args.categoryName.trim();
    const existingCat = await ctx.db
      .query("categories")
      .withIndex("by_name", (q) => q.eq("name", cleanCat))
      .first();
    if (!existingCat) {
      await ctx.db.insert("categories", { name: cleanCat, createdAt: now });
    }

    await ctx.db.patch(args.productId, {
      name: args.name.trim(),
      sku: cleanSku,
      categoryName: cleanCat,
      minStockLevel: args.minStockLevel,
      costPrice: args.costPrice,
      sellingPrice: args.sellingPrice,
      unit: args.unit.trim() || "unit",
      supplier: args.supplier?.trim() || undefined,
      expirationDate: args.expirationDate?.trim() || undefined,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Updated product details",
      affectedRecord: `${args.name.trim()} (${cleanSku})`,
      recordType: "product",
      isAiTriggered: false,
      createdAt: now,
    });

    return await ctx.db.get(args.productId);
  },
});

export const archive = mutation({
  args: {
    ...serverSecretArg,
    productId: v.id("products"),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const product = await ctx.db.get(args.productId);
    if (!product) throw new Error("Product not found.");
    if (product.status === "archived") throw new Error("Product is already archived.");

    const now = Date.now();
    await ctx.db.patch(args.productId, { status: "archived", archivedAt: now, updatedAt: now });

    await ctx.db.insert("archivedRecords", {
      originalCollection: "products",
      originalId: String(product._id),
      recordTitle: `${product.name} (${product.sku})`,
      snapshotJson: JSON.stringify(product),
      archivedByUserId: args.actorUserId,
      archivedByName: args.actorName,
      archivedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Archived product",
      affectedRecord: `${product.name} (${product.sku})`,
      recordType: "product",
      isAiTriggered: false,
      createdAt: now,
    });

    return { success: true };
  },
});

export const restore = mutation({
  args: {
    ...serverSecretArg,
    productId: v.id("products"),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const product = await ctx.db.get(args.productId);
    if (!product) throw new Error("Product not found.");
    const now = Date.now();
    await ctx.db.patch(args.productId, { status: "active", archivedAt: undefined, updatedAt: now });
    const archivedEntries = await ctx.db.query("archivedRecords").collect();
    const archiveEntry = archivedEntries.find(
      (entry) => entry.originalCollection === "products" && entry.originalId === String(args.productId)
    );
    if (archiveEntry) await ctx.db.delete(archiveEntry._id);

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Restored product from archive",
      affectedRecord: `${product.name} (${product.sku})`,
      recordType: "product",
      isAiTriggered: false,
      createdAt: now,
    });

    return await ctx.db.get(args.productId);
  },
});

export const adjustInventory = mutation({
  args: {
    ...serverSecretArg,
    productId: v.id("products"),
    adjustmentType: v.union(v.literal("add"), v.literal("subtract"), v.literal("set")),
    quantity: v.number(),
    reason: v.string(),
    source: v.union(v.literal("manual"), v.literal("ai_mcp")),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (!Number.isFinite(args.quantity) || args.quantity < 0) {
      throw new Error("Adjustment quantity must be a non-negative number.");
    }
    if (args.adjustmentType !== "set" && args.quantity === 0) {
      throw new Error("Adjustment quantity for add/subtract must be greater than zero.");
    }
    const product = await ctx.db.get(args.productId);
    if (!product) {
      throw new Error("Product not found in database.");
    }
    if (product.status === "archived") {
      throw new Error(`Product "${product.name}" is archived and cannot be adjusted.`);
    }

    const previousQuantity = product.quantity;
    let newQuantity = previousQuantity;
    if (args.adjustmentType === "add") {
      newQuantity = previousQuantity + args.quantity;
    } else if (args.adjustmentType === "subtract") {
      newQuantity = previousQuantity - args.quantity;
    } else {
      newQuantity = args.quantity;
    }

    if (newQuantity < 0) {
      throw new Error(
        `Insufficient stock: "${product.name}" currently has ${previousQuantity} ${product.unit}(s), cannot subtract ${args.quantity}.`
      );
    }

    const now = Date.now();
    const quantityDelta = newQuantity - previousQuantity;

    await ctx.db.patch(args.productId, {
      quantity: newQuantity,
      updatedAt: now,
    });

    const adjustmentId = await ctx.db.insert("inventoryAdjustments", {
      productId: args.productId,
      productName: product.name,
      sku: product.sku,
      adjustmentType: args.adjustmentType,
      quantityDelta,
      previousQuantity,
      newQuantity,
      reason: args.reason.trim() || "Inventory adjustment",
      source: args.source,
      performedByUserId: args.actorUserId,
      performedByName: args.actorName,
      createdAt: now,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action:
        args.source === "ai_mcp"
          ? `AI MCP stock ${args.adjustmentType} (${quantityDelta >= 0 ? "+" : ""}${quantityDelta})`
          : `Manual stock ${args.adjustmentType} (${quantityDelta >= 0 ? "+" : ""}${quantityDelta})`,
      affectedRecord: `${product.name} (${product.sku})`,
      recordType: "inventory_adjustment",
      isAiTriggered: args.source === "ai_mcp",
      details: `${previousQuantity} -> ${newQuantity} units. Reason: ${args.reason.trim()}`,
      createdAt: now,
    });

    const updated = await ctx.db.get(args.productId);
    return {
      adjustmentId,
      product: updated,
      previousQuantity,
      newQuantity,
      quantityDelta,
    };
  },
});

export const getLowStock = query({
  args: {
    ...serverSecretArg,
    threshold: v.optional(v.number()),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const products = await ctx.db
      .query("products")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .collect();

    const cat = (args.category ?? "").trim().toLowerCase();

    return products
      .filter((p) => (!cat || cat === "all" ? true : p.categoryName.toLowerCase() === cat))
      .filter((p) => {
        const limit = args.threshold !== undefined ? args.threshold : p.minStockLevel;
        return p.quantity <= limit;
      })
      .map((p) => {
        const target = Math.max(p.minStockLevel * 2, p.minStockLevel + 15);
        return {
          _id: p._id,
          name: p.name,
          sku: p.sku,
          categoryName: p.categoryName,
          availableStock: p.quantity,
          minimumStockLevel: p.minStockLevel,
          recommendedRestockQuantity: Math.max(target - p.quantity, 10),
          unit: p.unit,
          costPrice: p.costPrice,
          sellingPrice: p.sellingPrice,
        };
      })
      .sort((a, b) => a.availableStock - b.availableStock);
  },
});

export const getExpiringSoon = query({
  args: {
    ...serverSecretArg,
    days: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const windowDays = args.days ?? 30;
    const products = await ctx.db
      .query("products")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .collect();

    return products
      .filter((p) => isExpiringWithinDays(p.expirationDate, windowDays))
      .map((p) => {
        const expMs = new Date((p.expirationDate ?? "") + "T23:59:59Z").getTime();
        const daysLeft = Math.ceil((expMs - Date.now()) / (1000 * 60 * 60 * 24));
        return {
          ...p,
          daysUntilExpiration: daysLeft,
          isExpired: daysLeft < 0,
        };
      })
      .sort((a, b) => a.daysUntilExpiration - b.daysUntilExpiration);
  },
});
