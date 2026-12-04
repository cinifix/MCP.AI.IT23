export function formatPHP(amount: number | undefined | null): string {
  const value = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatShortDate(input: number | string | undefined): string {
  if (!input) return "—";
  const d = typeof input === "number" ? new Date(input) : new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  return d.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(ts: number | undefined): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getStockStatusMeta(
  quantity: number,
  minStockLevel: number
): { label: string; colorClass: string } {
  if (quantity <= 0) {
    return { label: "Out of stock", colorClass: "text-[#FF5B5B]" };
  }
  if (quantity <= minStockLevel) {
    return { label: "Low stock", colorClass: "text-[#F4C76A]" };
  }
  return { label: "In stock", colorClass: "text-[#68C99A]" };
}
