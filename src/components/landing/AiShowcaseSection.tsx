import { ArrowRight, Bot, Check, Database, Sparkles, Wrench } from "lucide-react";

export function AiShowcaseSection({ onGetStarted }: { onGetStarted: () => void }) {
  return (
    <section className="px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto grid max-w-[1200px] items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-[#C9B6FF]">AI THAT WORKS WITH YOUR STORE</p>
          <h2 className="mt-4 max-w-xl font-display text-3xl font-bold leading-tight text-white sm:text-4xl">Ask a question.<br /><span className="text-[#C9B6FF]">Get an answer grounded in your data.</span></h2>
          <p className="mt-5 max-w-lg text-sm leading-7 text-[#A6A2AE]">Inventory Management System connects natural-language requests to inventory and sales tools through MCP, then returns answers from your live Convex records.</p>
          <ul className="mt-7 space-y-3 text-sm text-[#D7D3DE]">
            <li className="flex items-center gap-3"><Check size={16} className="text-[#68C99A]" /> Check stock and upcoming expirations</li>
            <li className="flex items-center gap-3"><Check size={16} className="text-[#68C99A]" /> Review sales summaries and product trends</li>
            <li className="flex items-center gap-3"><Check size={16} className="text-[#68C99A]" /> Confirm inventory changes before they are applied</li>
          </ul>
          <button type="button" onClick={onGetStarted} className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-[#C9B6FF] hover:text-white">Explore the workspace <ArrowRight size={16} /></button>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#494253] bg-[#14121A] shadow-[0_24px_80px_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-3 border-b border-[#302B38] px-5 py-4"><span className="grid h-9 w-9 place-items-center rounded-lg bg-[#C9B6FF]/10 text-[#C9B6FF]"><Bot size={18} /></span><div><p className="text-xs font-semibold text-white">Inventory Assistant</p><p className="mt-0.5 text-[10px] text-[#A6A2AE]">Grounded in your store tools</p></div><span className="ml-auto h-2 w-2 rounded-full bg-[#68C99A]" /></div>
          <div className="space-y-4 p-5 sm:p-6">
            <div className="ml-auto max-w-[85%] rounded-xl border border-[#302B38] bg-[#191720] p-4"><p className="text-[10px] text-[#8F8B98]">You</p><p className="mt-2 text-xs leading-5 text-white">Which products are running low this week?</p></div>
            <div className="max-w-[94%] rounded-xl border border-[#302B38] bg-[#0A0910] p-4"><div className="flex items-center gap-2 text-[10px] font-semibold text-[#C9B6FF]"><Sparkles size={13} /> Inventory Assistant</div><p className="mt-3 text-xs leading-5 text-[#D7D3DE]">I’ll check your current stock against each product’s minimum level.</p><div className="mt-4 space-y-2 rounded-lg border border-[#302B38] bg-[#14121A] p-3"><div className="flex items-center gap-2 text-[10px] text-[#A6A2AE]"><Wrench size={12} className="text-[#C9B6FF]" /> Tool: get_low_stock_products</div><div className="flex items-center gap-2 text-[10px] text-[#A6A2AE]"><Database size={12} className="text-[#C9B6FF]" /> Source: Convex inventory records</div></div></div>
            <p className="flex items-center gap-2 text-[10px] text-[#8F8B98]"><span className="h-1.5 w-1.5 rounded-full bg-[#68C99A]" /> Tool-based answers from connected records</p>
          </div>
        </div>
      </div>
    </section>
  );
}
