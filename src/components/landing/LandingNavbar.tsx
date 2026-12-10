import { ArrowRight, Boxes, Menu, X } from "lucide-react";
import { useState } from "react";

export function LandingNavbar({
  onNavigateRoute,
  isAuthenticated,
}: {
  onNavigateRoute: (path: string) => void;
  isAuthenticated: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = (path: string) => {
    setMenuOpen(false);
    onNavigateRoute(path);
  };

  const jumpTo = (id: string) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-white/[0.06] bg-[#0A0910]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-[1360px] items-center justify-between px-5 sm:px-8">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="inline-flex items-center gap-3 rounded-md text-left"
          aria-label="Inventory Management System home"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-[#C9B6FF]/20 bg-[#C9B6FF]/[0.08] text-[#C9B6FF]">
            <Boxes size={21} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span>
            <span className="block max-w-[180px] font-display text-xs font-bold leading-tight tracking-[0.04em] text-white sm:max-w-none sm:text-sm">Inventory Management System</span>
            <span className="mt-0.5 hidden text-[10px] text-[#A6A2AE] sm:block">Manage Smarter. Stock Better.</span>
          </span>
        </button>

        <nav aria-label="Landing page navigation" className="hidden items-center gap-8 md:flex">
          <button onClick={() => jumpTo("features")} className="text-sm text-[#A6A2AE] transition-colors hover:text-white">Features</button>
          <button onClick={() => jumpTo("how-it-works")} className="text-sm text-[#A6A2AE] transition-colors hover:text-white">How it works</button>
          <button onClick={() => jumpTo("about")} className="text-sm text-[#A6A2AE] transition-colors hover:text-white">About</button>
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(isAuthenticated ? "/dashboard" : "/get-started")}
            className="hidden items-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-2.5 text-xs font-semibold text-[#0A0910] transition-colors hover:bg-[#e84f17] sm:inline-flex"
          >
            {isAuthenticated ? "Open workspace" : "Get started"}<ArrowRight size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="grid h-10 w-10 place-items-center rounded-md border border-[#302B38] text-[#A6A2AE] md:hidden"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav aria-label="Mobile landing page navigation" className="border-t border-[#302B38] bg-[#14121A] p-4 md:hidden">
          <div className="mx-auto grid max-w-[1360px] gap-1">
            <button onClick={() => jumpTo("features")} className="rounded px-3 py-3 text-left text-sm text-[#A6A2AE]">Features</button>
            <button onClick={() => jumpTo("how-it-works")} className="rounded px-3 py-3 text-left text-sm text-[#A6A2AE]">How it works</button>
            <button onClick={() => jumpTo("about")} className="rounded px-3 py-3 text-left text-sm text-[#A6A2AE]">About</button>
            <button onClick={() => navigate(isAuthenticated ? "/dashboard" : "/get-started")} className="mt-2 inline-flex items-center justify-center gap-2 rounded-md bg-[#FF5B1F] px-4 py-3 text-sm font-semibold text-[#0A0910]">
              {isAuthenticated ? "Open workspace" : "Get started"}<ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
