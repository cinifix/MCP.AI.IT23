import { useEffect } from "react";
import { X } from "lucide-react";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message?: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), 4500);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const accentText =
    toast.type === "error"
      ? "text-[#FF5B5B]"
      : toast.type === "success"
      ? "text-[#68C99A]"
      : "text-[#C9B6FF]";

  return (
    <div className="pointer-events-auto bg-[#14121A] border border-[#302B38] rounded-md px-4 py-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className={`text-xs font-semibold ${accentText}`}>{toast.title}</p>
        {toast.message && (
          <p className="text-xs text-[#A6A2AE] mt-0.5 leading-relaxed">{toast.message}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="text-[#77717F] hover:text-white transition-colors shrink-0 p-0.5"
        aria-label="Dismiss notification"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
