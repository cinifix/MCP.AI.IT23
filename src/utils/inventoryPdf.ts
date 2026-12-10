import type { Product } from "../types";
import { formatPHP, formatShortDate } from "./format";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function openInventoryPdf(filter: string, products: Product[]): Window | null {
  const labels: Record<string, string> = {
    all: "All Products",
    in_stock: "In Stock Products",
    low_stock: "Low Stock Products",
    out_of_stock: "Out of Stock Products",
    expiring_soon: "Expiring Soon Products",
  };
  const title = labels[filter] ?? labels.all;
  const rows = products
    .map((product) => {
      const status =
        product.quantity <= 0
          ? "Out of stock"
          : product.quantity <= product.minStockLevel
          ? "Low stock"
          : "In stock";
      return `<tr>
        <td>${escapeHtml(product.name)}</td>
        <td>${escapeHtml(product.sku)}</td>
        <td>${escapeHtml(product.categoryName)}</td>
        <td class="numeric">${product.quantity}</td>
        <td class="numeric">${product.minStockLevel}</td>
        <td class="numeric">${escapeHtml(formatPHP(product.costPrice))}</td>
        <td class="numeric">${escapeHtml(formatPHP(product.sellingPrice))}</td>
        <td class="numeric">${escapeHtml(formatPHP(product.quantity * product.costPrice))}</td>
        <td>${escapeHtml(formatShortDate(product.expirationDate))}</td>
        <td>${status}</td>
      </tr>`;
    })
    .join("");
  const totalUnits = products.reduce((sum, product) => sum + product.quantity, 0);
  const inventoryCostValue = products.reduce(
    (sum, product) => sum + product.quantity * product.costPrice,
    0
  );

  const reportWindow = window.open("", "_blank", "width=1100,height=820");
  if (!reportWindow) return null;

  reportWindow.document.open();
  reportWindow.document.write(`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Inventory Management System - ${escapeHtml(title)}</title>
        <style>
          @page { size: A4 landscape; margin: 14mm; }
          * { box-sizing: border-box; }
          body { margin: 0; color: #201b29; font: 11px Arial, sans-serif; }
          .brand { display: flex; align-items: center; gap: 12px; padding-bottom: 14px; border-bottom: 2px solid #ff5b1f; }
          .mark { width: 42px; height: 42px; display: grid; place-items: center; border-radius: 10px; background: #ff5b1f; }
          .brand-name { margin: 0; font-size: 18px; letter-spacing: .08em; }
          .tagline { margin: 4px 0 0; color: #706b78; font-size: 10px; }
          h2 { margin: 20px 0 5px; font-size: 20px; }
          .subtitle, .generated { margin: 0; color: #706b78; }
          .generated { margin-top: 7px; font-size: 10px; }
          .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 17px 0; }
          .metric { padding: 11px 13px; border: 1px solid #dedbe4; border-radius: 7px; }
          .metric span { display: block; color: #706b78; font-size: 10px; }
          .metric strong { display: block; margin-top: 6px; font-size: 15px; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          thead { display: table-header-group; }
          tr { break-inside: avoid; }
          th { padding: 8px 6px; background: #f1eff5; text-align: left; font-size: 9px; }
          td { padding: 7px 6px; border-bottom: 1px solid #e3e0e8; vertical-align: top; overflow-wrap: anywhere; }
          .numeric { text-align: right; white-space: nowrap; }
          footer { margin-top: 20px; padding-top: 8px; border-top: 1px solid #dedbe4; color: #706b78; font-size: 9px; }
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
          <div><h1 class="brand-name">Inventory Management System</h1><p class="tagline">Manage Smarter. Stock Better.</p></div>
        </header>
        <main>
          <h2>${escapeHtml(title)}</h2>
          <p class="subtitle">Active inventory catalog · ${products.length} matching products</p>
          <p class="generated">Generated ${escapeHtml(new Date().toLocaleString())} · All prices in PHP</p>
          <section class="metrics">
            <div class="metric"><span>Products</span><strong>${products.length}</strong></div>
            <div class="metric"><span>Available Units</span><strong>${totalUnits.toLocaleString()}</strong></div>
            <div class="metric"><span>Inventory Value at Cost</span><strong>${escapeHtml(formatPHP(inventoryCostValue))}</strong></div>
          </section>
          <table>
            <thead><tr>
              <th>Product</th><th>SKU</th><th>Category</th><th class="numeric">Available</th>
              <th class="numeric">Minimum</th><th class="numeric">Cost (PHP)</th>
              <th class="numeric">Selling (PHP)</th><th class="numeric">Stock Value (PHP)</th>
              <th>Expiration</th><th>Status</th>
            </tr></thead>
            <tbody>${rows || `<tr><td colspan="10">No products matched this report filter.</td></tr>`}</tbody>
          </table>
        </main>
        <footer>Inventory Management System · Inventory Catalog Report</footer>
        <script>window.addEventListener("load", () => setTimeout(() => window.print(), 300));</script>
      </body>
    </html>`);
  reportWindow.document.close();
  reportWindow.opener = null;
  return reportWindow;
}
