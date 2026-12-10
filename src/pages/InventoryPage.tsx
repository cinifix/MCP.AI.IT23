import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Archive, ArrowLeft, ArrowRight, Download, Edit3, Plus, Search, SlidersHorizontal } from "lucide-react";
import { api } from "../services/api";
import type { Category, Product } from "../types";
import { formatPHP, formatShortDate, getStockStatusMeta } from "../utils/format";
import { Modal } from "../components/ui/Modal";
import { openInventoryPdf } from "../utils/inventoryPdf";

const INVENTORY_PAGE_SIZE = 10;
type InventoryDownloadFilter = "all" | "in_stock" | "low_stock" | "out_of_stock" | "expiring_soon";
const PRODUCT_UNITS = [
  "pcs",
  "unit",
  "box",
  "bottle",
  "pack",
  "can",
  "carton",
  "bundle",
  "bar",
  "bag",
  "case",
  "kg",
  "g",
  "liter",
  "ml",
];

const INVENTORY_DOWNLOAD_OPTIONS: Array<{ id: InventoryDownloadFilter; label: string; description: string }> = [
  { id: "all", label: "All products", description: "Every active product in the catalog" },
  { id: "in_stock", label: "In stock", description: "Stock is above its minimum level" },
  { id: "low_stock", label: "Low stock", description: "Positive stock at or below the minimum" },
  { id: "out_of_stock", label: "Out of stock", description: "No units currently available" },
  { id: "expiring_soon", label: "Expiring soon", description: "Products expiring within 30 days" },
];

function filterInventoryProducts(products: Product[], filter: InventoryDownloadFilter): Product[] {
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

const CATEGORY_SKU_PREFIXES: Record<string, string> = {
  beverages: "BEV",
  "pantry staples": "PAN",
  "dairy & chilled": "DRY",
  "snacks & biscuits": "SNK",
  "household & care": "HHD",
};

function makeSkuBase(name: string, categoryName: string): string {
  const categoryKey = categoryName.trim().toLowerCase();
  const categoryPrefix = CATEGORY_SKU_PREFIXES[categoryKey] ||
    categoryName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-zA-Z0-9]+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 3)
      .toUpperCase() || "PRD";
  const productSlug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");

  return `${categoryPrefix}-${productSlug || "PRODUCT"}`;
}

function makeUniqueSku(name: string, categoryName: string, products: Product[], editingId?: string): string {
  const base = makeSkuBase(name, categoryName);
  const existingSkus = new Set(
    products
      .filter((product) => product._id !== editingId)
      .map((product) => product.sku.trim().toUpperCase())
  );
  if (!existingSkus.has(base)) return base;

  let suffix = 2;
  while (existingSkus.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export function InventoryPage({
  onOpenProduct,
  onNotify,
}: {
  onOpenProduct: (productId: string) => void;
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(0);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadFilter, setDownloadFilter] = useState<InventoryDownloadFilter>("all");

  // Add / Edit product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formState, setFormState] = useState({
    name: "",
    sku: "",
    categoryName: "Beverages",
    quantity: "0",
    minStockLevel: "12",
    costPrice: "0",
    sellingPrice: "0",
    unit: "bottle",
    supplier: "",
    expirationDate: "",
  });
  const [savingProduct, setSavingProduct] = useState(false);

  // Archive confirmation
  const [archivingProduct, setArchivingProduct] = useState<Product | null>(null);
  const [savingArchive, setSavingArchive] = useState(false);

  // Stock adjustment modal
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [adjType, setAdjType] = useState<"add" | "subtract" | "set">("add");
  const [adjQty, setAdjQty] = useState("10");
  const [adjReason, setAdjReason] = useState("Supplier restock");
  const [savingAdj, setSavingAdj] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProducts();
      setProducts(res.products);
      setCategories(res.categories);
    } catch (err) {
      onNotify(
        "error",
        "Unable to load inventory",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    setCurrentPage(0);
  }, [search, categoryFilter, statusFilter]);

  useEffect(() => {
    if (!formState.name.trim() || !formState.categoryName.trim()) {
      setFormState((current) => (current.sku ? { ...current, sku: "" } : current));
      return;
    }
    const generatedSku = makeUniqueSku(formState.name, formState.categoryName, products, editingProduct?._id);
    setFormState((current) => (current.sku === generatedSku ? current : { ...current, sku: generatedSku }));
  }, [formState.name, formState.categoryName, products, editingProduct?._id]);

  const filteredProducts = products.filter((product) => {
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      product.name.toLowerCase().includes(query) ||
      product.sku.toLowerCase().includes(query) ||
      product.categoryName.toLowerCase().includes(query);
    const matchesCategory =
      categoryFilter === "all" || product.categoryName.toLowerCase() === categoryFilter.toLowerCase();
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "in_stock" && product.quantity > product.minStockLevel) ||
      (statusFilter === "low_stock" && product.quantity <= product.minStockLevel) ||
      (statusFilter === "expiring_soon" && product.isExpiringSoon);
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const pageCount = Math.ceil(filteredProducts.length / INVENTORY_PAGE_SIZE);
  const safePage = Math.min(currentPage, Math.max(0, pageCount - 1));
  const visibleProducts = filteredProducts.slice(
    safePage * INVENTORY_PAGE_SIZE,
    (safePage + 1) * INVENTORY_PAGE_SIZE
  );
  const exportProducts = filterInventoryProducts(products, downloadFilter);
  const stockSummaryCards = [
    {
      label: "In Stock",
      count: products.filter((product) => product.quantity > product.minStockLevel).length,
      detail: "Above minimum stock level",
      color: "text-[#68C99A]",
    },
    {
      label: "Out of Stock",
      count: products.filter((product) => product.quantity <= 0).length,
      detail: "No units available",
      color: "text-[#FF5B5B]",
    },
    {
      label: "Low Stock",
      count: products.filter(
        (product) => product.quantity > 0 && product.quantity <= product.minStockLevel
      ).length,
      detail: "At or below minimum level",
      color: "text-[#F4C76A]",
    },
    {
      label: "Expiring",
      count: products.filter((product) => product.isExpiringSoon).length,
      detail: "Within the inventory alert window",
      color: "text-[#C9B6FF]",
    },
  ];

  const openAddModal = () => {
    setEditingProduct(null);
    setFormState({
      name: "",
      sku: "",
      categoryName: categories[0]?.name || "Beverages",
      quantity: "0",
      minStockLevel: "15",
      costPrice: "",
      sellingPrice: "",
      unit: "bottle",
      supplier: "",
      expirationDate: "",
    });
    setProductModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFormState({
      name: product.name,
      sku: product.sku,
      categoryName: product.categoryName,
      quantity: String(product.quantity),
      minStockLevel: String(product.minStockLevel),
      costPrice: String(product.costPrice),
      sellingPrice: String(product.sellingPrice),
      unit: product.unit,
      supplier: product.supplier || "",
      expirationDate: product.expirationDate || "",
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      if (editingProduct) {
        await api.updateProduct(editingProduct._id, {
          name: formState.name,
          sku: formState.sku,
          categoryName: formState.categoryName,
          minStockLevel: Number(formState.minStockLevel),
          costPrice: Number(formState.costPrice),
          sellingPrice: Number(formState.sellingPrice),
          unit: formState.unit,
          supplier: formState.supplier || undefined,
          expirationDate: formState.expirationDate || undefined,
        });
        onNotify("success", "Product updated", `${formState.name} saved.`);
      } else {
        await api.createProduct({
          name: formState.name,
          sku: formState.sku,
          categoryName: formState.categoryName,
          quantity: Number(formState.quantity),
          minStockLevel: Number(formState.minStockLevel),
          costPrice: Number(formState.costPrice),
          sellingPrice: Number(formState.sellingPrice),
          unit: formState.unit,
          supplier: formState.supplier || undefined,
          expirationDate: formState.expirationDate || undefined,
        });
        onNotify("success", "Product added", `${formState.name} added to Convex inventory.`);
      }
      setProductModalOpen(false);
      await loadInventory();
    } catch (err) {
      onNotify("error", "Save failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleArchive = async () => {
    if (!archivingProduct) return;
    setSavingArchive(true);
    try {
      await api.archiveProduct(archivingProduct._id);
      onNotify("info", "Product archived", `${archivingProduct.name} moved to Archive.`);
      setArchivingProduct(null);
      await loadInventory();
    } catch (err) {
      onNotify("error", "Archive failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSavingArchive(false);
    }
  };

  const handleDownloadInventory = () => {
    const opened = openInventoryPdf(downloadFilter, exportProducts);
    if (!opened) {
      onNotify("error", "Could not open PDF export", "Allow pop-ups for this site, then try again.");
      return;
    }
    setDownloadModalOpen(false);
    onNotify("info", "Inventory report ready", "Choose Save as PDF in the print dialog to download it.");
  };

  const handleSaveAdjustment = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustProduct) return;
    setSavingAdj(true);
    try {
      const res = await api.adjustInventory(adjustProduct._id, {
        adjustmentType: adjType,
        quantity: Number(adjQty),
        reason: adjReason,
      });
      onNotify(
        "success",
        "Stock updated",
        `${adjustProduct.name}: ${res.previousQuantity} → ${res.newQuantity} ${adjustProduct.unit}(s)`
      );
      setAdjustProduct(null);
      await loadInventory();
    } catch (err) {
      onNotify("error", "Adjustment rejected", err instanceof Error ? err.message : undefined);
    } finally {
      setSavingAdj(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Inventory Catalog
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Manage SKUs, stock thresholds, PHP pricing, and batch expirations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setDownloadModalOpen(true)}
            disabled={loading || products.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-md border border-[#302B38] bg-[#14121A] hover:bg-[#191720] text-xs font-medium text-[#C9B6FF] transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stockSummaryCards.map((card) => (
          <div key={card.label} className="rounded-md border border-[#302B38] bg-[#14121A] p-4 sm:p-5">
            <p className="text-xs text-[#77717F]">{card.label}</p>
            <p className={`mt-2 font-mono-num text-2xl font-semibold ${card.color}`}>
              {loading ? "—" : card.count}
            </p>
            <p className="mt-1 text-[11px] text-[#77717F]">{card.detail}</p>
          </div>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#14121A] border border-[#302B38] rounded-md p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#77717F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search inventory by product name or SKU"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or SKU..."
              className="w-full pl-9 pr-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white placeholder-[#77717F] focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            aria-label="Filter by category"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0A0910] border border-[#302B38] rounded-md overflow-x-auto">
          {[
            { id: "all", label: "All" },
            { id: "in_stock", label: "In Stock" },
            { id: "low_stock", label: "Low Stock" },
            { id: "expiring_soon", label: "Expiring Soon" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? "bg-[#191720] text-[#C9B6FF]"
                  : "text-[#A6A2AE] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 bg-[#191720] rounded animate-pulse" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-white">No matching inventory records</p>
            <p className="text-xs text-[#77717F] mt-1">
              Adjust your search filters or add a new retail product.
            </p>
            {products.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors"
              >
                Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="py-3 px-6">Product & SKU</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Available</th>
                  <th className="py-3 px-4 text-right">Min</th>
                  <th className="py-3 px-4 text-right">Cost (PHP)</th>
                  <th className="py-3 px-4 text-right">Selling (PHP)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Expiration</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {visibleProducts.map((p) => {
                  const statusMeta = getStockStatusMeta(p.quantity, p.minStockLevel);
                  return (
                    <tr key={p._id} className="hover:bg-[#191720]/75 transition-colors">
                      <td className="py-3 px-6">
                        <button
                          type="button"
                          onClick={() => onOpenProduct(p._id)}
                          className="text-left group"
                        >
                          <span className="font-medium text-white group-hover:text-[#C9B6FF] transition-colors">
                            {p.name}
                          </span>
                          <span className="block text-[11px] text-[#77717F] font-mono-num">
                            {p.sku} · {p.unit}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-[#A6A2AE]">{p.categoryName}</td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums font-semibold text-white">
                        {p.quantity}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums text-[#A6A2AE]">
                        {p.minStockLevel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums text-[#A6A2AE]">
                        {formatPHP(p.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums text-white font-medium">
                        {formatPHP(p.sellingPrice)}
                      </td>
                      <td className={`py-3 px-4 font-medium ${statusMeta.colorClass}`}>
                        {statusMeta.label}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-num tabular-nums ${
                          p.isExpiringSoon ? "text-[#F4C76A]" : "text-[#A6A2AE]"
                        }`}
                      >
                        {formatShortDate(p.expirationDate)}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustProduct(p);
                              setAdjType("add");
                              setAdjQty("10");
                              setAdjReason("Supplier restock");
                            }}
                            title="Adjust stock"
                            aria-label={`Adjust stock for ${p.name}`}
                            className="p-1.5 text-[#C9B6FF] hover:bg-[#191720] rounded"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title="Edit product"
                            aria-label={`Edit ${p.name}`}
                            className="p-1.5 text-[#A6A2AE] hover:text-white hover:bg-[#191720] rounded"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setArchivingProduct(p)}
                            title="Archive product"
                            aria-label={`Archive ${p.name}`}
                            className="p-1.5 text-[#77717F] hover:text-[#FF5B5B] hover:bg-[#191720] rounded"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filteredProducts.length > 0 && pageCount > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-[#302B38] px-5 py-3">
            <span className="text-[11px] text-[#77717F]">
              Showing {safePage * INVENTORY_PAGE_SIZE + 1}–
              {Math.min((safePage + 1) * INVENTORY_PAGE_SIZE, filteredProducts.length)} of {filteredProducts.length} products
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage(safePage - 1)}
                disabled={safePage === 0}
                aria-label="Previous inventory page"
                className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-12 text-center text-[11px] text-[#A6A2AE]">
                {safePage + 1} / {pageCount}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage(safePage + 1)}
                disabled={safePage >= pageCount - 1}
                aria-label="Next inventory page"
                className="rounded border border-[#302B38] p-1.5 text-[#A6A2AE] hover:bg-[#191720] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(archivingProduct)}
        onClose={() => {
          if (!savingArchive) setArchivingProduct(null);
        }}
        title="Move product to Archive?"
        subtitle="This product will be removed from the active inventory catalog."
      >
        {archivingProduct && (
          <div className="space-y-5">
            <div className="rounded-md border border-[#302B38] bg-[#0A0910] p-4">
              <p className="text-sm font-semibold text-white">{archivingProduct.name}</p>
              <p className="mt-1 text-xs font-mono-num text-[#A6A2AE]">
                {archivingProduct.sku} · {archivingProduct.categoryName}
              </p>
            </div>
            <p className="text-xs leading-relaxed text-[#A6A2AE]">
              The item will be kept in Archive and can be restored later. Continue?
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setArchivingProduct(null)}
                disabled={savingArchive}
                className="px-4 py-2 rounded-md border border-[#302B38] text-xs font-medium text-[#A6A2AE] hover:text-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleArchive()}
                disabled={savingArchive}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Archive className="h-3.5 w-3.5" />
                {savingArchive ? "Moving to Archive..." : "Move to Archive"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        title="Download Inventory Report"
        subtitle="Choose which active inventory products to include in the branded PDF report."
      >
        <div className="space-y-4">
          <div className="space-y-2" role="radiogroup" aria-label="Inventory report product filter">
            {INVENTORY_DOWNLOAD_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={downloadFilter === option.id}
                onClick={() => setDownloadFilter(option.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-md border px-4 py-3 text-left transition-colors ${
                  downloadFilter === option.id
                    ? "border-[#C9B6FF] bg-[#201b2a]"
                    : "border-[#302B38] bg-[#0A0910] hover:border-[#554b67]"
                }`}
              >
                <span>
                  <span className="block text-xs font-medium text-white">{option.label}</span>
                  <span className="mt-1 block text-[11px] text-[#77717F]">{option.description}</span>
                </span>
                <span className="shrink-0 rounded-full bg-[#191720] px-2.5 py-1 text-[11px] font-mono-num text-[#C9B6FF]">
                  {filterInventoryProducts(products, option.id).length}
                </span>
              </button>
            ))}
          </div>

          <p className="text-[11px] text-[#77717F]">
            Exporting {exportProducts.length} matching product{exportProducts.length === 1 ? "" : "s"}. The PDF includes the Inventory Management System logo, report title, stock values, and all matching rows.
          </p>

          <div className="flex justify-end gap-2.5 border-t border-[#302B38] pt-4">
            <button
              type="button"
              onClick={() => setDownloadModalOpen(false)}
              className="rounded-md border border-[#302B38] px-4 py-2 text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownloadInventory}
              className="inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2 text-xs font-medium text-white hover:bg-[#e84f17]"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
          </div>
        </div>
      </Modal>

      {/* Add / Edit Product Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit ${editingProduct.name}` : "Add New Product"}
        subtitle="All prices are recorded in Philippine Peso (PHP)."
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Product name
              </label>
              <input
                type="text"
                required
                value={formState.name}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                placeholder="Coca-Cola 1L"
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">SKU</label>
              <input
                type="text"
                required
                readOnly
                value={formState.sku}
                placeholder="Generated from product name and category"
                aria-describedby="generated-sku-help"
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-[#A6A2AE] font-mono-num uppercase focus:outline-none focus:border-[#C9B6FF] read-only:cursor-not-allowed"
              />
              <p id="generated-sku-help" className="mt-1 text-[11px] text-[#777281]">Generated automatically; duplicate codes receive a unique suffix.</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">Category</label>
              <select
                required
                value={formState.categoryName}
                onChange={(e) => setFormState({ ...formState, categoryName: e.target.value })}
                className="w-full cursor-pointer px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              >
                {!categories.some((category) => category.name === formState.categoryName) && formState.categoryName && (
                  <option value={formState.categoryName}>{formState.categoryName}</option>
                )}
                {categories.map((category) => (
                  <option key={category._id} value={category.name}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            {!editingProduct && (
              <div>
                <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                  Initial stock quantity
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formState.quantity}
                  onChange={(e) => setFormState({ ...formState, quantity: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Minimum stock level
              </label>
              <input
                type="number"
                min={0}
                required
                value={formState.minStockLevel}
                onChange={(e) => setFormState({ ...formState, minStockLevel: e.target.value })}
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Cost price (PHP)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={formState.costPrice}
                onChange={(e) => setFormState({ ...formState, costPrice: e.target.value })}
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Selling price (PHP)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={formState.sellingPrice}
                onChange={(e) => setFormState({ ...formState, sellingPrice: e.target.value })}
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">Unit</label>
              <select
                required
                value={formState.unit}
                onChange={(e) => setFormState({ ...formState, unit: e.target.value })}
                className="w-full cursor-pointer px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              >
                {!PRODUCT_UNITS.includes(formState.unit.toLowerCase()) && (
                  <option value={formState.unit}>{formState.unit}</option>
                )}
                {PRODUCT_UNITS.map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Expiration date
              </label>
              <input
                type="date"
                value={formState.expirationDate}
                onChange={(e) =>
                  setFormState({ ...formState, expirationDate: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
                Supplier (optional)
              </label>
              <input
                type="text"
                value={formState.supplier}
                onChange={(e) => setFormState({ ...formState, supplier: e.target.value })}
                placeholder="Coca-Cola Beverages PH"
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#302B38]">
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="px-4 py-2 rounded-md border border-[#302B38] text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProduct}
              className="px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white"
            >
              {savingProduct
                ? "Saving..."
                : editingProduct
                ? "Save Changes"
                : "Create Product"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Stock Adjustment Modal */}
      <Modal
        open={Boolean(adjustProduct)}
        onClose={() => setAdjustProduct(null)}
        title={`Adjust Stock · ${adjustProduct?.name ?? ""}`}
        subtitle={`Current available stock: ${adjustProduct?.quantity ?? 0} ${
          adjustProduct?.unit ?? "units"
        }`}
      >
        <form onSubmit={handleSaveAdjustment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Adjustment operation
            </label>
            <select
              value={adjType}
              onChange={(e) => setAdjType(e.target.value as "add" | "subtract" | "set")}
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            >
              <option value="add">Add units (+)</option>
              <option value="subtract">Subtract units (-)</option>
              <option value="set">Set exact count (=)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">Quantity</label>
            <input
              type="number"
              min={0}
              required
              value={adjQty}
              onChange={(e) => setAdjQty(e.target.value)}
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Operational reason
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#302B38]">
            <button
              type="button"
              onClick={() => setAdjustProduct(null)}
              className="px-4 py-2 rounded-md border border-[#302B38] text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAdj}
              className="px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white"
            >
              {savingAdj ? "Applying..." : "Apply Adjustment"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
