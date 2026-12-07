import { queryGeneric as query } from "convex/server";
import { v } from "convex/values";
import { assertServerSecret, serverSecretArg } from "./serverAuth";

function isExpiringWithinDays(expirationDate: string | undefined, days: number): boolean {
  if (!expirationDate) return false;
  const target = new Date(expirationDate + "T23:59:59Z").getTime();
  if (Number.isNaN(target)) return false;
  return target <= Date.now() + days * 24 * 60 * 60 * 1000;
}

export const getOverview = query({
  args: {
    ...serverSecretArg,
    period: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const weekMs = now - 7 * dayMs;
    const monthMs = now - 30 * dayMs;

    const period = (args.period ?? "monthly").toLowerCase();
    const periodStartMs =
      period === "daily" || period === "today"
        ? todayMs
        : period === "weekly"
        ? weekMs
        : period === "all"
        ? 0
        : monthMs;

    const [products, sales, expenses, investments, adjustments] = await Promise.all([
      ctx.db
        .query("products")
        .withIndex("by_status", (q) => q.eq("status", "active"))
        .collect(),
      ctx.db.query("sales").collect(),
      ctx.db.query("expenses").collect(),
      ctx.db.query("investments").collect(),
      ctx.db.query("inventoryAdjustments").collect(),
    ]);

    const activeSales = sales.filter((sale) => sale.archivedAt === undefined);
    const activeExpenses = expenses.filter((expense) => expense.archivedAt === undefined);
    const activeInvestments = investments.filter((investment) => investment.archivedAt === undefined);

    const dailySales = activeSales
      .filter((s) => s.createdAt >= todayMs)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const weeklySales = activeSales
      .filter((s) => s.createdAt >= weekMs)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const monthlySales = activeSales
      .filter((s) => s.createdAt >= monthMs)
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const periodSales = activeSales
      .filter((s) => s.createdAt >= periodStartMs)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const periodExpenses = activeExpenses
      .filter((e) => {
        const d = new Date(e.expenseDate + "T00:00:00Z").getTime();
        return Number.isNaN(d) ? e.createdAt >= periodStartMs : d >= periodStartMs;
      })
      .reduce((sum, e) => sum + e.amount, 0);
    const periodInvestments = activeInvestments
      .filter((i) => {
        const d = new Date(i.investmentDate + "T00:00:00Z").getTime();
        return Number.isNaN(d) ? i.createdAt >= periodStartMs : d >= periodStartMs;
      })
      .reduce((sum, i) => sum + i.amount, 0);

    const totalExpenses = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalInvestments = activeInvestments.reduce((sum, i) => sum + i.amount, 0);

    const lowStockProducts = products
      .filter((p) => p.quantity <= p.minStockLevel)
      .sort((a, b) => a.quantity - b.quantity);

    const expiringProducts = products
      .filter((p) => isExpiringWithinDays(p.expirationDate, 30))
      .sort((a, b) => (a.expirationDate ?? "").localeCompare(b.expirationDate ?? ""));

    // Build 14-day sales chart buckets
    const chartBuckets = new Map<string, { date: string; sales: number; transactions: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * dayMs).toISOString().slice(0, 10);
      chartBuckets.set(d, { date: d, sales: 0, transactions: 0 });
    }
    for (const sale of activeSales) {
      const d = new Date(sale.createdAt).toISOString().slice(0, 10);
      const bucket = chartBuckets.get(d);
      if (bucket) {
        bucket.sales += sale.totalAmount;
        bucket.transactions += 1;
      }
    }

    const totalInventoryValuation = products.reduce(
      (sum, p) => sum + p.quantity * p.costPrice,
      0
    );

    return {
      period,
      dailySales,
      weeklySales,
      monthlySales,
      periodSales,
      periodExpenses,
      periodInvestments,
      totalExpenses,
      totalInvestments,
      netOperatingBalance: periodSales - periodExpenses,
      totalInventoryValuation,
      totalProducts: products.length,
      lowStockCount: lowStockProducts.length,
      expiringCount: expiringProducts.length,
      lowStockProducts: lowStockProducts.slice(0, 8),
      expiringProducts: expiringProducts.slice(0, 8),
      salesChart: Array.from(chartBuckets.values()),
      recentTransactions: activeSales.sort((a, b) => b.createdAt - a.createdAt).slice(0, 8),
      recentInventoryActivities: adjustments
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 8),
    };
  },
});
