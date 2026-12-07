import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { api } from "../services/api";
import type { ArchivedRecord, Product } from "../types";
import { formatDateTime, formatPHP } from "../utils/format";

const ARCHIVED_SALES_PAGE_SIZE = 10;

interface ArchivedSaleSnapshot {
  saleNumber?: string;
  recordedByName?: string;
  createdAt?: number;
  paymentMethod?: string;
  itemCount?: number;
  totalAmount?: number;
  items?: Array<{ productName?: string; quantity?: number }>;
}

interface ArchivedExpenseSnapshot {
  title?: string;
  category?: string;
  amount?: number;
  expenseDate?: string;
  recordedByName?: string;
}

interface ArchivedInvestmentSnapshot {
  investorOrSource?: string;
  description?: string;
  amount?: number;
  investmentDate?: string;
  recordedByName?: string;
}

export function ArchivePage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [archivedProducts, setArchivedProducts] = useState<Product[]>([]);
  const [archiveEntries, setArchiveEntries] = useState<ArchivedRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [salesPage, setSalesPage] = useState(0);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const loadArchive = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getArchive();
      setArchivedProducts(res.archivedProducts);
      setArchiveEntries(res.archiveEntries);
    } catch (err) {
      onNotify(
        "error",
        "Failed to load archive",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  const handleRestore = async (product: Product) => {
    try {
      await api.restoreProduct(product._id);
      onNotify("success", "Product restored", `${product.name} is active again.`);
      await loadArchive();
    } catch (err) {
      onNotify("error", "Restore failed", err instanceof Error ? err.message : undefined);
    }
  };

  const handleRestoreArchiveEntry = async (entry: ArchivedRecord) => {
    setRestoringId(entry._id);
    try {
      await api.restoreArchivedRecord({
        originalCollection: entry.originalCollection as "sales" | "expenses" | "investments" | "activityLogs",
        originalId: entry.originalId,
      });
      onNotify("success", "Record restored", `${entry.recordTitle} moved back to its active module.`);
      await loadArchive();
    } catch (err) {
      onNotify("error", "Restore failed", err instanceof Error ? err.message : undefined);
    } finally {
      setRestoringId(null);
    }
  };

  const archivedSales = archiveEntries
    .filter((entry) => entry.originalCollection === "sales")
    .map((entry) => {
      try {
        return { entry, sale: JSON.parse(entry.snapshotJson) as ArchivedSaleSnapshot };
      } catch {
        return { entry, sale: null };
      }
    });
  const archivedExpenses = archiveEntries
    .filter((entry) => entry.originalCollection === "expenses")
    .map((entry) => {
      try {
        return { entry, expense: JSON.parse(entry.snapshotJson) as ArchivedExpenseSnapshot };
      } catch {
        return { entry, expense: null };
      }
    });
  const archivedInvestments = archiveEntries
    .filter((entry) => entry.originalCollection === "investments")
    .map((entry) => {
      try {
        return { entry, investment: JSON.parse(entry.snapshotJson) as ArchivedInvestmentSnapshot };
      } catch {
        return { entry, investment: null };
      }
    });
  const otherArchiveEntries = archiveEntries.filter(
    (entry) => !["sales", "expenses", "investments"].includes(entry.originalCollection)
  );
  const salesPageCount = Math.max(1, Math.ceil(archivedSales.length / ARCHIVED_SALES_PAGE_SIZE));
  const safeSalesPage = Math.min(salesPage, salesPageCount - 1);
  const visibleArchivedSales = archivedSales.slice(
    safeSalesPage * ARCHIVED_SALES_PAGE_SIZE,
    (safeSalesPage + 1) * ARCHIVED_SALES_PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-white">
          Archive Management
        </h1>
        <p className="text-sm text-[#A6A2AE] mt-1">
          Archived records stay in the database until you restore them.
        </p>
      </div>

      <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#302B38]">
          <h2 className="text-base font-semibold text-white">Archived Products</h2>
        </div>
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 bg-[#191720] rounded animate-pulse" />
            ))}
          </div>
        ) : archivedProducts.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#77717F]">
            No archived products found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="py-3 px-6">Product & SKU</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4 text-right">Selling (PHP)</th>
                  <th className="py-3 px-4">Archived At</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {archivedProducts.map((p) => (
                  <tr key={p._id} className="hover:bg-[#191720]/70">
                    <td className="py-3 px-6">
                      <p className="font-medium text-white">{p.name}</p>
                      <p className="text-[11px] text-[#77717F] font-mono-num">{p.sku}</p>
                    </td>
                    <td className="py-3 px-4 text-[#A6A2AE]">{p.categoryName}</td>
                    <td className="py-3 px-4 text-right font-mono-num tabular-nums text-white">
                      {p.quantity}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num tabular-nums text-[#A6A2AE]">
                      {formatPHP(p.sellingPrice)}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#77717F]">
                      {formatDateTime(p.archivedAt ?? p.updatedAt)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRestore(p)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#191720] border border-[#302B38] hover:border-[#C9B6FF] text-xs font-medium text-[#C9B6FF] transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {archivedSales.length > 0 && (
        <div className="overflow-hidden rounded-md border border-[#302B38] bg-[#14121A]">
          <div className="border-b border-[#302B38] px-6 py-4">
            <h2 className="text-base font-semibold text-white">Archived Sales</h2>
            <p className="mt-1 text-xs text-[#77717F]">Archived transactions remain included in financial totals and audit reports.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="px-5 py-3">Sale Reference</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Recorded By</th>
                  <th className="px-4 py-3">Sale Date</th>
                  <th className="px-4 py-3">Archived At</th>
                  <th className="px-5 py-3 text-right">Total (PHP)</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {visibleArchivedSales.map(({ entry, sale }) => (
                  <tr key={entry._id} className="hover:bg-[#191720]/70">
                    <td className="whitespace-nowrap px-5 py-3 font-mono-num font-medium text-white">
                      {sale?.saleNumber || entry.recordTitle}
                    </td>
                    <td className="min-w-56 px-4 py-3 text-[#A6A2AE]">
                      {sale?.items?.map((item) => `${item.productName || "Product"} ×${item.quantity ?? 0}`).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3 uppercase text-[#A6A2AE]">{sale?.paymentMethod || "—"}</td>
                    <td className="px-4 py-3 text-[#A6A2AE]">{sale?.recordedByName || entry.archivedByName}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono-num text-[#A6A2AE]">
                      {sale?.createdAt ? formatDateTime(sale.createdAt) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono-num text-[#77717F]">
                      {formatDateTime(entry.archivedAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-mono-num font-semibold text-[#C9B6FF]">
                      {typeof sale?.totalAmount === "number" ? formatPHP(sale.totalAmount) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRestoreArchiveEntry(entry)}
                        disabled={restoringId === entry._id}
                        className="inline-flex items-center gap-1.5 rounded border border-[#302B38] bg-[#191720] px-3 py-1.5 text-xs font-medium text-[#C9B6FF] transition-colors hover:border-[#C9B6FF] disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {restoringId === entry._id ? "Restoring…" : "Restore"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {archivedSales.length > ARCHIVED_SALES_PAGE_SIZE && (
            <div className="flex items-center justify-between gap-3 border-t border-[#302B38] px-5 py-3">
              <span className="text-[11px] text-[#77717F]">
                Showing {safeSalesPage * ARCHIVED_SALES_PAGE_SIZE + 1}–{Math.min((safeSalesPage + 1) * ARCHIVED_SALES_PAGE_SIZE, archivedSales.length)} of {archivedSales.length} sales
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSalesPage((current) => Math.max(0, current - 1))}
                  disabled={safeSalesPage === 0}
                  aria-label="Previous archived sales page"
                  className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-12 text-center text-[11px] text-[#A6A2AE]">{safeSalesPage + 1} / {salesPageCount}</span>
                <button
                  type="button"
                  onClick={() => setSalesPage((current) => Math.min(salesPageCount - 1, current + 1))}
                  disabled={safeSalesPage >= salesPageCount - 1}
                  aria-label="Next archived sales page"
                  className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#302B38]">
          <h2 className="text-base font-semibold text-white">Archived Expenses</h2>
          <p className="mt-1 text-xs text-[#77717F]">
            {archivedExpenses.length} archived {archivedExpenses.length === 1 ? "expense" : "expenses"}
          </p>
        </div>
        {archivedExpenses.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#77717F]">No archived expenses found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="px-5 py-3">Expense</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Expense Date</th>
                  <th className="px-4 py-3">Recorded By</th>
                  <th className="px-4 py-3">Archived At</th>
                  <th className="px-5 py-3 text-right">Amount (PHP)</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {archivedExpenses.map(({ entry, expense }) => (
                  <tr key={entry._id} className="hover:bg-[#191720]/70">
                    <td className="px-5 py-3 font-medium text-white">
                      {expense?.title || entry.recordTitle}
                    </td>
                    <td className="px-4 py-3 text-[#A6A2AE]">{expense?.category || "—"}</td>
                    <td className="px-4 py-3 font-mono-num text-[#A6A2AE]">
                      {expense?.expenseDate || "—"}
                    </td>
                    <td className="px-4 py-3 text-[#A6A2AE]">
                      {expense?.recordedByName || entry.archivedByName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono-num text-[#77717F]">
                      {formatDateTime(entry.archivedAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-mono-num font-semibold text-[#C9B6FF]">
                      {typeof expense?.amount === "number" ? formatPHP(expense.amount) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRestoreArchiveEntry(entry)}
                        disabled={restoringId === entry._id}
                        className="inline-flex items-center gap-1.5 rounded border border-[#302B38] bg-[#191720] px-3 py-1.5 text-xs font-medium text-[#C9B6FF] transition-colors hover:border-[#C9B6FF] disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {restoringId === entry._id ? "Restoring…" : "Restore"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#302B38]">
          <h2 className="text-base font-semibold text-white">Archived Investments</h2>
          <p className="mt-1 text-xs text-[#77717F]">
            {archivedInvestments.length} archived {archivedInvestments.length === 1 ? "investment" : "investments"}
          </p>
        </div>
        {archivedInvestments.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#77717F]">No archived investments found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="px-5 py-3">Source / Investor</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Recorded By</th>
                  <th className="px-4 py-3">Archived At</th>
                  <th className="px-5 py-3 text-right">Amount (PHP)</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {archivedInvestments.map(({ entry, investment }) => (
                  <tr key={entry._id} className="hover:bg-[#191720]/70">
                    <td className="px-5 py-3 font-medium text-white">
                      {investment?.investorOrSource || entry.recordTitle}
                    </td>
                    <td className="px-4 py-3 text-[#A6A2AE]">{investment?.description || "—"}</td>
                    <td className="px-4 py-3 font-mono-num text-[#A6A2AE]">{investment?.investmentDate || "—"}</td>
                    <td className="px-4 py-3 text-[#A6A2AE]">{investment?.recordedByName || entry.archivedByName}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono-num text-[#77717F]">
                      {formatDateTime(entry.archivedAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-mono-num font-semibold text-[#C9B6FF]">
                      {typeof investment?.amount === "number" ? formatPHP(investment.amount) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRestoreArchiveEntry(entry)}
                        disabled={restoringId === entry._id}
                        className="inline-flex items-center gap-1.5 rounded border border-[#302B38] bg-[#191720] px-3 py-1.5 text-xs font-medium text-[#C9B6FF] transition-colors hover:border-[#C9B6FF] disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {restoringId === entry._id ? "Restoring…" : "Restore"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {otherArchiveEntries.length > 0 && (
        <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#302B38]">
            <h2 className="text-base font-semibold text-white">Archived Records & Activity Logs</h2>
          </div>
          <div className="divide-y divide-[#302B38]">
            {otherArchiveEntries.map((entry) => (
              <div
                key={entry._id}
                className="px-6 py-3 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="text-white font-medium">{entry.recordTitle}</p>
                  <p className="text-[11px] text-[#77717F]">
                    {entry.originalCollection} · Archived by {entry.archivedByName}
                  </p>
                </div>
                <span className="font-mono-num text-[#77717F]">
                  {formatDateTime(entry.archivedAt)}
                </span>
                {entry.originalCollection === "activityLogs" && (
                  <button
                    type="button"
                    onClick={() => void handleRestoreArchiveEntry(entry)}
                    disabled={restoringId === entry._id}
                    className="ml-4 inline-flex items-center gap-1.5 rounded border border-[#302B38] bg-[#191720] px-3 py-1.5 text-xs font-medium text-[#C9B6FF] transition-colors hover:border-[#C9B6FF] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {restoringId === entry._id ? "Restoring…" : "Restore"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
