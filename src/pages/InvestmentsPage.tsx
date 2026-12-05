import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import { api } from "../services/api";
import type { Investment } from "../types";
import { formatPHP, formatShortDate } from "../utils/format";
import { MetricCard } from "../components/ui/MetricCard";
import { Modal } from "../components/ui/Modal";

const INVESTMENT_PAGE_SIZE = 10;

export function InvestmentsPage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [totalInvestments, setTotalInvestments] = useState(0);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [investorOrSource, setInvestorOrSource] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [investmentDate, setInvestmentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [saving, setSaving] = useState(false);

  const loadInvestments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getInvestments();
      setInvestments(res.investments);
      setTotalInvestments(res.totalInvestments);
    } catch (err) {
      onNotify(
        "error",
        "Failed to load investments",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadInvestments();
  }, [loadInvestments]);

  const pageCount = Math.ceil(investments.length / INVESTMENT_PAGE_SIZE);
  const safePage = Math.min(currentPage, Math.max(0, pageCount - 1));
  const visibleInvestments = investments.slice(
    safePage * INVESTMENT_PAGE_SIZE,
    (safePage + 1) * INVESTMENT_PAGE_SIZE
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createInvestment({
        investorOrSource,
        amount: Number(amount),
        description,
        investmentDate,
      });
      onNotify(
        "success",
        "Investment recorded",
        `${investorOrSource} (${formatPHP(Number(amount))})`
      );
      setModalOpen(false);
      setInvestorOrSource("");
      setAmount("");
      setDescription("");
      setCurrentPage(0);
      await loadInvestments();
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
            Investment Management
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Monitor store capital injections, equipment funding, and inventory financing in PHP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Record Investment</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Total Capital Invested"
          value={formatPHP(totalInvestments)}
          subtext="Cumulative recorded capital"
          tone="lilac"
        />
        <MetricCard
          label="Capital Entries"
          value={String(investments.length)}
          subtext="Funding records in Convex"
        />
        <MetricCard
          label="Latest Contribution"
          value={investments[0] ? formatPHP(investments[0].amount) : "₱0.00"}
          subtext={investments[0]?.investorOrSource || "No contributions yet"}
          tone="success"
        />
      </div>

      <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#302B38]">
          <h2 className="text-base font-semibold text-white">Investment History</h2>
        </div>
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 bg-[#191720] rounded animate-pulse" />
            ))}
          </div>
        ) : investments.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#77717F]">
            No capital investments recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="py-3 px-6">Source / Investor</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Recorded By</th>
                  <th className="py-3 px-6 text-right">Amount (PHP)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {visibleInvestments.map((inv) => (
                  <tr key={inv._id} className="hover:bg-[#191720]/70">
                    <td className="py-3 px-6 font-medium text-white">
                      {inv.investorOrSource}
                    </td>
                    <td className="py-3 px-4 text-[#A6A2AE]">{inv.description}</td>
                    <td className="py-3 px-4 font-mono-num text-[#A6A2AE]">
                      {formatShortDate(inv.investmentDate)}
                    </td>
                    <td className="py-3 px-4 text-[#A6A2AE]">{inv.recordedByName}</td>
                    <td className="py-3 px-6 text-right font-mono-num tabular-nums font-semibold text-[#C9B6FF]">
                      {formatPHP(inv.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && investments.length > 0 && pageCount > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-[#302B38] px-5 py-3">
            <span className="text-[11px] text-[#77717F]">
              Showing {safePage * INVESTMENT_PAGE_SIZE + 1}–
              {Math.min((safePage + 1) * INVESTMENT_PAGE_SIZE, investments.length)} of {investments.length} investments
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage(safePage - 1)}
                disabled={safePage === 0}
                aria-label="Previous investment page"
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
                aria-label="Next investment page"
                className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Capital Investment"
        subtitle="Add new working capital or equipment funding in PHP."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Investor or funding source
            </label>
            <input
              type="text"
              required
              value={investorOrSource}
              onChange={(e) => setInvestorOrSource(e.target.value)}
              placeholder="Owner Working Capital"
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">Date</label>
              <input
                type="date"
                required
                value={investmentDate}
                onChange={(e) => setInvestmentDate(e.target.value)}
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cold beverage chiller expansion and Q4 stock build"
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
              {saving ? "Saving..." : "Save Investment"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
