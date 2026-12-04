import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api } from "../services/api";
import type { Product } from "../types";
import { formatDateTime, formatPHP, formatShortDate, getStockStatusMeta } from "../utils/format";
import { MetricCard } from "../components/ui/MetricCard";

export function ProductDetailsPage({
  productId,
  onBack,
  onNotify,
}: {
  productId: string | null;
  onBack: () => void;
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<{
    product: Product;
    adjustments: Array<{
      _id: string;
      adjustmentType: string;
      quantityDelta: number;
      previousQuantity: number;
      newQuantity: number;
      reason: string;
      source: "manual" | "ai_mcp";
      performedByName: string;
      createdAt: number;
    }>;
    saleItems: Array<{
      _id: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
      createdAt: number;
    }>;
  } | null>(null);

  const loadDetail = useCallback(async () => {
    if (!productId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getProductDetail(productId);
      setDetail(res);
    } catch (err) {
      onNotify(
        "error",
        "Unable to load product details",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [productId, onNotify]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (!productId) {
    return (
      <div className="bg-[#14121A] border border-[#302B38] rounded-md p-8 text-center">
        <p className="text-sm text-white font-medium">No product selected</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-md bg-[#FF5B1F] text-xs font-medium text-white"
        >
          Back to Inventory
        </button>
      </div>
    );
  }

  if (loading || !detail) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-56 bg-[#14121A] rounded animate-pulse" />
        <div className="h-40 bg-[#14121A] border border-[#302B38] rounded-md animate-pulse" />
      </div>
    );
  }

  const p = detail.product;
  const margin = p.sellingPrice - p.costPrice;
  const marginPct = p.sellingPrice > 0 ? Math.round((margin / p.sellingPrice) * 100) : 0;
  const statusMeta = getStockStatusMeta(p.quantity, p.minStockLevel);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#A6A2AE] hover:text-white mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Inventory</span>
          </button>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            {p.name}
          </h1>
          <p className="text-xs text-[#A6A2AE] mt-1 font-mono-num">
            {p.sku} · {p.categoryName} · {p.supplier || "Direct Supplier"} ·{" "}
            <span className={statusMeta.colorClass}>{statusMeta.label}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Available Stock"
          value={`${p.quantity} ${p.unit}`}
          subtext={`Minimum threshold: ${p.minStockLevel}`}
          tone={p.quantity <= p.minStockLevel ? "orange" : "lilac"}
        />
        <MetricCard
          label="Selling Price"
          value={formatPHP(p.sellingPrice)}
          subtext={`Cost price: ${formatPHP(p.costPrice)}`}
        />
        <MetricCard
          label="Unit Margin"
          value={`${formatPHP(margin)} (${marginPct}%)`}
          subtext={`Total stock value: ${formatPHP(p.quantity * p.costPrice)}`}
          tone="success"
        />
        <MetricCard
          label="Expiration Date"
          value={formatShortDate(p.expirationDate)}
          subtext={p.isExpiringSoon ? "Approaching within 30 days" : "Batch monitoring"}
          tone={p.isExpiringSoon ? "warning" : "neutral"}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#302B38]">
            <h2 className="text-base font-semibold text-white">Inventory Adjustment History</h2>
            <p className="text-xs text-[#77717F] mt-0.5">
              Manual edits, sales deductions, and AI MCP adjustments
            </p>
          </div>
          {detail.adjustments.length === 0 ? (
            <div className="p-6 text-xs text-[#77717F]">No stock movements recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                    <th className="py-2.5 px-6">Date</th>
                    <th className="py-2.5 px-4">Source</th>
                    <th className="py-2.5 px-4">Reason</th>
                    <th className="py-2.5 px-4 text-right">Delta</th>
                    <th className="py-2.5 px-6 text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#302B38] text-xs">
                  {detail.adjustments.map((adj) => (
                    <tr key={adj._id}>
                      <td className="py-3 px-6 text-[#A6A2AE] font-mono-num">
                        {formatDateTime(adj.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            adj.source === "ai_mcp" ? "text-[#C9B6FF]" : "text-[#A6A2AE]"
                          }
                        >
                          {adj.source === "ai_mcp" ? "AI · MCP" : "Manual"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-white">
                        {adj.reason}
                        <span className="block text-[11px] text-[#77717F]">
                          by {adj.performedByName}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-num tabular-nums font-medium ${
                          adj.quantityDelta >= 0 ? "text-[#68C99A]" : "text-[#F4C76A]"
                        }`}
                      >
                        {adj.quantityDelta >= 0 ? `+${adj.quantityDelta}` : adj.quantityDelta}
                      </td>
                      <td className="py-3 px-6 text-right font-mono-num tabular-nums text-white">
                        {adj.previousQuantity} → {adj.newQuantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#302B38]">
            <h2 className="text-base font-semibold text-white">Recent Line-Item Sales</h2>
            <p className="text-xs text-[#77717F] mt-0.5">Latest units sold from this SKU</p>
          </div>
          {detail.saleItems.length === 0 ? (
            <div className="p-6 text-xs text-[#77717F]">No sales recorded for this product.</div>
          ) : (
            <div className="divide-y divide-[#302B38]">
              {detail.saleItems.map((si) => (
                <div
                  key={si._id}
                  className="px-6 py-3 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="text-white font-medium">
                      {si.quantity} {p.unit} × {formatPHP(si.unitPrice)}
                    </p>
                    <p className="text-[11px] text-[#77717F] font-mono-num">
                      {formatDateTime(si.createdAt)}
                    </p>
                  </div>
                  <p className="font-mono-num tabular-nums font-semibold text-[#C9B6FF]">
                    {formatPHP(si.subtotal)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
