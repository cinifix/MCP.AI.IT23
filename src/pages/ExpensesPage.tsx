import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Archive, ArrowLeft, ArrowRight, MoreVertical, Pencil, Plus } from "lucide-react";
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
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Expense | null>(null);
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Utilities");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadExpenses = useCallback(async (notifyFailure = false) => {
    try {
      const res = await api.getExpenses();
      setExpenses(res.activeExpenses ?? res.expenses.filter((expense) => !expense.archivedAt));
      setTotalExpenses(res.totalExpenses);
      setCategoryBreakdown(res.categoryBreakdown);
    } catch (err) {
      // Polling failures should not repeatedly interrupt the user. The initial
      // request below reports errors; subsequent requests keep the last data visible.
      console.error("Failed to refresh expenses", err);
      if (notifyFailure) {
        onNotify(
          "error",
          "Failed to load expenses",
          err instanceof Error ? err.message : undefined
        );
      }
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    let requestInFlight = false;

    const refresh = async () => {
      if (requestInFlight || document.visibilityState === "hidden") return;
      requestInFlight = true;
      try {
        await loadExpenses(true);
      } finally {
        requestInFlight = false;
      }
    };

    // The API reads from Convex. Refresh periodically so changes made elsewhere
    // (including another signed-in session) appear without reloading the page.
    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 5000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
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
      const payload = {
        title,
        category,
        amount: Number(amount),
        expenseDate,
        notes: notes || undefined,
      };
      if (editingExpense) {
        await api.updateExpense(editingExpense._id, payload);
        onNotify("success", "Expense updated", `${title} (${formatPHP(Number(amount))})`);
      } else {
        await api.createExpense(payload);
        onNotify("success", "Expense recorded", `${title} (${formatPHP(Number(amount))})`);
      }
      setModalOpen(false);
      setEditingExpense(null);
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

  const openCreateModal = () => {
    setEditingExpense(null);
    setTitle("");
    setCategory("Utilities");
    setAmount("");
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (expense: Expense) => {
    setOpenActionMenu(null);
    setEditingExpense(expense);
    setTitle(expense.title);
    setCategory(expense.category);
    setAmount(String(expense.amount));
    setExpenseDate(expense.expenseDate);
    setNotes(expense.notes ?? "");
    setModalOpen(true);
  };

  const handleArchiveExpense = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      await api.archiveExpense(archiveTarget._id);
      onNotify("success", "Expense archived", `${archiveTarget.title} moved to Archive.`);
      setArchiveTarget(null);
      await loadExpenses();
    } catch (err) {
      onNotify("error", "Archive failed", err instanceof Error ? err.message : undefined);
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
          onClick={openCreateModal}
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
                    <th className="py-3 px-4 text-right">Actions</th>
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
                      <td className="py-3 px-4 text-right">
                        <div className="relative inline-block">
                          <button
                            type="button"
                            onClick={() => setOpenActionMenu((current) => current === exp._id ? null : exp._id)}
                            aria-label={`Actions for ${exp.title}`}
                            aria-expanded={openActionMenu === exp._id}
                            className="rounded p-1.5 text-[#77717F] hover:bg-[#191720] hover:text-white"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                          {openActionMenu === exp._id && (
                            <div className="absolute right-0 z-20 mt-1 w-36 rounded-md border border-[#302B38] bg-[#191720] p-1 text-left shadow-xl">
                              <button
                                type="button"
                                onClick={() => openEditModal(exp)}
                                className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-[#D8D3E0] hover:bg-[#25212D] hover:text-white"
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenActionMenu(null);
                                  setArchiveTarget(exp);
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
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        title={editingExpense ? "Edit Operating Expense" : "Record Operating Expense"}
        subtitle={editingExpense ? "Update this expense record." : "Logs immediately to Convex expenses and audit logs."}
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
              {saving ? (editingExpense ? "Saving..." : "Recording...") : (editingExpense ? "Save Changes" : "Save Expense")}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title="Archive Expense"
        subtitle="The expense will be hidden from Expense History and kept in the Archive."
      >
        <div className="space-y-5">
          <p className="text-sm text-[#D8D3E0]">
            Archive <span className="font-semibold text-white">{archiveTarget?.title}</span> for {archiveTarget ? formatPHP(archiveTarget.amount) : ""}?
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
              onClick={() => void handleArchiveExpense()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2 text-xs font-medium text-white hover:bg-[#e84f17] disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" /> {saving ? "Archiving..." : "Archive Expense"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
