import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { api } from "../services/api";
import { LandingNavbar } from "../components/landing/LandingNavbar";
import { HeroInventoryScene } from "../components/landing/HeroInventoryScene";
import { AiShowcaseSection } from "../components/landing/AiShowcaseSection";
import {
  FeaturesSection,
  FinalCtaSection,
  HowItWorksAndAboutSection,
  LandingFooter,
  MetricsAndCapabilitiesSection,
} from "../components/landing/FeaturesAndWorkflow";

export function LandingPage({
  onNavigateRoute,
  isAuthenticated = false,
}: {
  onNavigateRoute: (path: string) => void;
  isAuthenticated?: boolean;
}) {
  const [liveToolsCount, setLiveToolsCount] = useState<number | null>(null);
  const [convexReachable, setConvexReachable] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getSystemStatus()
      .then((status) => {
        if (!active) return;
        setConvexReachable(Boolean(status.convexReachable));
        if (status.mcp.connected && status.mcp.tools.length > 0) {
          setLiveToolsCount(status.mcp.tools.length);
        }
      })
      .catch(() => {
        // Keep honest architectural defaults if status endpoint is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGetStarted = () => {
    onNavigateRoute(isAuthenticated ? "/dashboard" : "/get-started");
  };

  const scrollToFeatures = () => {
    const el = document.getElementById("features");
    if (el) {
      el.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  return (
      <div className="min-h-screen overflow-x-hidden bg-[#0A0910] text-white">
        <LandingNavbar
          onNavigateRoute={onNavigateRoute}
          isAuthenticated={isAuthenticated}
        />

        <main>
          {/* Full-Screen Hero Section */}
          <section
            id="hero"
            className="relative min-h-screen pt-24 sm:pt-28 pb-16 px-5 sm:px-8 flex items-center"
          >
            <div className="max-w-[1360px] mx-auto w-full grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Side: Editorial Copy & Dual CTAs */}
              <div
                className="landing-enter lg:col-span-5"
              >
                <p className="text-xs font-medium tracking-[0.18em] text-[#C9B6FF] uppercase">
                  INTELLIGENT INVENTORY MANAGEMENT
                </p>

                <h1 className="font-display text-4xl sm:text-5xl xl:text-[62px] font-bold tracking-tight leading-[1.04] text-white mt-4">
                  YOUR STOCK.
                  <span className="block text-[#C9B6FF] mt-1">UNDER CONTROL.</span>
                </h1>

                <p className="text-base sm:text-lg text-[#A6A2AE] mt-6 leading-relaxed max-w-xl">
                  Take control of your inventory with intelligent automation. Track products,
                  monitor sales, and make smarter business decisions with Inventory Management System.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={handleGetStarted}
                    className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] active:translate-y-px text-white text-sm font-semibold tracking-wide transition-all duration-150 whitespace-nowrap shrink-0"
                  >
                    <span>GET STARTED</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={scrollToFeatures}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-md border border-[#302B38] bg-[#14121A] hover:border-[#C9B6FF]/60 hover:bg-[#191720] text-white text-sm font-semibold tracking-wide transition-all duration-150 whitespace-nowrap shrink-0"
                  >
                    <span>EXPLORE FEATURES</span>
                    <ChevronDown className="w-4 h-4 text-[#C9B6FF]" />
                  </button>
                </div>

                <div className="mt-10 pt-6 border-t border-[#302B38] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#77717F]">
                  <span>Retail &amp; Beverage Ready</span>
                  <span aria-hidden="true">·</span>
                  <span>Philippine Peso (PHP)</span>
                  <span aria-hidden="true">·</span>
                  <span>Convex + MCP Powered</span>
                </div>
              </div>

              {/* Right Side: Animated 3D Inventory Scene */}
              <div
                className="lg:col-span-7"
              >
                <HeroInventoryScene />
              </div>
            </div>
          </section>

          <MetricsAndCapabilitiesSection
            liveToolsCount={liveToolsCount}
            convexReachable={convexReachable}
          />

          <FeaturesSection />

          <AiShowcaseSection onGetStarted={handleGetStarted} />

          <HowItWorksAndAboutSection />

          <FinalCtaSection onGetStarted={handleGetStarted} />
        </main>

        <LandingFooter onNavigateRoute={onNavigateRoute} />
      </div>
  );
}
