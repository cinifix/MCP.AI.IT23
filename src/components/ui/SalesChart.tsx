import { useState } from "react";
import { formatPHP } from "../../utils/format";

interface ChartPoint {
  date: string;
  sales: number;
  transactions: number;
}

export function SalesChart({ data }: { data: ChartPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-[#77717F]">
        No sales transactions recorded in the last 14 days.
      </div>
    );
  }

  const maxSales = Math.max(...data.map((d) => d.sales), 100);
  const width = 760;
  const height = 210;
  const padLeft = 64;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const points = data.map((d, i) => {
    const x = padLeft + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const y = padTop + plotH - (d.sales / maxSales) * plotH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const yTicks = [0, 0.5, 1].map((ratio) => ({
    value: Math.round(maxSales * ratio),
    y: padTop + plotH - ratio * plotH,
  }));

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-56 overflow-visible"
        role="img"
        aria-label="14-day sales performance chart"
        aria-describedby="sales-chart-data"
      >
        <defs>
          <linearGradient id="lilacSalesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C9B6FF" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#C9B6FF" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              y1={t.y}
              x2={width - padRight}
              y2={t.y}
              stroke="#302B38"
              strokeWidth="1"
              strokeDasharray={i === 0 ? undefined : "3 3"}
            />
            <text
              x={padLeft - 8}
              y={t.y + 4}
              textAnchor="end"
              fill="#8F8B98"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              ₱{t.value.toLocaleString()}
            </text>
          </g>
        ))}

        <path d={areaPath} fill="url(#lilacSalesFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#C9B6FF"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {points.map((p, idx) => {
          const isHovered = hoveredIdx === idx;
          const showLabel = idx === 0 || idx === points.length - 1 || idx % 3 === 0;
          return (
            <g key={p.date}>
              {showLabel && (
                <text
                  x={p.x}
                  y={height - 6}
                  textAnchor="middle"
                  fill="#8F8B98"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {p.date.slice(5)}
                </text>
              )}
              {isHovered && (
                <line
                  x1={p.x}
                  y1={padTop}
                  x2={p.x}
                  y2={padTop + plotH}
                  stroke="#C9B6FF"
                  strokeOpacity="0.45"
                  strokeWidth="1"
                />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 5 : 3}
                fill={isHovered ? "#FF5B1F" : "#C9B6FF"}
                stroke="#0A0910"
                strokeWidth="1.5"
              />
              <rect
                x={p.x - plotW / (data.length * 2)}
                y={padTop}
                width={Math.max(plotW / data.length, 18)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="absolute top-2 right-2 bg-[#191720] border border-[#302B38] rounded px-3 py-2 text-xs pointer-events-none">
          <p className="text-[#A6A2AE] font-mono-num">{hovered.date}</p>
          <p className="text-white font-semibold font-mono-num mt-0.5">
            {formatPHP(hovered.sales)}
          </p>
          <p className="text-[#77717F] mt-0.5">
            {hovered.transactions} {hovered.transactions === 1 ? "transaction" : "transactions"}
          </p>
        </div>
      )}
      <table id="sales-chart-data" className="sr-only">
        <caption>Daily sales and transaction counts for the last 14 days</caption>
        <thead>
          <tr><th scope="col">Date</th><th scope="col">Sales</th><th scope="col">Transactions</th></tr>
        </thead>
        <tbody>
          {data.map((point) => (
            <tr key={point.date}>
              <th scope="row">{point.date}</th>
              <td>{formatPHP(point.sales)}</td>
              <td>{point.transactions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
