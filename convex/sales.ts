import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

function resolveRange(period?: string, startDate?: string, endDate?: string): { startMs: number; endMs: number } {
  const now = Date.now();
  const endDefault = now + 24 * 60 * 60 * 1000;
  if (startDate || endDate) {
    const s = startDate ? new Date(startDate + "T00:00:00Z").getTime() : 0;
    const e = endDate ? new Date(endDate + "T23:59:59Z").getTime() : endDefault;
    return { startMs: Number.isNaN(s) ? 0 : s, endMs: Number.isNaN(e) ? endDefault : e };
  }
  const dayMs = 24 * 60 * 60 * 1000;
  switch ((period ?? "monthly").toLowerCase()) {
    case "daily":
    case "today": {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      return { startMs: startOfDay.getTime(), endMs: endDefault };
    }
    case "weekly":
      return { startMs: now - 7 * dayMs, endMs: endDefault };
    case "monthly":
      return { startMs: now - 30 * dayMs, endMs: endDefault };
    case "all":
    default:
      return { startMs: 0, endMs: endDefault };
  }
}

export const list = query({
  args: {
    ...serverSecretArg,
    period: v.optional(v.string()),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const { startMs, endMs } = resolveRange(args.period ?? "all", args.startDate, args.endDate);
    const sales = await ctx.db.query("sales").collect();
    const filtered = sales
      .filter((s) => s.createdAt >= startMs && s.createdAt <= endMs)
      .sort((a, b) => b.createdAt - a.createdAt);

    const allItems = await ctx.db.query("saleItems").collect();
    const itemsBySale = new Map<string, typeof allItems>();
    for (const item of allItems) {
      const key = String(item.saleId);
      const bucket = itemsBySale.get(key) ?? [];
      bucket.push(item);
      itemsBySale.set(key, bucket);
    }

    const withItems = filtered.map((sale) => ({
      ...sale,
      items: itemsBySale.get(String(sale._id)) ?? [],
    }));
    return {
      sales: withItems,
      activeSales: withItems.filter((sale) => sale.archivedAt === undefined),
    };
  },
});

export const getSummary = query({
  args: {
    ...serverSecretArg,
    period: v.optional(v.string()),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const period = args.period ?? "monthly";
    const { startMs, endMs } = resolveRange(period, args.startDate, args.endDate);
    const sales = (await ctx.db.query("sales").collect()).filter(
      (s) =>
        s.archivedAt === undefined &&
        s.createdAt >= startMs &&
        s.createdAt <= endMs
    );
    const saleIdSet = new Set(sales.map((s) => String(s._id)));
    const items = (await ctx.db.query("saleItems").collect()).filter((item) =>
      saleIdSet.has(String(item.saleId))
    );

    const totalSales = sales.reduce((sum, s) => sum + s.totalAmount, 0);
    const transactionCount = sales.length;
    const itemsSold = items.reduce((sum, i) => sum + i.quantity, 0);

    const productAgg = new Map<
      string,
      { productId: string; productName: string; sku: string; unitsSold: number; revenue: number }
    >();
    for (const item of items) {
      const key = String(item.productId);
      const curr = productAgg.get(key) ?? {
        productId: key,
        productName: item.productName,
        sku: item.sku,
        unitsSold: 0,
        revenue: 0,
      };
      curr.unitsSold += item.quantity;
      curr.revenue += item.subtotal;
      productAgg.set(key, curr);
    }

    const bestSellingProducts = Array.from(productAgg.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const dailyMap = new Map<string, { date: string; totalSales: number; transactions: number }>();
    for (const s of sales) {
      const dateKey = new Date(s.createdAt).toISOString().slice(0, 10);
      const entry = dailyMap.get(dateKey) ?? { date: dateKey, totalSales: 0, transactions: 0 };
      entry.totalSales += s.totalAmount;
      entry.transactions += 1;
      dailyMap.set(dateKey, entry);
    }

    const salesBreakdown = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    return {
      period,
      totalSales,
      transactionCount,
      itemsSold,
      averageOrderValue: transactionCount > 0 ? Math.round((totalSales / transactionCount) * 100) / 100 : 0,
      bestSellingProducts,
      salesBreakdown,
    };
  },
});

export const recordSale = mutation({
  args: {
    ...serverSecretArg,
    items: v.array(
      v.object({
        productId: v.id("products"),
        quantity: v.number(),
      })
    ),
    paymentMethod: v.string(),
    customerNote: v.optional(v.string()),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (args.items.length === 0) {
      throw new Error("A sale must contain at least one product.");
    }

    const resolvedItems: Array<{
      productId: typeof args.items[number]["productId"];
      productName: string;
      sku: string;
      quantity: number;
      currentStock: number;
      unitPrice: number;
      subtotal: number;
    }> = [];

    // Aggregate quantities per product so duplicate line items cannot bypass stock checks
    const requestedTotals = new Map<string, number>();
    for (const line of args.items) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw new Error("Each sale line item quantity must be a positive whole number.");
      }
      const key = String(line.productId);
      requestedTotals.set(key, (requestedTotals.get(key) ?? 0) + line.quantity);
    }

    for (const line of args.items) {
      const product = await ctx.db.get(line.productId);
      if (!product) {
        throw new Error("Selected product no longer exists.");
      }
      if (product.status === "archived") {
        throw new Error(`Product "${product.name}" is archived and cannot be sold.`);
      }
      const totalNeeded = requestedTotals.get(String(line.productId)) ?? line.quantity;
      if (product.quantity < totalNeeded) {
        throw new Error(
          `Insufficient stock for "${product.name}": ${product.quantity} available, ${totalNeeded} requested.`
        );
      }
      const subtotal = Math.round(product.sellingPrice * line.quantity * 100) / 100;
      resolvedItems.push({
        productId: line.productId,
        productName: product.name,
        sku: product.sku,
        quantity: line.quantity,
        currentStock: product.quantity,
        unitPrice: product.sellingPrice,
        subtotal,
      });
    }

    const now = Date.now();
    const totalAmount = Math.round(resolvedItems.reduce((sum, i) => sum + i.subtotal, 0) * 100) / 100;
    const itemCount = resolvedItems.reduce((sum, i) => sum + i.quantity, 0);
    const saleNumber = `SL-${new Date(now).toISOString().slice(0, 10).replace(/-/g, "")}-${String(now).slice(-4)}`;

    const saleId = await ctx.db.insert("sales", {
      saleNumber,
      totalAmount,
      itemCount,
      paymentMethod: args.paymentMethod.trim() || "cash",
      customerNote: args.customerNote?.trim() || undefined,
      recordedByUserId: args.actorUserId,
      recordedByName: args.actorName,
      createdAt: now,
    });

    // Deduct stock per distinct product
    const deducted = new Map<string, number>();
    for (const item of resolvedItems) {
      await ctx.db.insert("saleItems", {
        saleId,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal,
        createdAt: now,
      });

      const pid = String(item.productId);
      deducted.set(pid, (deducted.get(pid) ?? 0) + item.quantity);
    }

    for (const [pid, qtySold] of deducted.entries()) {
      const sample = resolvedItems.find((i) => String(i.productId) === pid)!;
      const newQty = sample.currentStock - qtySold;
      await ctx.db.patch(sample.productId, {
        quantity: newQty,
        updatedAt: now,
      });
      await ctx.db.insert("inventoryAdjustments", {
        productId: sample.productId,
        productName: sample.productName,
        sku: sample.sku,
        adjustmentType: "subtract",
        quantityDelta: -qtySold,
        previousQuantity: sample.currentStock,
        newQuantity: newQty,
        reason: `Sale ${saleNumber}`,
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
      action: `Recorded sale (${itemCount} items, PHP ${totalAmount.toFixed(2)})`,
      affectedRecord: saleNumber,
      recordType: "sale",
      isAiTriggered: false,
      createdAt: now,
    });

    return {
      saleId,
      saleNumber,
      totalAmount,
      itemCount,
    };
  },
});

export const archive = mutation({
  args: {
    ...serverSecretArg,
    saleId: v.id("sales"),
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const sale = await ctx.db.get(args.saleId);
    if (!sale) throw new Error("Sale not found.");
    if (sale.archivedAt !== undefined) throw new Error("Sale is already archived.");

    const now = Date.now();
    const items = await ctx.db
      .query("saleItems")
      .withIndex("by_saleId", (q) => q.eq("saleId", args.saleId))
      .collect();
    await ctx.db.patch(args.saleId, { archivedAt: now });
    await ctx.db.insert("archivedRecords", {
      originalCollection: "sales",
      originalId: String(sale._id),
      recordTitle: `${sale.saleNumber} (PHP ${sale.totalAmount.toFixed(2)})`,
      snapshotJson: JSON.stringify({ ...sale, items }),
      archivedByUserId: args.actorUserId,
      archivedByName: args.actorName,
      archivedAt: now,
    });
    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Archived sale",
      affectedRecord: sale.saleNumber,
      recordType: "sale",
      isAiTriggered: false,
      createdAt: now,
    });
    return { success: true };
  },
});
