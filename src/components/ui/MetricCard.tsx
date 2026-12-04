export function MetricCard({
  label,
  value,
  subtext,
  tone = "neutral",
  onClick,
}: {
  label: string;
  value: string;
  subtext?: string;
  tone?: "neutral" | "lilac" | "orange" | "warning" | "danger" | "success";
  onClick?: () => void;
}) {
  const valueToneClass =
    tone === "lilac"
      ? "text-[#C9B6FF]"
      : tone === "orange"
      ? "text-[#FF5B1F]"
      : tone === "warning"
      ? "text-[#F4C76A]"
      : tone === "danger"
      ? "text-[#FF5B5B]"
      : tone === "success"
      ? "text-[#68C99A]"
      : "text-white";

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`text-left bg-[#14121A] border border-[#302B38] rounded-md px-5 py-4 transition-colors ${
        onClick ? "hover:bg-[#191720] hover:border-[#463F52] cursor-pointer" : ""
      }`}
    >
      <p className="text-xs font-medium text-[#A6A2AE]">{label}</p>
      <p className={`text-2xl font-semibold mt-2 font-mono-num tabular-nums ${valueToneClass}`}>
        {value}
      </p>
      {subtext && <p className="text-xs text-[#77717F] mt-1.5">{subtext}</p>}
    </Wrapper>
  );
}
