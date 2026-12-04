import { useCallback, useEffect, useState } from "react";
import { Database, RefreshCw } from "lucide-react";
import { api } from "../services/api";
import type { AiStatusResponse, User } from "../types";

export function SettingsPage({
  currentUser,
  onNotify,
}: {
  currentUser: User;
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [status, setStatus] = useState<{
    app: string;
    currency: string;
    convexConfigured: boolean;
    convexReachable: boolean;
    convexError?: string;
    geminiConfigured: boolean;
    mcp: AiStatusResponse;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSystemStatus();
      setStatus(res);
    } catch (err) {
      onNotify(
        "error",
        "Diagnostics failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await api.seedCatalog();
      if (res.seeded) {
        onNotify(
          "success",
          "Sample Store Seeded",
          `Added ${res.productsCreated ?? 12} Retail & Beverage products.`
        );
      } else {
        onNotify("info", "Catalog Not Empty", res.message);
      }
    } catch (err) {
      onNotify("error", "Seeding failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Settings & Integration Diagnostics
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Store configuration, role permissions, and live Convex / MCP connectivity checks.
          </p>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          className="flex items-center gap-2 px-3.5 py-2 rounded-md border border-[#302B38] bg-[#14121A] hover:bg-[#191720] text-xs font-medium text-white"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Diagnostics</span>
        </button>
      </div>

      {/* Store & Role Summary */}
      <div className="bg-[#14121A] border border-[#302B38] rounded-md p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">Workspace Profile</h2>
        <div className="grid sm:grid-cols-3 gap-6 pt-2 text-xs">
          <div>
            <p className="text-[#77717F]">Store Domain</p>
            <p className="text-white font-medium mt-1">Retail & Beverage Store</p>
          </div>
          <div>
            <p className="text-[#77717F]">Reporting Currency</p>
            <p className="text-[#C9B6FF] font-mono-num font-medium mt-1">
              Philippine Peso (PHP / ₱)
            </p>
          </div>
          <div>
            <p className="text-[#77717F]">Active Operator</p>
            <p className="text-white font-medium mt-1">
              {currentUser.name} · {currentUser.role}
            </p>
          </div>
        </div>
      </div>

      {/* Live Infrastructure Checks */}
      <div className="bg-[#14121A] border border-[#302B38] rounded-md p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">
          Backend, MCP & Convex Health
        </h2>

        {loading || !status ? (
          <div className="h-24 bg-[#191720] rounded animate-pulse" />
        ) : (
          <div className="divide-y divide-[#302B38] text-xs">
            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-white font-medium">Convex Cloud Database</p>
                <p className="text-[#77717F]">
                  {status.convexError ||
                    "Configured via server-side CONVEX_URL environment variable"}
                </p>
              </div>
              <span
                className={`font-medium ${
                  status.convexReachable ? "text-[#68C99A]" : "text-[#FF5B5B]"
                }`}
              >
                {status.convexReachable ? "Reachable" : "Unavailable"}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-white font-medium">Custom MCP Server (Streamable HTTP)</p>
                <p className="text-[#77717F] font-mono-num">
                  {status.mcp.serverUrl} · {status.mcp.tools.length} registered tools
                </p>
              </div>
              <span
                className={`font-medium ${
                  status.mcp.connected ? "text-[#68C99A]" : "text-[#FF5B5B]"
                }`}
              >
                {status.mcp.connected ? "Connected" : "Disconnected"}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-white font-medium">Gemini Orchestrator (Server-Side)</p>
                <p className="text-[#77717F]">
                  Managed via server environment secrets (Settings &gt; Secrets)
                </p>
              </div>
              <span
                className={`font-medium ${
                  status.geminiConfigured ? "text-[#68C99A]" : "text-[#F4C76A]"
                }`}
              >
                {status.geminiConfigured ? "Ready" : "Missing Secret"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Catalog Seeding Utility */}
      <div className="bg-[#14121A] border border-[#302B38] rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Retail & Beverage Sample Catalog
          </h2>
          <p className="text-xs text-[#A6A2AE] mt-1">
            Seeds 12 realistic retail SKUs (Coca-Cola 1L, chilled milk, snacks), sample sales,
            expenses, and investments if your Convex products table is currently empty.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSeed}
          disabled={seeding}
          className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white shrink-0"
        >
          <Database className="w-3.5 h-3.5" />
          <span>{seeding ? "Seeding..." : "Seed Sample Catalog"}</span>
        </button>
      </div>
    </div>
  );
}
