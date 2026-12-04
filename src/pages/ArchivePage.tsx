import { useCallback, useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { api } from "../services/api";
import type { ArchivedRecord, Product } from "../types";
import { formatDateTime, formatPHP } from "../utils/format";

export function ArchivePage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [archivedProducts, setArchivedProducts] = useState<Product[]>([]);
  const [archiveEntries, setArchiveEntries] = useState<ArchivedRecord[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-white">
          Archive Management
        </h1>
        <p className="text-sm text-[#A6A2AE] mt-1">
          Review archived SKUs and restore deactivated records back into active catalog.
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
                      {formatDateTime(p.updatedAt)}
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

      {archiveEntries.length > 0 && (
        <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#302B38]">
            <h2 className="text-base font-semibold text-white">Archive Snapshot Ledger</h2>
          </div>
          <div className="divide-y divide-[#302B38]">
            {archiveEntries.map((entry) => (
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
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
