import { mutationGeneric as mutation } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

export const seedRetailCatalog = mutation({
  args: {
    ...serverSecretArg,
    actorUserId: v.string(),
    actorName: v.string(),
    actorRole: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const existingProduct = await ctx.db.query("products").first();
    if (existingProduct) {
      return { seeded: false, message: "Inventory already contains products." };
    }

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const fmtDate = (offsetDays: number) =>
      new Date(now + offsetDays * dayMs).toISOString().slice(0, 10);

    const categoryNames = [
      "Beverages",
      "Snacks & Biscuits",
      "Dairy & Chilled",
      "Pantry Staples",
      "Household & Care",
    ];
    for (const name of categoryNames) {
      await ctx.db.insert("categories", { name, createdAt: now });
    }

    const sampleProducts = [
      {
        name: "Coca-Cola 1L",
        sku: "BEV-COKE-1L",
        categoryName: "Beverages",
        quantity: 12,
        minStockLevel: 24,
        costPrice: 36,
        sellingPrice: 48,
        unit: "bottle",
        supplier: "Coca-Cola Beverages PH",
        expirationDate: fmtDate(120),
      },
      {
        name: "Sprite 1L",
        sku: "BEV-SPR-1L",
        categoryName: "Beverages",
        quantity: 38,
        minStockLevel: 20,
        costPrice: 35,
        sellingPrice: 46,
        unit: "bottle",
        supplier: "Coca-Cola Beverages PH",
        expirationDate: fmtDate(140),
      },
      {
        name: "Wilkins Distilled Water 500ml",
        sku: "BEV-WILK-500",
        categoryName: "Beverages",
        quantity: 96,
        minStockLevel: 36,
        costPrice: 10,
        sellingPrice: 18,
        unit: "bottle",
        supplier: "Coca-Cola Beverages PH",
        expirationDate: fmtDate(300),
      },
      {
        name: "C2 Green Tea Apple 500ml",
        sku: "BEV-C2AP-500",
        categoryName: "Beverages",
        quantity: 9,
        minStockLevel: 24,
        costPrice: 19,
        sellingPrice: 28,
        unit: "bottle",
        supplier: "URC Beverage Division",
        expirationDate: fmtDate(19),
      },
      {
        name: "Bear Brand Sterilized Milk 200ml",
        sku: "DRY-BBMK-200",
        categoryName: "Dairy & Chilled",
        quantity: 14,
        minStockLevel: 18,
        costPrice: 24,
        sellingPrice: 34,
        unit: "pack",
        supplier: "Nestle Philippines",
        expirationDate: fmtDate(11),
      },
      {
        name: "Selecta Fortified Fresh Milk 1L",
        sku: "DRY-SLFM-1L",
        categoryName: "Dairy & Chilled",
        quantity: 16,
        minStockLevel: 12,
        costPrice: 78,
        sellingPrice: 105,
        unit: "carton",
        supplier: "RFM Dairy Corp",
        expirationDate: fmtDate(9),
      },
      {
        name: "Piattos Cheese 85g",
        sku: "SNK-PIAT-85",
        categoryName: "Snacks & Biscuits",
        quantity: 44,
        minStockLevel: 20,
        costPrice: 26,
        sellingPrice: 38,
        unit: "pack",
        supplier: "Jack 'n Jill URC",
        expirationDate: fmtDate(90),
      },
      {
        name: "SkyFlakes Crackers 10s",
        sku: "SNK-SKYF-10S",
        categoryName: "Snacks & Biscuits",
        quantity: 18,
        minStockLevel: 20,
        costPrice: 49,
        sellingPrice: 65,
        unit: "pack",
        supplier: "Monde Nissin",
        expirationDate: fmtDate(75),
      },
      {
        name: "Nescafe Creamy White Twin Pack 10s",
        sku: "PAN-NESC-10S",
        categoryName: "Pantry Staples",
        quantity: 52,
        minStockLevel: 25,
        costPrice: 112,
        sellingPrice: 145,
        unit: "bundle",
        supplier: "Nestle Philippines",
        expirationDate: fmtDate(210),
      },
      {
        name: "Lucky Me Pancit Canton Original 60g",
        sku: "PAN-LMPC-60",
        categoryName: "Pantry Staples",
        quantity: 84,
        minStockLevel: 40,
        costPrice: 11,
        sellingPrice: 16,
        unit: "pack",
        supplier: "Monde Nissin",
        expirationDate: fmtDate(180),
      },
      {
        name: "Argentina Corned Beef 175g",
        sku: "PAN-ARGC-175",
        categoryName: "Pantry Staples",
        quantity: 7,
        minStockLevel: 15,
        costPrice: 34,
        sellingPrice: 45,
        unit: "can",
        supplier: "Century Pacific Food",
        expirationDate: fmtDate(365),
      },
      {
        name: "Safeguard Classic White 130g",
        sku: "HHD-SAFE-130",
        categoryName: "Household & Care",
        quantity: 30,
        minStockLevel: 12,
        costPrice: 38,
        sellingPrice: 52,
        unit: "bar",
        supplier: "Procter & Gamble PH",
        expirationDate: fmtDate(420),
      },
    ];

    const insertedIds: Array<{ id: any; name: string; sku: string; price: number }> = [];
    for (const p of sampleProducts) {
      const id = await ctx.db.insert("products", {
        ...p,
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
      insertedIds.push({ id, name: p.name, sku: p.sku, price: p.sellingPrice });
    }

    // Seed sample historical sales across recent days so charts & analytics are immediately meaningful
    const sampleSalesSpec = [
      { daysAgo: 6, idx1: 0, qty1: 8, idx2: 2, qty2: 12, method: "cash" },
      { daysAgo: 4, idx1: 6, qty1: 10, idx2: 8, qty2: 5, method: "gcash" },
      { daysAgo: 2, idx1: 1, qty1: 6, idx2: 9, qty2: 18, method: "cash" },
      { daysAgo: 1, idx1: 0, qty1: 10, idx2: 4, qty2: 6, method: "gcash" },
      { daysAgo: 0, idx1: 2, qty1: 14, idx2: 3, qty2: 8, method: "cash" },
    ];

    for (let sIdx = 0; sIdx < sampleSalesSpec.length; sIdx++) {
      const spec = sampleSalesSpec[sIdx];
      const ts = now - spec.daysAgo * dayMs;
      const p1 = insertedIds[spec.idx1];
      const p2 = insertedIds[spec.idx2];
      const sub1 = p1.price * spec.qty1;
      const sub2 = p2.price * spec.qty2;
      const total = sub1 + sub2;
      const saleNumber = `SL-${new Date(ts).toISOString().slice(0, 10).replace(/-/g, "")}-0${sIdx + 1}`;
      const saleId = await ctx.db.insert("sales", {
        saleNumber,
        totalAmount: total,
        itemCount: spec.qty1 + spec.qty2,
        paymentMethod: spec.method,
        customerNote: "Store counter sale",
        recordedByUserId: args.actorUserId,
        recordedByName: args.actorName,
        createdAt: ts,
      });
      await ctx.db.insert("saleItems", {
        saleId,
        productId: p1.id,
        productName: p1.name,
        sku: p1.sku,
        quantity: spec.qty1,
        unitPrice: p1.price,
        subtotal: sub1,
        createdAt: ts,
      });
      await ctx.db.insert("saleItems", {
        saleId,
        productId: p2.id,
        productName: p2.name,
        sku: p2.sku,
        quantity: spec.qty2,
        unitPrice: p2.price,
        subtotal: sub2,
        createdAt: ts,
      });
    }

    await ctx.db.insert("expenses", {
      title: "Chiller Electricity & Store Utilities",
      category: "Utilities",
      amount: 4850,
      expenseDate: fmtDate(-3),
      notes: "Monthly beverage cooler & lighting bill",
      recordedByUserId: args.actorUserId,
      recordedByName: args.actorName,
      createdAt: now - 3 * dayMs,
    });
    await ctx.db.insert("expenses", {
      title: "Beverage Wholesale Restock Freight",
      category: "Logistics",
      amount: 1650,
      expenseDate: fmtDate(-1),
      notes: "Delivery handling fee",
      recordedByUserId: args.actorUserId,
      recordedByName: args.actorName,
      createdAt: now - dayMs,
    });

    await ctx.db.insert("investments", {
      investorOrSource: "Owner Working Capital",
      amount: 50000,
      description: "Initial Retail & Beverage Store inventory capital",
      investmentDate: fmtDate(-14),
      recordedByUserId: args.actorUserId,
      recordedByName: args.actorName,
      createdAt: now - 14 * dayMs,
    });

    await ctx.db.insert("activityLogs", {
      userId: args.actorUserId,
      userName: args.actorName,
      userRole: args.actorRole,
      action: "Seeded Retail & Beverage Store catalog (12 products)",
      affectedRecord: "Inventory Management System Catalog",
      recordType: "system",
      isAiTriggered: false,
      createdAt: now,
    });

    return { seeded: true, productsCreated: sampleProducts.length };
  },
});
