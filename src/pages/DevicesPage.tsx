import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Monitor, RefreshCw } from "lucide-react";
import { api } from "../services/api";
import type { UserDevice } from "../types";
import { formatDateTime } from "../utils/format";

const PAGE_SIZE = 10;

export function DevicesPage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [devices, setDevices] = useState<UserDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.getDevices();
      setDevices(result.devices);
    } catch (error) {
      onNotify("error", "Failed to load devices", error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  const pageCount = Math.max(1, Math.ceil(devices.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visibleDevices = devices.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">Devices</h1>
          <p className="mt-1 text-sm text-[#A6A2AE]">
            Devices and IP addresses recorded when your account signs in.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDevices()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-md border border-[#302B38] bg-[#14121A] px-3 py-2 text-xs text-[#A6A2AE] hover:text-white disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <section className="overflow-hidden rounded-md border border-[#302B38] bg-[#14121A]">
        <header className="border-b border-[#302B38] px-5 py-4">
          <h2 className="text-base font-semibold text-white">Signed-in Devices</h2>
          <p className="mt-1 text-xs text-[#77717F]">Showing sign-ins for your current account.</p>
        </header>
        {loading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-10 animate-pulse rounded bg-[#191720]" />
            ))}
          </div>
        ) : devices.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#77717F]">
            No device sign-ins have been recorded for this account yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="px-5 py-3">Device name</th>
                  <th className="px-4 py-3">IP address</th>
                  <th className="px-4 py-3">First sign-in</th>
                  <th className="px-4 py-3">Last sign-in</th>
                  <th className="px-5 py-3 text-right">Sign-ins</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {visibleDevices.map((device) => (
                  <tr key={device._id} className="hover:bg-[#191720]/70">
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-2 font-medium text-white">
                        <Monitor className="h-4 w-4 text-[#C9B6FF]" /> {device.deviceName}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono-num text-[#A6A2AE]">{device.ipAddress}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono-num text-[#A6A2AE]">
                      {formatDateTime(device.firstSeenAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono-num text-[#A6A2AE]">
                      {formatDateTime(device.lastSeenAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-white">{device.loginCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && devices.length > 0 && (
          <footer className="flex flex-col gap-3 border-t border-[#302B38] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11px] text-[#77717F]">
              Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, devices.length)} of {devices.length} devices
            </span>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(0, current - 1))}
                disabled={safePage === 0}
                aria-label="Previous devices page"
                className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-12 text-center text-[11px] text-[#A6A2AE]">{safePage + 1} / {pageCount}</span>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                disabled={safePage >= pageCount - 1}
                aria-label="Next devices page"
                className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </footer>
        )}
      </section>
    </div>
  );
}
