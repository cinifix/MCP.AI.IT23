import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bot, Database, RefreshCw } from "lucide-react";
import { api } from "../services/api";
import type { AppPage, DashboardOverview } from "../types";
import { formatDateTime, formatPHP, formatShortDate } from "../utils/format";
import { MetricCard } from "../components/ui/MetricCard";
import { SalesChart } from "../components/ui/SalesChart";

const DASHBOARD_PAGE_SIZE = 5;

function DashboardPagination({
  page,
  total,
  onPageChange,
}: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const pageCount = Math.ceil(total / DASHBOARD_PAGE_SIZE);
  if (pageCount <= 1) return null;

  const firstRow = page * DASHBOARD_PAGE_SIZE + 1;
  const lastRow = Math.min(firstRow + DASHBOARD_PAGE_SIZE - 1, total);

  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#302B38] px-5 py-3">
      <span className="text-[11px] text-[#77717F]">
        Showing {firstRow}–{lastRow} of {total}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page === 0}
          aria-label="Previous page"
          className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-12 text-center text-[11px] text-[#A6A2AE]">
          {page + 1} / {pageCount}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount - 1}
          aria-label="Next page"
          className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function DashboardPage({
  onNavigate,
  onNotify,
}: {
  onNavigate: (page: AppPage) => void;
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [restockPage, setRestockPage] = useState(0);
  const [activityPage, setActivityPage] = useState(0);

  const restockQueue = data
    ? [
        ...data.lowStockProducts.map((product) => ({ product, type: "low-stock" as const })),
        ...data.expiringProducts
          .filter((expiring) => !data.lowStockProducts.some((lowStock) => lowStock._id === expiring._id))
          .map((product) => ({ product, type: "expiring" as const })),
      ]
    : [];

  const recentActivity = data
    ? [
        ...data.recentTransactions.map((item) => ({ type: "sale" as const, item })),
        ...data.recentInventoryActivities.map((item) => ({ type: "adjustment" as const, item })),
      ].sort((a, b) => b.item.createdAt - a.item.createdAt)
    : [];

  const safeRestockPage = Math.min(
    restockPage,
    Math.max(0, Math.ceil(restockQueue.length / DASHBOARD_PAGE_SIZE) - 1)
  );
  const safeActivityPage = Math.min(
    activityPage,
    Math.max(0, Math.ceil(recentActivity.length / DASHBOARD_PAGE_SIZE) - 1)
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const overview = await api.getDashboard(period);
      setData(overview);
    } catch (err) {
      onNotify(
        "error",
        "Failed to load dashboard",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [period, onNotify]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    setRestockPage(0);
    setActivityPage(0);
  }, [period]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await api.seedCatalog();
      if (res.seeded) {
        onNotify(
          "success",
          "Retail & Beverage catalog loaded",
          `${res.productsCreated ?? 12} products, sample sales, expenses, and investments added to Convex.`
        );
      } else {
        onNotify("info", "Catalog already populated", res.message);
      }
      await loadDashboard();
    } catch (err) {
      onNotify("error", "Seeding failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Heading Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Operations Overview
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Live retail & beverage metrics synchronized from Convex Cloud in PHP.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center p-1 bg-[#14121A] border border-[#302B38] rounded-md">
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                  period === p
                    ? "bg-[#191720] text-[#C9B6FF]"
                    : "text-[#A6A2AE] hover:text-white"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("ai-assistant")}
            className="flex items-center gap-2 px-4 py-2 rounded-md border border-[#302B38] bg-[#14121A] hover:bg-[#191720] text-xs font-medium text-[#C9B6FF] transition-colors whitespace-nowrap"
          >
            <Bot className="w-4 h-4" />
            <span>Ask AI Assistant</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("sales")}
            className="px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            Record Sale
          </button>
        </div>
      </div>

      {/* Empty Catalog Onboarding Strip */}
      {!loading && data && data.totalProducts === 0 && (
        <div className="bg-[#14121A] border border-[#302B38] rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white">
              Your Convex Retail & Beverage database is ready for data
            </p>
            <p className="text-xs text-[#A6A2AE] mt-1">
              Populate 12 sample retail & beverage products (including Coca-Cola 1L, chilled dairy,
              and snacks), sales, expenses, and capital entries—or add your own in Inventory.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? "Seeding..." : "Seed Sample Store Catalog"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      {loading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 bg-[#14121A] border border-[#302B38] rounded-md animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          <MetricCard
            label="Daily Sales"
            value={formatPHP(data.dailySales)}
            subtext="Today"
            tone="lilac"
          />
          <MetricCard
            label="Weekly Sales"
            value={formatPHP(data.weeklySales)}
            subtext="Last 7 days"
            tone="lilac"
          />
          <MetricCard
            label="Monthly Sales"
            value={formatPHP(data.monthlySales)}
            subtext="Last 30 days"
            tone="lilac"
          />
          <MetricCard
            label="Active Products"
            value={String(data.totalProducts)}
            subtext={`Value ${formatPHP(data.totalInventoryValuation)}`}
            onClick={() => onNavigate("inventory")}
          />
          <MetricCard
            label="Low-Stock Alerts"
            value={String(data.lowStockCount)}
            subtext="Needs restocking"
            tone={data.lowStockCount > 0 ? "orange" : "success"}
            onClick={() => onNavigate("inventory")}
          />
          <MetricCard
            label="Expiring Soon"
            value={String(data.expiringCount)}
            subtext="Within 30 days"
            tone={data.expiringCount > 0 ? "warning" : "neutral"}
            onClick={() => onNavigate("inventory")}
          />
        </div>
      )}

      {/* Sales Performance Chart + Financial Summary */}
      {data && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 bg-[#14121A] border border-[#302B38] rounded-md p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-base font-semibold text-white">Sales Performance</h2>
                <p className="text-xs text-[#77717F] mt-0.5">
                  Daily revenue across the past 14 days
                </p>
              </div>
              <button
                type="button"
                onClick={loadDashboard}
                className="p-2 text-[#A6A2AE] hover:text-white rounded-md border border-[#302B38] hover:bg-[#191720] transition-colors"
                aria-label="Refresh metrics"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            <SalesChart data={data.salesChart} />
          </div>

          <div className="xl:col-span-4 bg-[#14121A] border border-[#302B38] rounded-md p-6 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Financial Position ({data.period})
              </h2>
              <p className="text-xs text-[#77717F] mt-0.5">
                Sales vs. expenses and capital commitments
              </p>

              <div className="mt-6 space-y-4">
                <div className="flex items-center justify-between py-2.5 border-b border-[#302B38]">
                  <span className="text-xs text-[#A6A2AE]">Period Revenue</span>
                  <span className="text-sm font-medium text-[#C9B6FF] font-mono-num tabular-nums">
                    {formatPHP(data.periodSales)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5 border-b border-[#302B38]">
                  <span className="text-xs text-[#A6A2AE]">Period Expenses</span>
                  <span className="text-sm font-medium text-white font-mono-num tabular-nums">
                    {formatPHP(data.periodExpenses)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5 border-b border-[#302B38]">
                  <span className="text-xs text-[#A6A2AE]">Net Operating Balance</span>
                  <span
                    className={`text-sm font-semibold font-mono-num tabular-nums ${
                      data.netOperatingBalance >= 0 ? "text-[#68C99A]" : "text-[#FF5B5B]"
                    }`}
                  >
                    {formatPHP(data.netOperatingBalance)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs text-[#A6A2AE]">Total Capital Invested</span>
                  <span className="text-sm font-medium text-white font-mono-num tabular-nums">
                    {formatPHP(data.totalInvestments)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("expenses")}
              className="mt-6 w-full flex items-center justify-between px-4 py-2.5 rounded-md bg-[#191720] border border-[#302B38] hover:border-[#463F52] text-xs font-medium text-white transition-colors"
            >
              <span>Review Expense & Investment Ledgers</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#C9B6FF]" />
            </button>
          </div>
        </div>
      )}

      {/* Alerts + Recent Activity Split */}
      {data && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Low Stock & Expiring Attention Table */}
          <div className="xl:col-span-6 bg-[#14121A] border border-[#302B38] rounded-md">
            <div className="px-6 py-4 border-b border-[#302B38] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Restock & Expiration Queue</h2>
                <p className="text-xs text-[#77717F] mt-0.5">
                  Items at or below minimum threshold or expiring within 30 days
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("inventory")}
                className="text-xs text-[#C9B6FF] hover:underline whitespace-nowrap"
              >
                Open Inventory
              </button>
            </div>

            {restockQueue.length === 0 ? (
              <div className="p-6 text-xs text-[#77717F]">
                All active products are above minimum stock levels and beyond the 30-day
                expiration window.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                      <th className="py-2.5 px-6">Product</th>
                      <th className="py-2.5 px-4 text-right">Stock</th>
                      <th className="py-2.5 px-4 text-right">Min</th>
                      <th className="py-2.5 px-6 text-right">Expiration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#302B38] text-xs">
                    {restockQueue
                      .slice(
                        safeRestockPage * DASHBOARD_PAGE_SIZE,
                        (safeRestockPage + 1) * DASHBOARD_PAGE_SIZE
                      )
                      .map(({ product, type }) => (
                        <tr key={`${type}-${product._id}`} className="hover:bg-[#191720]/70">
                          <td className="py-3 px-6">
                            <p className="font-medium text-white">{product.name}</p>
                            <p className={`${type === "expiring" ? "text-[#F4C76A]" : "text-[#77717F]"} font-mono-num`}>
                              {type === "expiring" ? "Expiring soon | " : ""}{product.sku} | {product.categoryName}
                            </p>
                          </td>
                          <td className={`py-3 px-4 text-right font-mono-num tabular-nums ${type === "low-stock" ? "text-[#FF5B1F]" : "text-white"} font-medium`}>
                            {product.quantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num tabular-nums text-[#A6A2AE]">
                            {product.minStockLevel}
                          </td>
                          <td className={`py-3 px-6 text-right font-mono-num tabular-nums ${type === "expiring" ? "text-[#F4C76A]" : "text-[#A6A2AE]"}`}>
                            {formatShortDate(product.expirationDate)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            {restockQueue.length > 0 && (
              <DashboardPagination
                page={safeRestockPage}
                total={restockQueue.length}
                onPageChange={setRestockPage}
              />
            )}
          </div>

          {/* Recent Transactions & Stock Movements */}
          <div className="xl:col-span-6 bg-[#14121A] border border-[#302B38] rounded-md">
            <div className="px-6 py-4 border-b border-[#302B38] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Recent Transactions & Stock Activity
                </h2>
                <p className="text-xs text-[#77717F] mt-0.5">
                  Latest sales and inventory movements
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("activity-logs")}
                className="text-xs text-[#C9B6FF] hover:underline whitespace-nowrap"
              >
                Full Audit Log
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <div className="p-6 text-xs text-[#77717F]">
                No transactions or stock movements recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#302B38]">
                {recentActivity
                  .slice(
                    safeActivityPage * DASHBOARD_PAGE_SIZE,
                    (safeActivityPage + 1) * DASHBOARD_PAGE_SIZE
                  )
                  .map((entry) => {
                    if (entry.type === "sale") {
                      const tx = entry.item;
                      return (
                        <div key={`sale-${tx._id}`} className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#191720]/70">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-white truncate">Sale {tx.saleNumber}</p>
                            <p className="text-[11px] text-[#77717F] mt-0.5">
                              {tx.itemCount} items | {tx.paymentMethod.toUpperCase()} | {formatDateTime(tx.createdAt)}
                            </p>
                          </div>
                          <p className="text-xs font-semibold text-[#68C99A] font-mono-num tabular-nums shrink-0">+{formatPHP(tx.totalAmount)}</p>
                        </div>
                      );
                    }

                    const adjustment = entry.item;
                    return (
                      <div key={`adjustment-${adjustment._id}`} className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#191720]/70">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">{adjustment.productName}</p>
                          <p className="text-[11px] text-[#77717F] mt-0.5 truncate">
                            {adjustment.source === "ai_mcp" ? "AI MCP" : "Manual"} | {adjustment.reason} | {formatDateTime(adjustment.createdAt)}
                          </p>
                        </div>
                        <p className={`text-xs font-semibold font-mono-num tabular-nums shrink-0 ${adjustment.quantityDelta >= 0 ? "text-[#C9B6FF]" : "text-[#F4C76A]"}`}>
                          {adjustment.quantityDelta >= 0 ? `+${adjustment.quantityDelta}` : adjustment.quantityDelta} units
                        </p>
                      </div>
                    );
                  })}
              </div>
            )}
            {recentActivity.length > 0 && (
              <DashboardPagination
                page={safeActivityPage}
                total={recentActivity.length}
                onPageChange={setActivityPage}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
