import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Archive, ArrowLeft, ArrowRight, MoreVertical, Plus, Trash2 } from "lucide-react";
import { api } from "../services/api";
import type { Product, Sale, SalesSummary } from "../types";
import { formatDateTime, formatPHP } from "../utils/format";
import { MetricCard } from "../components/ui/MetricCard";
import { Modal } from "../components/ui/Modal";

const SALES_PAGE_SIZE = 10;

export function SalesPage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "all">("monthly");
  const [sales, setSales] = useState<Sale[]>([]);
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [archiveTarget, setArchiveTarget] = useState<Sale | null>(null);
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);

  // Record Sale Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [lines, setLines] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "gcash" | "card" | "bank_transfer">(
    "cash"
  );
  const [customerNote, setCustomerNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async (notifyFailure = true) => {
    try {
      const [salesRes, prodRes] = await Promise.all([
        api.getSales(period),
        api.getProducts(),
      ]);
      setSales(salesRes.activeSales ?? salesRes.sales.filter((sale) => !sale.archivedAt));
      setSummary(salesRes.summary);
      setProducts(prodRes.products.filter((p) => p.quantity > 0));
    } catch (err) {
      console.error("Failed to refresh sales", err);
      if (notifyFailure) {
        onNotify("error", "Failed to load sales", err instanceof Error ? err.message : undefined);
      }
    } finally {
      setLoading(false);
    }
  }, [period, onNotify]);

  useEffect(() => {
    let requestInFlight = false;

    const refresh = async (notifyFailure = false) => {
      if (requestInFlight || document.visibilityState === "hidden") return;
      requestInFlight = true;
      try {
        await loadData(notifyFailure);
      } finally {
        requestInFlight = false;
      }
    };

    // Sales and sellable stock are read from Convex through the authenticated API.
    // Refresh so transactions recorded in another session appear automatically.
    void refresh(true);
    const intervalId = window.setInterval(() => void refresh(), 5000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadData]);

  useEffect(() => {
    setCurrentPage(0);
  }, [period]);

  const pageCount = Math.ceil(sales.length / SALES_PAGE_SIZE);
  const safePage = Math.min(currentPage, Math.max(0, pageCount - 1));
  const visibleSales = sales.slice(
    safePage * SALES_PAGE_SIZE,
    (safePage + 1) * SALES_PAGE_SIZE
  );

  const openSaleModal = () => {
    if (products.length === 0) {
      onNotify("info", "No sellable stock", "Add or restock products before recording a sale.");
      return;
    }
    setLines([{ productId: products[0]._id, quantity: 1 }]);
    setPaymentMethod("cash");
    setCustomerNote("");
    setModalOpen(true);
  };

  const productMap = new Map(products.map((p) => [p._id, p]));
  const computedTotal = lines.reduce((sum, l) => {
    const prod = productMap.get(l.productId);
    return sum + (prod ? prod.sellingPrice * l.quantity : 0);
  }, 0);

  const handleSubmitSale = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await api.recordSale({
        items: lines,
        paymentMethod,
        customerNote: customerNote || undefined,
      });
      onNotify(
        "success",
        `Sale ${created.saleNumber} recorded`,
        `Total: ${formatPHP(created.totalAmount)} (${created.itemCount} items)`
      );
      setModalOpen(false);
      await loadData();
    } catch (err) {
      onNotify("error", "Sale failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveSale = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await api.archiveSale(archiveTarget._id);
      onNotify("success", "Sale archived", `${archiveTarget.saleNumber} moved to Archive.`);
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      onNotify("error", "Archive failed", err instanceof Error ? err.message : undefined);
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Sales Management
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Record counter sales with automatic PHP calculation and live stock deduction.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center p-1 bg-[#14121A] border border-[#302B38] rounded-md">
            {(["daily", "weekly", "monthly", "all"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors capitalize ${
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
            onClick={openSaleModal}
            className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Record Sale</span>
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard
            label="Total Sales"
            value={formatPHP(summary.totalSales)}
            subtext={`Timeframe: ${summary.period}`}
            tone="lilac"
          />
          <MetricCard
            label="Transactions"
            value={String(summary.transactionCount)}
            subtext="Completed orders"
          />
          <MetricCard
            label="Items Sold"
            value={String(summary.itemsSold)}
            subtext="Total units deducted"
          />
          <MetricCard
            label="Average Order Value"
            value={formatPHP(summary.averageOrderValue)}
            subtext="Per transaction"
            tone="success"
          />
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Transaction History */}
        <div className="xl:col-span-8 bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#302B38]">
            <h2 className="text-base font-semibold text-white">Transaction Ledger</h2>
          </div>
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-10 bg-[#191720] rounded animate-pulse" />
              ))}
            </div>
          ) : sales.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#77717F]">
              No sales recorded for this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                    <th className="py-3 px-6">Sale Reference</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-6 text-right">Total (PHP)</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#302B38] text-xs">
                  {visibleSales.map((sale) => (
                    <tr key={sale._id} className="hover:bg-[#191720]/70">
                      <td className="py-3 px-6">
                        <p className="font-mono-num font-medium text-white">
                          {sale.saleNumber}
                        </p>
                        <p className="text-[11px] text-[#77717F]">
                          {sale.recordedByName} · {formatDateTime(sale.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#A6A2AE]">
                        {(sale.items ?? [])
                          .map((i) => `${i.productName} ×${i.quantity}`)
                          .join(", ") || "—"}
                      </td>
                      <td className="py-3 px-4 uppercase text-[#A6A2AE] font-mono-num">
                        {sale.paymentMethod}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums text-white">
                        {sale.itemCount}
                      </td>
                      <td className="py-3 px-6 text-right font-mono-num tabular-nums font-semibold text-[#C9B6FF]">
                        {formatPHP(sale.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="relative inline-block">
                          <button
                            type="button"
                            onClick={() => setOpenActionMenu((current) => current === sale._id ? null : sale._id)}
                            aria-label={`Actions for ${sale.saleNumber}`}
                            aria-expanded={openActionMenu === sale._id}
                            className="rounded p-1.5 text-[#77717F] hover:bg-[#191720] hover:text-white"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                          {openActionMenu === sale._id && (
                            <div className="absolute right-0 z-20 mt-1 w-36 rounded-md border border-[#302B38] bg-[#191720] p-1 text-left shadow-xl">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenActionMenu(null);
                                  setArchiveTarget(sale);
                                }}
                                className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-[#FF8A78] hover:bg-[#2C1A1B]"
                              >
                                <Archive className="h-3.5 w-3.5" /> Archive
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading && sales.length > 0 && pageCount > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-[#302B38] px-5 py-3">
              <span className="text-[11px] text-[#77717F]">
                Showing {safePage * SALES_PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * SALES_PAGE_SIZE, sales.length)} of {sales.length} sales
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage(safePage - 1)}
                  disabled={safePage === 0}
                  aria-label="Previous sales page"
                  className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-12 text-center text-[11px] text-[#A6A2AE]">
                  {safePage + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage(safePage + 1)}
                  disabled={safePage >= pageCount - 1}
                  aria-label="Next sales page"
                  className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Best-Selling Products */}
        <div className="xl:col-span-4 bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#302B38]">
            <h2 className="text-base font-semibold text-white">Top Revenue SKUs</h2>
            <p className="text-xs text-[#77717F] mt-0.5">Ranked by PHP sales volume</p>
          </div>
          {!summary || summary.bestSellingProducts.length === 0 ? (
            <div className="p-6 text-xs text-[#77717F]">No product sales data yet.</div>
          ) : (
            <div className="divide-y divide-[#302B38]">
              {summary.bestSellingProducts.map((item, idx) => (
                <div
                  key={item.productId}
                  className="px-6 py-3 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">
                      {idx + 1}. {item.productName}
                    </p>
                    <p className="text-[11px] text-[#77717F] font-mono-num">
                      {item.sku} · {item.unitsSold} units sold
                    </p>
                  </div>
                  <p className="font-mono-num tabular-nums font-semibold text-[#68C99A] shrink-0">
                    {formatPHP(item.revenue)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Record Sale Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record New Sale"
        subtitle="Automatically computes totals in PHP and deducts Convex inventory."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmitSale} className="space-y-4">
          <div className="space-y-2.5">
            {lines.map((line, index) => {
              const prod = productMap.get(line.productId);
              const lineSub = prod ? prod.sellingPrice * line.quantity : 0;
              return (
                <div
                  key={index}
                  className="grid grid-cols-12 gap-2 items-center bg-[#0A0910] border border-[#302B38] rounded-md p-2.5"
                >
                  <div className="col-span-6">
                    <select
                      value={line.productId}
                      onChange={(e) => {
                        const updated = [...lines];
                        updated[index].productId = e.target.value;
                        setLines(updated);
                      }}
                      className="w-full px-2.5 py-1.5 bg-[#14121A] border border-[#302B38] rounded text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
                    >
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} ({p.quantity} avail · {formatPHP(p.sellingPrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      min={1}
                      max={prod?.quantity ?? 9999}
                      required
                      value={line.quantity}
                      onChange={(e) => {
                        const updated = [...lines];
                        updated[index].quantity = Math.max(1, Number(e.target.value));
                        setLines(updated);
                      }}
                      className="w-full px-2.5 py-1.5 bg-[#14121A] border border-[#302B38] rounded text-xs text-white font-mono-num text-right focus:outline-none focus:border-[#C9B6FF]"
                    />
                  </div>
                  <div className="col-span-3 text-right font-mono-num tabular-nums text-xs text-[#C9B6FF]">
                    {formatPHP(lineSub)}
                  </div>
                  <div className="col-span-1 text-right">
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines(lines.filter((_, i) => i !== index))}
                        className="text-[#77717F] hover:text-[#FF5B5B] p-1"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              setLines([...lines, { productId: products[0]._id, quantity: 1 }])
            }
            className="text-xs font-medium text-[#C9B6FF] hover:underline"
          >
            + Add another item
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Payment method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as "cash" | "gcash" | "card" | "bank_transfer"
                  )
                }
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              >
                <option value="cash">Cash</option>
                <option value="gcash">GCash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Note (optional)
              </label>
              <input
                type="text"
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder="Walk-in / Counter 1"
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#302B38]">
            <div>
              <p className="text-xs text-[#A6A2AE]">Sale Total</p>
              <p className="text-xl font-semibold text-white font-mono-num tabular-nums">
                {formatPHP(computedTotal)}
              </p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-md border border-[#302B38] text-xs font-medium text-[#A6A2AE] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white"
              >
                {submitting ? "Recording..." : "Complete Sale"}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title="Archive Sale"
        subtitle="This sale will be hidden from the active Transaction Ledger and kept in the Archive."
      >
        <div className="space-y-5">
          <p className="text-sm text-[#D8D3E0]">
            Archive <span className="font-semibold text-white">{archiveTarget?.saleNumber}</span> for {archiveTarget ? formatPHP(archiveTarget.totalAmount) : ""}?
          </p>
          <div className="flex justify-end gap-3 border-t border-[#302B38] pt-4">
            <button
              type="button"
              onClick={() => setArchiveTarget(null)}
              className="rounded-md border border-[#302B38] px-4 py-2 text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleArchiveSale()}
              disabled={archiving}
              className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2 text-xs font-medium text-white hover:bg-[#e84f17] disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" /> {archiving ? "Archiving..." : "Archive Sale"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
