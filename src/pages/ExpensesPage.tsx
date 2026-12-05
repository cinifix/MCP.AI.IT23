import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import { api } from "../services/api";
import type { Expense } from "../types";
import { formatPHP, formatShortDate } from "../utils/format";
import { MetricCard } from "../components/ui/MetricCard";
import { Modal } from "../components/ui/Modal";

const EXPENSE_CATEGORIES = [
  "Utilities",
  "Inventory Restock",
  "Logistics",
  "Rent & Lease",
  "Staff & Payroll",
  "Maintenance",
  "Marketing",
  "Miscellaneous",
];

const EXPENSE_PAGE_SIZE = 5;

export function ExpensesPage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [categoryBreakdown, setCategoryBreakdown] = useState<
    Array<{ category: string; total: number }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Utilities");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getExpenses();
      setExpenses(res.expenses);
      setTotalExpenses(res.totalExpenses);
      setCategoryBreakdown(res.categoryBreakdown);
    } catch (err) {
      onNotify(
        "error",
        "Failed to load expenses",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  const pageCount = Math.ceil(expenses.length / EXPENSE_PAGE_SIZE);
  const safePage = Math.min(currentPage, Math.max(0, pageCount - 1));
  const visibleExpenses = expenses.slice(
    safePage * EXPENSE_PAGE_SIZE,
    (safePage + 1) * EXPENSE_PAGE_SIZE
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createExpense({
        title,
        category,
        amount: Number(amount),
        expenseDate,
        notes: notes || undefined,
      });
      onNotify("success", "Expense recorded", `${title} (${formatPHP(Number(amount))})`);
      setModalOpen(false);
      setTitle("");
      setAmount("");
      setNotes("");
      setCurrentPage(0);
      await loadExpenses();
    } catch (err) {
      onNotify("error", "Save failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Expense Management
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Track operating costs, utilities, logistics, and store overhead in PHP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Record Expense</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Total Recorded Expenses"
          value={formatPHP(totalExpenses)}
          subtext={`${expenses.length} entries`}
          tone="orange"
        />
        <MetricCard
          label="Top Expense Category"
          value={categoryBreakdown[0]?.category || "—"}
          subtext={categoryBreakdown[0] ? formatPHP(categoryBreakdown[0].total) : "No entries"}
          tone="lilac"
        />
        <MetricCard
          label="Active Categories"
          value={String(categoryBreakdown.length)}
          subtext="Categorized spend buckets"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Expense History */}
        <div className="xl:col-span-8 bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#302B38]">
            <h2 className="text-base font-semibold text-white">Expense History</h2>
          </div>
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 bg-[#191720] rounded animate-pulse" />
              ))}
            </div>
          ) : expenses.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#77717F]">
              No expenses recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                    <th className="py-3 px-6">Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Recorded By</th>
                    <th className="py-3 px-6 text-right">Amount (PHP)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#302B38] text-xs">
                  {visibleExpenses.map((exp) => (
                    <tr key={exp._id} className="hover:bg-[#191720]/70">
                      <td className="py-3 px-6">
                        <p className="font-medium text-white">{exp.title}</p>
                        {exp.notes && (
                          <p className="text-[11px] text-[#77717F] mt-0.5">{exp.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#C9B6FF]">{exp.category}</td>
                      <td className="py-3 px-4 font-mono-num text-[#A6A2AE]">
                        {formatShortDate(exp.expenseDate)}
                      </td>
                      <td className="py-3 px-4 text-[#A6A2AE]">{exp.recordedByName}</td>
                      <td className="py-3 px-6 text-right font-mono-num tabular-nums font-semibold text-white">
                        {formatPHP(exp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading && expenses.length > 0 && pageCount > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-[#302B38] px-5 py-3">
              <span className="text-[11px] text-[#77717F]">
                Showing {safePage * EXPENSE_PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * EXPENSE_PAGE_SIZE, expenses.length)} of {expenses.length} expenses
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage(safePage - 1)}
                  disabled={safePage === 0}
                  aria-label="Previous expense page"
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
                  aria-label="Next expense page"
                  className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Category Analytics */}
        <div className="xl:col-span-4 bg-[#14121A] border border-[#302B38] rounded-md p-6">
          <h2 className="text-base font-semibold text-white">Category Analytics</h2>
          <p className="text-xs text-[#77717F] mt-0.5 mb-5">Share of total expenditure</p>

          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-[#77717F]">Add expenses to inspect category distribution.</p>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((item) => {
                const pct =
                  totalExpenses > 0 ? Math.round((item.total / totalExpenses) * 100) : 0;
                return (
                  <div key={item.category}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-white font-medium">{item.category}</span>
                      <span className="font-mono-num tabular-nums text-[#A6A2AE]">
                        {formatPHP(item.total)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-[#0A0910] border border-[#302B38] rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-[#C9B6FF]"
                        style={{ width: `${Math.max(pct, 3)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Operating Expense"
        subtitle="Logs immediately to Convex expenses and audit logs."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Expense title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Chiller electricity bill"
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Amount (PHP)
              </label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">Date</label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#302B38]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-md border border-[#302B38] text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white"
            >
              {saving ? "Recording..." : "Save Expense"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
