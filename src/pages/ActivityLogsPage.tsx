import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { api } from "../services/api";
import type { ActivityLog } from "../types";
import { formatDateTime } from "../utils/format";

export function ActivityLogsPage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [aiOnly, setAiOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const pageSize = 10;

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getActivityLogs(aiOnly);
      setLogs(res.logs);
    } catch (err) {
      onNotify(
        "error",
        "Failed to load activity logs",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [aiOnly, onNotify]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.affectedRecord.toLowerCase().includes(q) ||
      l.userName.toLowerCase().includes(q)
    );
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visibleLogs = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const firstRow = filtered.length === 0 ? 0 : safePage * pageSize + 1;
  const lastRow = Math.min((safePage + 1) * pageSize, filtered.length);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Activity Logs
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Complete audit trail of manual operations and AI-triggered MCP mutations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#77717F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Filter activity logs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Filter logs..."
              className="pl-9 pr-3 py-2 bg-[#14121A] border border-[#302B38] rounded-md text-xs text-white placeholder-[#77717F] focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div className="flex items-center p-1 bg-[#14121A] border border-[#302B38] rounded-md">
            <button
              type="button"
              onClick={() => {
                setAiOnly(false);
                setPage(0);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded ${
                !aiOnly ? "bg-[#191720] text-[#C9B6FF]" : "text-[#A6A2AE]"
              }`}
            >
              All Events
            </button>
            <button
              type="button"
              onClick={() => {
                setAiOnly(true);
                setPage(0);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded ${
                aiOnly ? "bg-[#191720] text-[#C9B6FF]" : "text-[#A6A2AE]"
              }`}
            >
              AI · MCP Only
            </button>
          </div>
        </div>
      </div>

      <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 bg-[#191720] rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#77717F]">
            No activity records match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="py-3 px-6">Timestamp</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Trigger</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-6">Affected Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {visibleLogs.map((log) => (
                  <tr key={log._id} className="hover:bg-[#191720]/70">
                    <td className="py-3 px-6 font-mono-num text-[#A6A2AE] whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-white font-medium">{log.userName}</p>
                      <p className="text-[11px] text-[#77717F]">{log.userRole}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          log.isAiTriggered
                            ? "text-[#C9B6FF] font-medium"
                            : "text-[#A6A2AE]"
                        }
                      >
                        {log.isAiTriggered ? "AI · MCP" : "Manual"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-white">
                      {log.action}
                      {log.details && (
                        <p className="text-[11px] text-[#77717F] mt-0.5">{log.details}</p>
                      )}
                    </td>
                    <td className="py-3 px-6 font-mono-num text-[#A6A2AE]">
                      {log.affectedRecord}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filtered.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#302B38] px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#77717F]">
              Showing {firstRow}–{lastRow} of {filtered.length} rows
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(0, current - 1))}
                disabled={safePage === 0}
                aria-label="Previous page"
                className="rounded-md border border-[#302B38] p-2 text-[#A6A2AE] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-10 text-center text-xs text-[#A6A2AE]">
                {safePage + 1} / {pageCount}
              </span>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                disabled={safePage >= pageCount - 1}
                aria-label="Next page"
                className="rounded-md border border-[#302B38] p-2 text-[#A6A2AE] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
