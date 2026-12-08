import { ArrowDownRight, ArrowUpRight, Boxes, CircleCheck, Package, Sparkles, TrendingUp } from "lucide-react";

const previewProducts = [
  { name: "Coca-Cola 1L", sku: "BEV-COKE-1L", stock: "24", tone: "text-[#68C99A]", bar: "w-[78%] bg-[#68C99A]" },
  { name: "Fresh Milk 1L", sku: "DRY-MILK-1L", stock: "08", tone: "text-[#F4C76A]", bar: "w-[32%] bg-[#F4C76A]" },
  { name: "Pancit Canton", sku: "PAN-LMPC-60", stock: "42", tone: "text-[#68C99A]", bar: "w-[88%] bg-[#68C99A]" },
];

export function HeroInventoryScene() {
  return (
    <div className="landing-visual-enter relative mx-auto w-full max-w-[690px]">
      <div aria-hidden="true" className="absolute -inset-8 rounded-[40px] bg-[radial-gradient(ellipse_at_center,rgba(139,106,220,0.18),transparent_68%)] blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border border-[#494253] bg-[#14121A]/95 shadow-[0_32px_100px_rgba(0,0,0,0.48)]">
        <div className="flex items-center justify-between border-b border-[#302B38] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#C9B6FF]/10 text-[#C9B6FF]"><Boxes size={18} /></span>
            <div><p className="text-xs font-semibold text-white">Inventory overview</p><p className="mt-0.5 text-[10px] text-[#A6A2AE]">Store operations preview</p></div>
          </div>
          <span className="rounded-full border border-[#C9B6FF]/20 bg-[#C9B6FF]/[0.07] px-2.5 py-1 text-[10px] text-[#C9B6FF]">PREVIEW</span>
        </div>

        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:p-5">
          <div className="rounded-xl border border-[#302B38] bg-[#0A0910]/70 p-4">
            <div className="flex items-center justify-between"><Package size={15} className="text-[#A6A2AE]" /><ArrowUpRight size={14} className="text-[#68C99A]" /></div>
            <p className="mt-4 font-mono-num text-2xl font-semibold text-white">124</p><p className="mt-1 text-[10px] text-[#A6A2AE]">Active products</p>
          </div>
          <div className="rounded-xl border border-[#302B38] bg-[#0A0910]/70 p-4">
            <div className="flex items-center justify-between"><TrendingUp size={15} className="text-[#A6A2AE]" /><ArrowUpRight size={14} className="text-[#68C99A]" /></div>
            <p className="mt-4 font-mono-num text-2xl font-semibold text-[#C9B6FF]">₱18.4k</p><p className="mt-1 text-[10px] text-[#A6A2AE]">Sales this week</p>
          </div>
          <div className="col-span-2 rounded-xl border border-[#302B38] bg-[#0A0910]/70 p-4 sm:col-span-1">
            <div className="flex items-center justify-between"><Sparkles size={15} className="text-[#C9B6FF]" /><span className="flex items-center gap-1 text-[10px] text-[#68C99A]"><CircleCheck size={12} /> Live insights</span></div>
            <p className="mt-4 text-sm font-semibold text-white">Stock health</p><p className="mt-1 text-[10px] text-[#A6A2AE]">3 items need attention</p>
          </div>
        </div>

        <div className="mx-4 mb-4 overflow-hidden rounded-xl border border-[#302B38] bg-[#0A0910]/65 sm:mx-5 sm:mb-5">
          <div className="flex items-center justify-between border-b border-[#302B38] px-4 py-3"><p className="text-[11px] font-semibold text-white">Stock at a glance</p><span className="text-[10px] text-[#A6A2AE]">Sample data</span></div>
          {previewProducts.map((product, index) => (
            <div key={product.sku} className={`px-4 py-3 ${index < previewProducts.length - 1 ? "border-b border-[#302B38]/70" : ""}`}>
              <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate text-[11px] font-medium text-white">{product.name}</p><p className="mt-0.5 font-mono-num text-[9px] text-[#8F8B98]">{product.sku}</p></div><div className="flex items-center gap-3"><span className={`font-mono-num text-xs font-semibold ${product.tone}`}>{product.stock}</span>{index === 1 ? <ArrowDownRight size={14} className="text-[#F4C76A]" /> : <ArrowUpRight size={14} className="text-[#68C99A]" />}</div></div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#302B38]"><div className={`h-full rounded-full ${product.bar}`} /></div>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="absolute -right-3 top-[18%] -z-10 h-24 w-24 rounded-full border border-[#C9B6FF]/10" />
      <div aria-hidden="true" className="absolute -bottom-5 left-[14%] -z-10 h-16 w-16 rounded-full border border-[#FF5B1F]/20" />
    </div>
  );
}
