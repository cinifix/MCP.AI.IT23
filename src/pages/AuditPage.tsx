import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Download, FileBarChart2, RefreshCw } from "lucide-react";
import { api } from "../services/api";
import type { Expense, Investment, Product, Sale } from "../types";
import { formatDateTime, formatPHP, formatShortDate } from "../utils/format";
import { Modal } from "../components/ui/Modal";
import { openInventoryPdf } from "../utils/inventoryPdf";

type AuditReport = "overview" | "inventory" | "sales" | "expenses" | "investments";
type ReportTable = {
  columns: string[];
  rows: string[][];
  rightAlignedColumns: number[];
};

const REPORT_PAGE_SIZE = 5;
type InventoryPdfFilter = "all" | "in_stock" | "low_stock" | "out_of_stock" | "expiring_soon";
type DatePdfPreset = "custom" | "today" | "weekly" | "monthly";

const INVENTORY_PDF_OPTIONS: Array<{ id: InventoryPdfFilter; label: string; description: string }> = [
  { id: "all", label: "All products", description: "Every active product in the catalog" },
  { id: "in_stock", label: "In stock", description: "Stock is above its minimum level" },
  { id: "low_stock", label: "Low stock", description: "Positive stock at or below the minimum" },
  { id: "out_of_stock", label: "Out of stock", description: "No units currently available" },
  { id: "expiring_soon", label: "Expiring soon", description: "Products expiring within 30 days" },
];

function filterProductsForPdf(products: Product[], filter: InventoryPdfFilter): Product[] {
  switch (filter) {
    case "in_stock":
      return products.filter((product) => product.quantity > product.minStockLevel);
    case "low_stock":
      return products.filter(
        (product) => product.quantity > 0 && product.quantity <= product.minStockLevel
      );
    case "out_of_stock":
      return products.filter((product) => product.quantity <= 0);
    case "expiring_soon":
      return products.filter((product) => product.isExpiringSoon);
    default:
      return products;
  }
}

function localDateKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPresetRange(preset: Exclude<DatePdfPreset, "custom">): { from: string; to: string } {
  const today = new Date();
  const from = new Date(today);
  if (preset === "weekly") from.setDate(from.getDate() - 6);
  if (preset === "monthly") from.setDate(from.getDate() - 29);
  return { from: localDateKey(from.getTime()), to: localDateKey(today.getTime()) };
}

function describeDateRange(from: string, to: string): string {
  if (!from && !to) return "All available history";
  return `${from || "Beginning"} to ${to || "Today"}`;
}
const REPORT_TABS: Array<{ id: AuditReport; label: string }> = [
  { id: "overview", label: "Overall" },
  { id: "inventory", label: "Inventory" },
  { id: "sales", label: "Sales" },
  { id: "expenses", label: "Expenses" },
  { id: "investments", label: "Investments" },
];

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function openPrintablePdf(
  reportTitle: string,
  subtitle: string,
  rows: string[][],
  columns: string[],
  metrics: Array<{ label: string; value: string }> = []
): Window | null {
  const reportWindow = window.open("", "_blank", "width=1100,height=820");
  if (!reportWindow) return null;

  const metricMarkup = metrics.length
    ? `<section class="metrics">${metrics
        .map(
          (metric) =>
            `<div class="metric"><span>${escapeHtml(metric.label)}</span><strong>${escapeHtml(metric.value)}</strong></div>`
        )
        .join("")}</section>`
    : "";
  const tableMarkup = columns.length
    ? `<table><thead><tr>${columns
        .map((column) => `<th>${escapeHtml(column)}</th>`)
        .join("")}</tr></thead><tbody>${rows
        .map(
          (row) =>
            `<tr>${columns
              .map((_, index) => `<td>${escapeHtml(row[index] ?? "")}</td>`)
              .join("")}</tr>`
        )
        .join("")}</tbody></table>`
    : "";

  reportWindow.document.open();
  reportWindow.document.write(`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Inventory Management System - ${escapeHtml(reportTitle)}</title>
        <style>
          @page { size: A4 landscape; margin: 16mm; }
          * { box-sizing: border-box; }
          body { margin: 0; color: #201b29; font: 12px Arial, sans-serif; }
          .brand { display: flex; align-items: center; gap: 12px; padding-bottom: 16px; border-bottom: 2px solid #ff5b1f; }
          .mark { width: 42px; height: 42px; display: grid; place-items: center; border-radius: 10px; background: #ff5b1f; }
          .brand-name { margin: 0; font-size: 18px; letter-spacing: .08em; }
          .brand-tagline { margin: 4px 0 0; color: #706b78; font-size: 10px; }
          h2 { margin: 22px 0 5px; font-size: 20px; }
          .subtitle { margin: 0; color: #706b78; }
          .generated { margin: 8px 0 18px; color: #706b78; font-size: 10px; }
          .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 20px 0; }
          .metric { padding: 12px; border: 1px solid #dedbe4; border-radius: 7px; break-inside: avoid; }
          .metric span { display: block; color: #706b78; font-size: 10px; }
          .metric strong { display: block; margin-top: 7px; font-size: 17px; }
          table { width: 100%; border-collapse: collapse; margin-top: 18px; }
          thead { display: table-header-group; }
          tr { break-inside: avoid; }
          th { padding: 9px 8px; background: #f1eff5; text-align: left; font-size: 10px; }
          td { padding: 9px 8px; border-bottom: 1px solid #e3e0e8; vertical-align: top; overflow-wrap: anywhere; }
          footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #dedbe4; color: #706b78; font-size: 9px; }
        </style>
      </head>
      <body>
        <header class="brand">
          <div class="mark" aria-label="Inventory Management System logo">
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M4 7.5 13 3l9 4.5v11L13 23l-9-4.5v-11Z" stroke="white" stroke-width="1.8" stroke-linejoin="round"/>
              <path d="M4.5 7.8 13 12l8.5-4.2M13 12v10" stroke="white" stroke-width="1.8" stroke-linejoin="round"/>
              <path d="M8 10v4m4-2v5m4-7v4" stroke="white" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
          </div>
          <div><h1 class="brand-name">Inventory Management System</h1><p class="brand-tagline">Manage Smarter. Stock Better.</p></div>
        </header>
        <main>
          <h2>${escapeHtml(reportTitle)}</h2>
          <p class="subtitle">${escapeHtml(subtitle)}</p>
          <p class="generated">Generated ${escapeHtml(new Date().toLocaleString())}</p>
          ${metricMarkup}
          ${tableMarkup}
        </main>
        <footer>Inventory Management System · Inventory and Retail Operations Report · All amounts in PHP</footer>
        <script>window.addEventListener("load", () => setTimeout(() => window.print(), 300));</script>
      </body>
    </html>`);
  reportWindow.document.close();
  reportWindow.opener = null;
  return reportWindow;
}

export function AuditPage({
  onNotify,
}: {
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [activeReport, setActiveReport] = useState<AuditReport>("overview");
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [inventoryPdfModalOpen, setInventoryPdfModalOpen] = useState(false);
  const [inventoryPdfFilter, setInventoryPdfFilter] = useState<InventoryPdfFilter>("all");
  const [salesPdfModalOpen, setSalesPdfModalOpen] = useState(false);
  const [salesDateFrom, setSalesDateFrom] = useState("");
  const [salesDateTo, setSalesDateTo] = useState("");
  const [salesPdfPreset, setSalesPdfPreset] = useState<DatePdfPreset>("custom");
  const [expensePdfModalOpen, setExpensePdfModalOpen] = useState(false);
  const [expenseDateFrom, setExpenseDateFrom] = useState("");
  const [expenseDateTo, setExpenseDateTo] = useState("");
  const [expensePdfPreset, setExpensePdfPreset] = useState<DatePdfPreset>("custom");
  const [investmentPdfModalOpen, setInvestmentPdfModalOpen] = useState(false);
  const [investmentDateFrom, setInvestmentDateFrom] = useState("");
  const [investmentDateTo, setInvestmentDateTo] = useState("");
  const [investmentPdfPreset, setInvestmentPdfPreset] = useState<DatePdfPreset>("custom");

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const [productResult, salesResult, expenseResult, investmentResult] = await Promise.all([
        api.getProducts(),
        api.getSales("all"),
        api.getExpenses(),
        api.getInvestments(),
      ]);
      setProducts(productResult.products);
      setSales(salesResult.sales);
      setExpenses(expenseResult.expenses);
      setInvestments(investmentResult.investments);
    } catch (error) {
      onNotify("error", "Unable to load audit reports", error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  useEffect(() => {
    setPage(0);
  }, [activeReport]);

  const activeSales = sales.filter((sale) => sale.archivedAt === undefined);
  const activeExpenses = expenses.filter((expense) => expense.archivedAt === undefined);
  const activeInvestments = investments.filter((investment) => investment.archivedAt === undefined);
  const totalSales = activeSales.reduce((total, sale) => total + sale.totalAmount, 0);
  const totalExpenses = activeExpenses.reduce((total, expense) => total + expense.amount, 0);
  const totalInvestments = activeInvestments.reduce((total, investment) => total + investment.amount, 0);
  const remainingInvestment = totalInvestments - totalExpenses;
  const inventoryValue = products.reduce(
    (total, product) => total + product.quantity * product.costPrice,
    0
  );
  const inventoryStatusCards = [
    {
      label: "In Stock",
      count: products.filter((product) => product.quantity > product.minStockLevel).length,
      tone: "text-[#68C99A]",
      detail: "Above minimum stock level",
    },
    {
      label: "Out of Stock",
      count: products.filter((product) => product.quantity <= 0).length,
      tone: "text-[#FF5B5B]",
      detail: "No units available",
    },
    {
      label: "Low Stock",
      count: products.filter(
        (product) => product.quantity > 0 && product.quantity <= product.minStockLevel
      ).length,
      tone: "text-[#F4C76A]",
      detail: "At or below minimum level",
    },
    {
      label: "Expiring",
      count: products.filter((product) => product.isExpiringSoon).length,
      tone: "text-[#C9B6FF]",
      detail: "Within the inventory alert window",
    },
  ];
  const netProfit = totalSales - totalExpenses;
  const profitStatus = netProfit > 0 ? "Profit" : netProfit < 0 ? "Loss" : "Break-even";
  const profitColor =
    netProfit > 0 ? "text-[#68C99A]" : netProfit < 0 ? "text-[#FF5B5B]" : "text-[#A6A2AE]";
  const formattedProfit = `${netProfit > 0 ? "+" : netProfit < 0 ? "-" : ""}${formatPHP(Math.abs(netProfit))}`;

  let reportTable: ReportTable = { columns: [], rows: [], rightAlignedColumns: [] };
  if (activeReport === "inventory") {
    reportTable = {
      columns: ["Product", "SKU", "Category", "Available", "Minimum", "Cost (PHP)", "Selling (PHP)", "Stock Value (PHP)", "Expiration", "Status"],
      rows: products.map((product) => [
        product.name,
        product.sku,
        product.categoryName,
        String(product.quantity),
        String(product.minStockLevel),
        formatPHP(product.costPrice),
        formatPHP(product.sellingPrice),
        formatPHP(product.quantity * product.costPrice),
        formatShortDate(product.expirationDate),
        product.quantity <= 0
          ? "Out of stock"
          : product.quantity <= product.minStockLevel
          ? "Low stock"
          : "In stock",
      ]),
      rightAlignedColumns: [3, 4, 5, 6, 7],
    };
  } else if (activeReport === "sales") {
    reportTable = {
      columns: ["Sale Reference", "Date", "Recorded By", "Items", "Payment", "Total (PHP)"],
      rows: activeSales.map((sale) => [
        sale.saleNumber,
        formatDateTime(sale.createdAt),
        sale.recordedByName,
        (sale.items ?? []).map((item) => `${item.productName} x${item.quantity}`).join(", ") || "—",
        sale.paymentMethod.toUpperCase(),
        formatPHP(sale.totalAmount),
      ]),
      rightAlignedColumns: [5],
    };
  } else if (activeReport === "expenses") {
    reportTable = {
      columns: ["Expense", "Category", "Date", "Recorded By", "Amount (PHP)"],
      rows: activeExpenses.map((expense) => [
        expense.title,
        expense.category,
        formatShortDate(expense.expenseDate),
        expense.recordedByName,
        formatPHP(expense.amount),
      ]),
      rightAlignedColumns: [4],
    };
  } else if (activeReport === "investments") {
    reportTable = {
      columns: ["Source / Investor", "Description", "Date", "Recorded By", "Amount (PHP)"],
      rows: activeInvestments.map((investment) => [
        investment.investorOrSource,
        investment.description,
        formatShortDate(investment.investmentDate),
        investment.recordedByName,
        formatPHP(investment.amount),
      ]),
      rightAlignedColumns: [4],
    };
  }

  const pageCount = Math.ceil(reportTable.rows.length / REPORT_PAGE_SIZE);
  const safePage = Math.min(page, Math.max(0, pageCount - 1));
  const visibleRows = reportTable.rows.slice(
    safePage * REPORT_PAGE_SIZE,
    (safePage + 1) * REPORT_PAGE_SIZE
  );
  const currentTab = REPORT_TABS.find((tab) => tab.id === activeReport)!;
  const metrics = [
    { label: `Overall ${profitStatus}`, value: formattedProfit },
    { label: "Total Sales", value: formatPHP(totalSales) },
    { label: "Total Investments", value: formatPHP(totalInvestments) },
    { label: "Total Expenses", value: formatPHP(totalExpenses) },
    { label: "Remaining Investment (Investments − Expenses)", value: formatPHP(remainingInvestment) },
    { label: "Inventory Cost Value", value: formatPHP(inventoryValue) },
  ];
  const inventoryPdfProducts = filterProductsForPdf(products, inventoryPdfFilter);
  const salesInDateRange = activeSales.filter((sale) => {
    const date = localDateKey(sale.createdAt);
    return (!salesDateFrom || date >= salesDateFrom) && (!salesDateTo || date <= salesDateTo);
  });
  const invalidSalesDateRange = Boolean(salesDateFrom && salesDateTo && salesDateFrom > salesDateTo);
  const expensesInDateRange = activeExpenses.filter(
    (expense) => (!expenseDateFrom || expense.expenseDate >= expenseDateFrom) &&
      (!expenseDateTo || expense.expenseDate <= expenseDateTo)
  );
  const investmentsInDateRange = activeInvestments.filter(
    (investment) => (!investmentDateFrom || investment.investmentDate >= investmentDateFrom) &&
      (!investmentDateTo || investment.investmentDate <= investmentDateTo)
  );
  const invalidExpenseDateRange = Boolean(expenseDateFrom && expenseDateTo && expenseDateFrom > expenseDateTo);
  const invalidInvestmentDateRange = Boolean(
    investmentDateFrom && investmentDateTo && investmentDateFrom > investmentDateTo
  );

  const handleDownload = () => {
    if (activeReport === "inventory") {
      setInventoryPdfModalOpen(true);
      return;
    }
    if (activeReport === "sales") {
      setSalesPdfModalOpen(true);
      return;
    }
    if (activeReport === "expenses") {
      setExpensePdfModalOpen(true);
      return;
    }
    if (activeReport === "investments") {
      setInvestmentPdfModalOpen(true);
      return;
    }

    const descriptions: Record<AuditReport, string> = {
      overview: "Overall business summary. Profit or loss is calculated as total sales minus total operating expenses. Capital investments are shown separately and are not counted as income.",
      inventory: "Active inventory quantities, stock thresholds, pricing, and cost valuation.",
      sales: "All recorded sales transactions and their line items.",
      expenses: "All recorded operating expense entries.",
      investments: "All recorded capital investment entries.",
    };
    const printable = openPrintablePdf(
      `${currentTab.label} Report`,
      descriptions[activeReport],
      reportTable.rows,
      reportTable.columns,
      activeReport === "overview" ? metrics : []
    );
    if (!printable) {
      onNotify("error", "Could not open PDF export", "Allow pop-ups for this site, then try again.");
      return;
    }
    onNotify("info", "Report ready", "Choose Save as PDF in the print dialog to download this report.");
  };

  const handleDownloadInventoryPdf = () => {
    const printable = openInventoryPdf(inventoryPdfFilter, inventoryPdfProducts);
    if (!printable) {
      onNotify("error", "Could not open PDF export", "Allow pop-ups for this site, then try again.");
      return;
    }
    setInventoryPdfModalOpen(false);
    onNotify("info", "Inventory report ready", "Choose Save as PDF in the print dialog to download it.");
  };

  const handleDownloadSalesPdf = () => {
    if (invalidSalesDateRange) return;

    const rows = salesInDateRange.map((sale) => [
      sale.saleNumber,
      formatDateTime(sale.createdAt),
      sale.recordedByName,
      (sale.items ?? []).map((item) => `${item.productName} x${item.quantity}`).join(", ") || "—",
      sale.paymentMethod.toUpperCase(),
      formatPHP(sale.totalAmount),
    ]);
    const rangeLabel = describeDateRange(salesDateFrom, salesDateTo);
    const salesTotal = salesInDateRange.reduce((sum, sale) => sum + sale.totalAmount, 0);
    const printable = openPrintablePdf(
      "Sales Report",
      `Sales transactions for ${rangeLabel}.`,
      rows,
      reportTable.columns,
      [
        { label: "Transactions", value: String(salesInDateRange.length) },
        { label: "Sales Total", value: formatPHP(salesTotal) },
      ]
    );
    if (!printable) {
      onNotify("error", "Could not open PDF export", "Allow pop-ups for this site, then try again.");
      return;
    }
    setSalesPdfModalOpen(false);
    onNotify("info", "Sales report ready", "Choose Save as PDF in the print dialog to download this date range.");
  };

  const handleDownloadExpensePdf = () => {
    if (invalidExpenseDateRange) return;
    const rows = expensesInDateRange.map((expense) => [
      expense.title,
      expense.category,
      formatShortDate(expense.expenseDate),
      expense.recordedByName,
      formatPHP(expense.amount),
    ]);
    const total = expensesInDateRange.reduce((sum, expense) => sum + expense.amount, 0);
    const printable = openPrintablePdf(
      "Expenses Report",
      `Operating expenses for ${describeDateRange(expenseDateFrom, expenseDateTo)}.`,
      rows,
      reportTable.columns,
      [
        { label: "Expense Entries", value: String(expensesInDateRange.length) },
        { label: "Expense Total", value: formatPHP(total) },
      ]
    );
    if (!printable) {
      onNotify("error", "Could not open PDF export", "Allow pop-ups for this site, then try again.");
      return;
    }
    setExpensePdfModalOpen(false);
    onNotify("info", "Expense report ready", "Choose Save as PDF in the print dialog to download this date range.");
  };

  const handleDownloadInvestmentPdf = () => {
    if (invalidInvestmentDateRange) return;
    const rows = investmentsInDateRange.map((investment) => [
      investment.investorOrSource,
      investment.description,
      formatShortDate(investment.investmentDate),
      investment.recordedByName,
      formatPHP(investment.amount),
    ]);
    const total = investmentsInDateRange.reduce((sum, investment) => sum + investment.amount, 0);
    const printable = openPrintablePdf(
      "Investments Report",
      `Capital investments for ${describeDateRange(investmentDateFrom, investmentDateTo)}.`,
      rows,
      reportTable.columns,
      [
        { label: "Investment Entries", value: String(investmentsInDateRange.length) },
        { label: "Investment Total", value: formatPHP(total) },
      ]
    );
    if (!printable) {
      onNotify("error", "Could not open PDF export", "Allow pop-ups for this site, then try again.");
      return;
    }
    setInvestmentPdfModalOpen(false);
    onNotify("info", "Investment report ready", "Choose Save as PDF in the print dialog to download this date range.");
  };

  const setSalesDatePreset = (preset: Exclude<DatePdfPreset, "custom">) => {
    const range = getPresetRange(preset);
    setSalesDateFrom(range.from);
    setSalesDateTo(range.to);
    setSalesPdfPreset(preset);
  };

  const setExpenseDatePreset = (preset: Exclude<DatePdfPreset, "custom">) => {
    const range = getPresetRange(preset);
    setExpenseDateFrom(range.from);
    setExpenseDateTo(range.to);
    setExpensePdfPreset(preset);
  };

  const setInvestmentDatePreset = (preset: Exclude<DatePdfPreset, "custom">) => {
    const range = getPresetRange(preset);
    setInvestmentDateFrom(range.from);
    setInvestmentDateTo(range.to);
    setInvestmentPdfPreset(preset);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-[#C9B6FF]">
            <FileBarChart2 className="h-4 w-4" /> Audit & Reports
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">Business Audit</h1>
          <p className="mt-1 text-sm text-[#A6A2AE]">Review and export inventory and financial records.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadReports()}
            disabled={loading}
            aria-label="Refresh audit reports"
            className="rounded-md border border-[#302B38] bg-[#14121A] p-2.5 text-[#A6A2AE] hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#e84f17] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Download PDF
          </button>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-md border border-[#302B38] bg-[#14121A] p-1">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveReport(tab.id)}
            className={`whitespace-nowrap rounded px-4 py-2 text-xs font-medium transition-colors ${
              activeReport === tab.id
                ? "bg-[#211c2a] text-[#C9B6FF]"
                : "text-[#A6A2AE] hover:bg-[#191720] hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeReport === "overview" ? (
        <section className="space-y-4">
          <div className="rounded-lg border border-[#302B38] bg-gradient-to-br from-[#191621] to-[#121017] p-6 sm:p-8">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#A6A2AE]">Overall Profit / Loss</p>
            <p className={`mt-3 font-mono-num text-3xl font-semibold sm:text-4xl ${profitColor}`}>
              {loading ? "Loading..." : formattedProfit}
            </p>
            <p className="mt-3 text-xs text-[#77717F]">
              Calculation: Active sales − active operating expenses. Archived records remain available in detailed reports.
            </p>
            {!loading && (
              <p className={`mt-2 text-xs font-medium ${profitColor}`}>
                {profitStatus === "Break-even" ? "No profit or loss" : `Your business is currently at a ${profitStatus.toLowerCase()}.`}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
            {metrics.slice(1).map((metric) => (
              <div key={metric.label} className="rounded-md border border-[#302B38] bg-[#14121A] p-5">
                <p className="text-xs text-[#77717F]">{metric.label}</p>
                <p className="mt-2 font-mono-num text-xl font-semibold text-white">
                  {loading ? "—" : metric.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
        {activeReport === "inventory" && (
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {inventoryStatusCards.map((card) => (
              <div key={card.label} className="rounded-md border border-[#302B38] bg-[#14121A] p-4 sm:p-5">
                <p className="text-xs text-[#77717F]">{card.label}</p>
                <p className={`mt-2 font-mono-num text-2xl font-semibold ${card.tone}`}>
                  {loading ? "—" : card.count}
                </p>
                <p className="mt-1 text-[11px] text-[#77717F]">{card.detail}</p>
              </div>
            ))}
          </div>
        )}
        <section className="overflow-hidden rounded-md border border-[#302B38] bg-[#14121A]">
          <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[#302B38] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-white">{currentTab.label} Report</h2>
              <p className="mt-1 text-xs text-[#77717F]">{reportTable.rows.length} active records</p>
            </div>
            <span className="text-[11px] text-[#77717F]">Amounts shown in PHP</span>
          </header>
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: REPORT_PAGE_SIZE }).map((_, index) => (
                <div key={index} className="h-10 animate-pulse rounded bg-[#191720]" />
              ))}
            </div>
          ) : reportTable.rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#77717F]">No {currentTab.label.toLowerCase()} records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                    {reportTable.columns.map((column) => (
                      <th key={column} className="whitespace-nowrap px-4 py-3 first:pl-5 last:pr-5">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#302B38] text-xs">
                  {visibleRows.map((row, rowIndex) => (
                    <tr key={`${safePage}-${rowIndex}`} className="hover:bg-[#191720]/70">
                      {row.map((value, columnIndex) => (
                        <td
                          key={`${columnIndex}-${value}`}
                          title={value}
                          className={`max-w-64 px-4 py-3 text-[#A6A2AE] first:pl-5 last:pr-5 ${
                            reportTable.rightAlignedColumns.includes(columnIndex)
                              ? "whitespace-nowrap text-right font-mono-num tabular-nums"
                              : "min-w-32"
                          }`}
                        >
                          <span className="line-clamp-2 break-words">{value || "—"}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading && pageCount > 1 && (
            <footer className="flex items-center justify-between gap-3 border-t border-[#302B38] px-5 py-3">
              <span className="text-[11px] text-[#77717F]">
                Showing {safePage * REPORT_PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * REPORT_PAGE_SIZE, reportTable.rows.length)} of {reportTable.rows.length} rows
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage(safePage - 1)}
                  disabled={safePage === 0}
                  aria-label="Previous report page"
                  className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-12 text-center text-[11px] text-[#A6A2AE]">{safePage + 1} / {pageCount}</span>
                <button
                  type="button"
                  onClick={() => setPage(safePage + 1)}
                  disabled={safePage >= pageCount - 1}
                  aria-label="Next report page"
                  className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </footer>
          )}
        </section>
        </div>
      )}

      <Modal
        open={inventoryPdfModalOpen}
        onClose={() => setInventoryPdfModalOpen(false)}
        title="Download Inventory Report"
        subtitle="Choose which active inventory products to include in the PDF."
      >
        <div className="space-y-4">
          <div className="space-y-2" role="radiogroup" aria-label="Inventory PDF filter">
            {INVENTORY_PDF_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={inventoryPdfFilter === option.id}
                onClick={() => setInventoryPdfFilter(option.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-md border px-4 py-3 text-left transition-colors ${
                  inventoryPdfFilter === option.id
                    ? "border-[#C9B6FF] bg-[#201b2a]"
                    : "border-[#302B38] bg-[#0A0910] hover:border-[#554b67]"
                }`}
              >
                <span>
                  <span className="block text-xs font-medium text-white">{option.label}</span>
                  <span className="mt-1 block text-[11px] text-[#77717F]">{option.description}</span>
                </span>
                <span className="shrink-0 rounded-full bg-[#191720] px-2.5 py-1 text-[11px] font-mono-num text-[#C9B6FF]">
                  {filterProductsForPdf(products, option.id).length}
                </span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#77717F]">
            Exporting {inventoryPdfProducts.length} matching product{inventoryPdfProducts.length === 1 ? "" : "s"}. The PDF includes every matching row, independent of the on-screen page.
          </p>
          <div className="flex justify-end gap-2.5 border-t border-[#302B38] pt-4">
            <button
              type="button"
              onClick={() => setInventoryPdfModalOpen(false)}
              className="rounded-md border border-[#302B38] px-4 py-2 text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownloadInventoryPdf}
              className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2 text-xs font-medium text-white hover:bg-[#e84f17]"
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={salesPdfModalOpen}
        onClose={() => setSalesPdfModalOpen(false)}
        title="Download Sales Report"
        subtitle="Choose an optional date range. Leave both dates blank to include all sales history."
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-medium text-[#A6A2AE]">Quick date range</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "today", label: "Today", detail: "Today’s sales" },
                { id: "weekly", label: "Weekly Sales", detail: "Last 7 days" },
                { id: "monthly", label: "Monthly Sales", detail: "Last 30 days" },
              ] as const).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={salesPdfPreset === preset.id}
                  onClick={() => setSalesDatePreset(preset.id)}
                  className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                    salesPdfPreset === preset.id
                      ? "border-[#C9B6FF] bg-[#201b2a]"
                      : "border-[#302B38] bg-[#0A0910] hover:border-[#554b67]"
                  }`}
                >
                  <span className="block text-xs font-medium text-white">{preset.label}</span>
                  <span className="mt-1 block text-[10px] text-[#77717F]">{preset.detail}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sales-report-from" className="mb-1 block text-xs font-medium text-[#A6A2AE]">
                From date
              </label>
              <input
                id="sales-report-from"
                type="date"
                value={salesDateFrom}
                max={salesDateTo || undefined}
                onChange={(event) => {
                  setSalesDateFrom(event.target.value);
                  setSalesPdfPreset("custom");
                }}
                className="w-full rounded-md border border-[#B9ADCC] bg-[#F3F0F7] px-3 py-2 text-xs text-[#201B29] [color-scheme:light] focus:border-[#8F72C7] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="sales-report-to" className="mb-1 block text-xs font-medium text-[#A6A2AE]">
                To date
              </label>
              <input
                id="sales-report-to"
                type="date"
                value={salesDateTo}
                min={salesDateFrom || undefined}
                onChange={(event) => {
                  setSalesDateTo(event.target.value);
                  setSalesPdfPreset("custom");
                }}
                className="w-full rounded-md border border-[#B9ADCC] bg-[#F3F0F7] px-3 py-2 text-xs text-[#201B29] [color-scheme:light] focus:border-[#8F72C7] focus:outline-none"
              />
            </div>
          </div>
          <div className="rounded-md border border-[#302B38] bg-[#0A0910] p-3 text-xs">
            {invalidSalesDateRange ? (
              <p className="text-[#FF5B5B]">The start date must be on or before the end date.</p>
            ) : (
              <p className="text-[#A6A2AE]">
                {salesInDateRange.length} transaction{salesInDateRange.length === 1 ? "" : "s"} match this date range.
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2.5 border-t border-[#302B38] pt-4">
            <button
              type="button"
              onClick={() => setSalesPdfModalOpen(false)}
              className="rounded-md border border-[#302B38] px-4 py-2 text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownloadSalesPdf}
              disabled={invalidSalesDateRange}
              className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2 text-xs font-medium text-white hover:bg-[#e84f17] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={expensePdfModalOpen}
        onClose={() => setExpensePdfModalOpen(false)}
        title="Download Expenses Report"
        subtitle="Choose a date range. Leave both dates blank to include all expense history."
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-medium text-[#A6A2AE]">Quick date range</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "today", label: "Today", detail: "Today's expenses" },
                { id: "weekly", label: "Weekly", detail: "Last 7 days" },
                { id: "monthly", label: "Monthly", detail: "Last 30 days" },
              ] as const).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={expensePdfPreset === preset.id}
                  onClick={() => setExpenseDatePreset(preset.id)}
                  className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                    expensePdfPreset === preset.id
                      ? "border-[#C9B6FF] bg-[#201b2a]"
                      : "border-[#302B38] bg-[#0A0910] hover:border-[#554b67]"
                  }`}
                >
                  <span className="block text-xs font-medium text-white">{preset.label}</span>
                  <span className="mt-1 block text-[10px] text-[#77717F]">{preset.detail}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="expense-report-from" className="mb-1 block text-xs font-medium text-[#A6A2AE]">From date</label>
              <input
                id="expense-report-from"
                type="date"
                value={expenseDateFrom}
                max={expenseDateTo || undefined}
                onChange={(event) => {
                  setExpenseDateFrom(event.target.value);
                  setExpensePdfPreset("custom");
                }}
                className="w-full rounded-md border border-[#B9ADCC] bg-[#F3F0F7] px-3 py-2 text-xs text-[#201B29] [color-scheme:light] focus:border-[#8F72C7] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="expense-report-to" className="mb-1 block text-xs font-medium text-[#A6A2AE]">To date</label>
              <input
                id="expense-report-to"
                type="date"
                value={expenseDateTo}
                min={expenseDateFrom || undefined}
                onChange={(event) => {
                  setExpenseDateTo(event.target.value);
                  setExpensePdfPreset("custom");
                }}
                className="w-full rounded-md border border-[#B9ADCC] bg-[#F3F0F7] px-3 py-2 text-xs text-[#201B29] [color-scheme:light] focus:border-[#8F72C7] focus:outline-none"
              />
            </div>
          </div>
          <div className="rounded-md border border-[#302B38] bg-[#0A0910] p-3 text-xs">
            {invalidExpenseDateRange ? (
              <p className="text-[#FF5B5B]">The start date must be on or before the end date.</p>
            ) : (
              <p className="text-[#A6A2AE]">{expensesInDateRange.length} expense{expensesInDateRange.length === 1 ? "" : "s"} match this date range.</p>
            )}
          </div>
          <div className="flex justify-end gap-2.5 border-t border-[#302B38] pt-4">
            <button type="button" onClick={() => setExpensePdfModalOpen(false)} className="rounded-md border border-[#302B38] px-4 py-2 text-xs font-medium text-[#A6A2AE] hover:text-white">Cancel</button>
            <button type="button" onClick={handleDownloadExpensePdf} disabled={invalidExpenseDateRange} className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2 text-xs font-medium text-white hover:bg-[#e84f17] disabled:cursor-not-allowed disabled:opacity-50">
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={investmentPdfModalOpen}
        onClose={() => setInvestmentPdfModalOpen(false)}
        title="Download Investments Report"
        subtitle="Choose a date range. Leave both dates blank to include all investment history."
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-medium text-[#A6A2AE]">Quick date range</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "today", label: "Today", detail: "Today's investments" },
                { id: "weekly", label: "Weekly", detail: "Last 7 days" },
                { id: "monthly", label: "Monthly", detail: "Last 30 days" },
              ] as const).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={investmentPdfPreset === preset.id}
                  onClick={() => setInvestmentDatePreset(preset.id)}
                  className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                    investmentPdfPreset === preset.id
                      ? "border-[#C9B6FF] bg-[#201b2a]"
                      : "border-[#302B38] bg-[#0A0910] hover:border-[#554b67]"
                  }`}
                >
                  <span className="block text-xs font-medium text-white">{preset.label}</span>
                  <span className="mt-1 block text-[10px] text-[#77717F]">{preset.detail}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="investment-report-from" className="mb-1 block text-xs font-medium text-[#A6A2AE]">From date</label>
              <input
                id="investment-report-from"
                type="date"
                value={investmentDateFrom}
                max={investmentDateTo || undefined}
                onChange={(event) => {
                  setInvestmentDateFrom(event.target.value);
                  setInvestmentPdfPreset("custom");
                }}
                className="w-full rounded-md border border-[#B9ADCC] bg-[#F3F0F7] px-3 py-2 text-xs text-[#201B29] [color-scheme:light] focus:border-[#8F72C7] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="investment-report-to" className="mb-1 block text-xs font-medium text-[#A6A2AE]">To date</label>
              <input
                id="investment-report-to"
                type="date"
                value={investmentDateTo}
                min={investmentDateFrom || undefined}
                onChange={(event) => {
                  setInvestmentDateTo(event.target.value);
                  setInvestmentPdfPreset("custom");
                }}
                className="w-full rounded-md border border-[#B9ADCC] bg-[#F3F0F7] px-3 py-2 text-xs text-[#201B29] [color-scheme:light] focus:border-[#8F72C7] focus:outline-none"
              />
            </div>
          </div>
          <div className="rounded-md border border-[#302B38] bg-[#0A0910] p-3 text-xs">
            {invalidInvestmentDateRange ? (
              <p className="text-[#FF5B5B]">The start date must be on or before the end date.</p>
            ) : (
              <p className="text-[#A6A2AE]">{investmentsInDateRange.length} investment{investmentsInDateRange.length === 1 ? "" : "s"} match this date range.</p>
            )}
          </div>
          <div className="flex justify-end gap-2.5 border-t border-[#302B38] pt-4">
            <button type="button" onClick={() => setInvestmentPdfModalOpen(false)} className="rounded-md border border-[#302B38] px-4 py-2 text-xs font-medium text-[#A6A2AE] hover:text-white">Cancel</button>
            <button type="button" onClick={handleDownloadInvestmentPdf} disabled={invalidInvestmentDateRange} className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2 text-xs font-medium text-white hover:bg-[#e84f17] disabled:cursor-not-allowed disabled:opacity-50">
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
