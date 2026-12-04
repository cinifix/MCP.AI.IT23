import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Archive, Edit3, Plus, Search, SlidersHorizontal } from "lucide-react";
import { api } from "../services/api";
import type { Category, Product } from "../types";
import { formatPHP, formatShortDate, getStockStatusMeta } from "../utils/format";
import { Modal } from "../components/ui/Modal";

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

  // Stock adjustment modal
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [adjType, setAdjType] = useState<"add" | "subtract" | "set">("add");
  const [adjQty, setAdjQty] = useState("10");
  const [adjReason, setAdjReason] = useState("Supplier restock");
  const [savingAdj, setSavingAdj] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProducts({
        search: search || undefined,
        category: categoryFilter !== "all" ? categoryFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
      });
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
  }, [search, categoryFilter, statusFilter, onNotify]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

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

  const handleArchive = async (product: Product) => {
    try {
      await api.archiveProduct(product._id);
      onNotify("info", "Product archived", `${product.name} moved to Archive.`);
      await loadInventory();
    } catch (err) {
      onNotify("error", "Archive failed", err instanceof Error ? err.message : undefined);
    }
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

        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#14121A] border border-[#302B38] rounded-md p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#77717F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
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
        ) : products.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-white">No matching inventory records</p>
            <p className="text-xs text-[#77717F] mt-1">
              Adjust your search filters or add a new retail product.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors"
            >
              Add First Product
            </button>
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
                {products.map((p) => {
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
                            className="p-1.5 text-[#C9B6FF] hover:bg-[#191720] rounded"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title="Edit product"
                            className="p-1.5 text-[#A6A2AE] hover:text-white hover:bg-[#191720] rounded"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(p)}
                            title="Archive product"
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
      </div>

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
                value={formState.sku}
                onChange={(e) => setFormState({ ...formState, sku: e.target.value })}
                placeholder="BEV-COKE-1L"
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white font-mono-num uppercase focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">Category</label>
              <input
                type="text"
                required
                value={formState.categoryName}
                onChange={(e) => setFormState({ ...formState, categoryName: e.target.value })}
                placeholder="Beverages"
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              />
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
              <input
                type="text"
                required
                value={formState.unit}
                onChange={(e) => setFormState({ ...formState, unit: e.target.value })}
                placeholder="bottle, pack, can"
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              />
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
