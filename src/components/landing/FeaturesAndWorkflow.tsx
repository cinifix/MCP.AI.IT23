import { ArrowRight, Boxes, ChartNoAxesCombined, ClipboardCheck, Database, ShieldCheck, Sparkles, Truck } from "lucide-react";

const features = [
  { icon: Boxes, title: "Inventory you can act on", copy: "Keep products, stock thresholds, pricing, and expiry dates organized in one clear catalog.", tint: "text-[#C9B6FF] bg-[#C9B6FF]/10" },
  { icon: ChartNoAxesCombined, title: "Sales and expenses together", copy: "Record counter sales and operating costs while your store totals stay connected to the same records.", tint: "text-[#68C99A] bg-[#68C99A]/10" },
  { icon: ClipboardCheck, title: "Reports ready for review", copy: "Review inventory, sales, expenses, investments, and operating profit or loss in one audit workspace.", tint: "text-[#F4C76A] bg-[#F4C76A]/10" },
];

export function MetricsAndCapabilitiesSection({ liveToolsCount, convexReachable }: { liveToolsCount: number | null; convexReachable: boolean }) {
  const metrics = [
    { title: "Database", value: convexReachable ? "Connected" : "Connection status", detail: convexReachable ? "Convex Cloud" : "Checked when available", icon: Database, tone: convexReachable ? "text-[#68C99A]" : "text-[#A6A2AE]" },
    { title: "AI operations", value: liveToolsCount === null ? "MCP tools" : `${liveToolsCount} live tools`, detail: "Streamable HTTP protocol", icon: Sparkles, tone: "text-[#C9B6FF]" },
    { title: "Built for retail", value: "PHP-native", detail: "Philippine Peso reporting", icon: Truck, tone: "text-[#F4C76A]" },
  ];
  return (
    <section className="border-y border-[#302B38]/80 bg-[#14121A]/55 px-5 py-8 sm:px-8">
      <div className="mx-auto grid max-w-[1200px] gap-4 sm:grid-cols-3">
        {metrics.map(({ title, value, detail, icon: Icon, tone }) => <div key={title} className="flex items-center gap-4 rounded-xl border border-[#302B38]/80 bg-[#0A0910]/45 p-4"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/[0.04] ${tone}`}><Icon size={18} /></span><div><p className="text-[10px] uppercase tracking-[0.14em] text-[#8F8B98]">{title}</p><p className={`mt-1 text-sm font-semibold ${tone}`}>{value}</p><p className="mt-0.5 text-[10px] text-[#A6A2AE]">{detail}</p></div></div>)}
      </div>
    </section>
  );
}

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-24 px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-[1200px]">
        <div className="max-w-2xl"><p className="text-xs font-semibold tracking-[0.18em] text-[#C9B6FF]">A CLEAR VIEW OF YOUR OPERATIONS</p><h2 className="mt-4 font-display text-3xl font-bold text-white sm:text-4xl">Everything your store needs<br className="hidden sm:block" /> to stay in control.</h2><p className="mt-4 text-sm leading-7 text-[#A6A2AE]">A focused operations workspace for retail and beverage teams—from daily stock checks to financial review.</p></div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">{features.map(({ icon: Icon, title, copy, tint }) => <article key={title} className="rounded-2xl border border-[#302B38] bg-[#14121A] p-6 transition-colors hover:border-[#5A5067]"><span className={`grid h-11 w-11 place-items-center rounded-xl ${tint}`}><Icon size={20} /></span><h3 className="mt-6 font-display text-lg font-semibold text-white">{title}</h3><p className="mt-3 text-sm leading-6 text-[#A6A2AE]">{copy}</p></article>)}</div>
      </div>
    </section>
  );
}

export function HowItWorksAndAboutSection() {
  const steps = [
    { n: "01", title: "Connect your workspace", text: "Use your administrator account to open your secured store workspace." },
    { n: "02", title: "Keep records current", text: "Record products, sales, expenses, and capital entries against Convex data." },
    { n: "03", title: "Ask and review", text: "Use the AI assistant and audit reports to understand what needs attention." },
  ];
  return (
    <section id="how-it-works" className="scroll-mt-24 border-y border-[#302B38]/80 bg-[#14121A]/45 px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto grid max-w-[1200px] gap-14 lg:grid-cols-[0.8fr_1.2fr] lg:gap-24">
        <div id="about" className="scroll-mt-24"><p className="text-xs font-semibold tracking-[0.18em] text-[#C9B6FF]">HOW IT WORKS</p><h2 className="mt-4 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">A smarter daily rhythm for your store.</h2><p className="mt-5 text-sm leading-7 text-[#A6A2AE]">Inventory Management System brings inventory workflows, sales tracking, operating costs, and tool-grounded AI into a single web workspace. Your operational records remain in Convex Cloud.</p><div className="mt-8 flex items-start gap-3 rounded-xl border border-[#302B38] bg-[#0A0910]/60 p-4"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#C9B6FF]" /><p className="text-xs leading-5 text-[#A6A2AE]">AI inventory changes require confirmation before they are applied.</p></div></div>
        <div className="space-y-3">{steps.map((step) => <article key={step.n} className="grid grid-cols-[52px_1fr] gap-4 rounded-xl border border-[#302B38] bg-[#14121A] p-5 sm:p-6"><span className="font-mono-num text-xs font-semibold text-[#C9B6FF]">{step.n}</span><div><h3 className="text-sm font-semibold text-white">{step.title}</h3><p className="mt-2 text-xs leading-5 text-[#A6A2AE]">{step.text}</p></div></article>)}</div>
      </div>
    </section>
  );
}

export function FinalCtaSection({ onGetStarted }: { onGetStarted: () => void }) {
  return (
    <section className="px-5 py-20 sm:px-8 sm:py-28"><div className="relative mx-auto max-w-[1200px] overflow-hidden rounded-2xl border border-[#494253] bg-[linear-gradient(120deg,#191720,#14121A_55%,#21161A)] px-6 py-12 text-center sm:px-12 sm:py-16"><div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(201,182,255,0.12),transparent_62%)]" /><div className="relative"><p className="text-xs font-semibold tracking-[0.18em] text-[#C9B6FF]">YOUR STORE, IN BETTER VIEW</p><h2 className="mx-auto mt-4 max-w-2xl font-display text-3xl font-bold text-white sm:text-4xl">Bring your inventory and operations together.</h2><p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-[#A6A2AE]">Sign in to your Inventory Management System workspace and take a closer look at your store records.</p><button type="button" onClick={onGetStarted} className="mt-8 inline-flex items-center gap-2 rounded-md bg-[#FF5B1F] px-5 py-3 text-sm font-semibold text-[#0A0910] transition-colors hover:bg-[#e84f17]">Open your workspace <ArrowRight size={16} /></button></div></div></section>
  );
}

export function LandingFooter({ onNavigateRoute }: { onNavigateRoute: (path: string) => void }) {
  return <footer className="border-t border-[#302B38] px-5 py-7 sm:px-8"><div className="mx-auto flex max-w-[1200px] flex-col gap-4 text-xs text-[#8F8B98] sm:flex-row sm:items-center sm:justify-between"><span className="font-semibold tracking-[0.1em] text-[#A6A2AE]">Inventory Management System</span><span>Inventory operations for retail and beverage teams.</span><button type="button" onClick={() => onNavigateRoute("/get-started")} className="self-start text-[#C9B6FF] hover:text-white sm:self-auto">Sign in to workspace <ArrowRight size={13} className="ml-1 inline" /></button></div></footer>;
}
