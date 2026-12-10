import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  Archive,
  Bot,
  Box,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  ShoppingCart,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import type { AppPage, User } from "../types";
import { QuickAiChat } from "../components/ui/QuickAiChat";

interface NavItem {
  id: AppPage;
  label: string;
  group: "Operations" | "Intelligence" | "Governance" | "Account";
  icon: typeof LayoutDashboard;
  superadminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", group: "Operations", icon: LayoutDashboard },
  { id: "inventory", label: "Inventory", group: "Operations", icon: Box },
  { id: "sales", label: "Sales", group: "Operations", icon: ShoppingCart },
  { id: "expenses", label: "Expenses", group: "Operations", icon: Receipt },
  { id: "investments", label: "Investments", group: "Operations", icon: TrendingUp },
  { id: "audit", label: "Audit", group: "Governance", icon: ClipboardList },
  { id: "ai-assistant", label: "AI Assistant", group: "Intelligence", icon: Bot },
  { id: "activity-logs", label: "Activity Logs", group: "Governance", icon: Activity },
  { id: "devices", label: "Devices", group: "Governance", icon: Monitor },
  { id: "archive", label: "Archive", group: "Governance", icon: Archive },
  {
    id: "user-management",
    label: "User Management",
    group: "Governance",
    icon: Users,
    superadminOnly: true,
  },
  { id: "settings", label: "Settings", group: "Account", icon: Settings },
];

const NAV_GROUPS: NavItem["group"][] = ["Operations", "Intelligence", "Governance", "Account"];

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";
}

const PAGE_LABELS: Record<AppPage, string> = {
  dashboard: "Dashboard",
  inventory: "Inventory",
  "product-details": "Product Details",
  sales: "Sales",
  expenses: "Expenses",
  investments: "Investments",
  audit: "Audit",
  "ai-assistant": "AI Assistant",
  "activity-logs": "Activity Logs",
  devices: "Devices",
  archive: "Archive",
  "user-management": "User Management",
  settings: "Settings",
};

export function AppShell({
  user,
  activePage,
  onNavigate,
  onLogout,
  headerAction,
  children,
}: {
  user: User;
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onLogout: () => void;
  headerAction?: ReactNode;
  children: ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileDrawerMounted, setMobileDrawerMounted] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickAiOpen, setQuickAiOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.superadminOnly || user.role === "SUPERADMIN"
  );

  const openMobileDrawer = () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    setSidebarOpen(true);
    setMobileDrawerMounted(true);
    window.requestAnimationFrame(() => setMobileMenuOpen(true));
  };

  const closeMobileDrawer = useCallback(() => {
    setMobileMenuOpen(false);
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => setMobileDrawerMounted(false), 240);
  }, []);

  useEffect(() => {
    if (!mobileDrawerMounted) return;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => {
      mobileDrawerRef.current?.querySelector<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobileDrawer();
        return;
      }
      if (event.key !== "Tab" || !mobileDrawerRef.current) return;
      const focusable = Array.from(mobileDrawerRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [mobileDrawerMounted, closeMobileDrawer]);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
  }, []);

  const handleSelect = (page: AppPage) => {
    onNavigate(page);
    closeMobileDrawer();
  };

  const sidebarWidth = sidebarOpen ? "w-64" : "w-[72px]";
  const sidebarContent = (
    <div className={`app-sidebar ${sidebarOpen ? "is-expanded" : "is-collapsed"}`}>
      <div className="sidebar-brand">
        <span className="sidebar-brand-mark" aria-hidden="true"><Boxes className="h-5 w-5" /></span>
        {sidebarOpen ? <div className="min-w-0"><span className="sidebar-brand-name">Inventory Management System</span><p className="sidebar-brand-tagline">Manage Smarter. Stock Better.</p></div> : <span className="sidebar-brand-short">IMS</span>}
        <button type="button" onClick={closeMobileDrawer} className="sidebar-close lg:hidden" aria-label="Close navigation"><X className="h-4 w-4" /></button>
      </div>

      <nav className="sidebar-nav" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => {
          const items = visibleItems.filter((item) => item.group === group);
          if (items.length === 0) return null;
          return (
            <section className="sidebar-group" key={group} aria-label={group}>
              {sidebarOpen && <h2 className="sidebar-group-heading">{group}</h2>}
              <div className="sidebar-group-card">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id || (item.id === "inventory" && activePage === "product-details");
                  return (
                    <button key={item.id} type="button" onClick={() => handleSelect(item.id)} title={sidebarOpen ? undefined : item.label} aria-label={item.label} aria-current={isActive ? "page" : undefined} className={`sidebar-nav-link ${isActive ? "is-active" : ""}`}>
                      <Icon className="sidebar-nav-icon" aria-hidden="true" />
                      {sidebarOpen && <span className="sidebar-nav-label">{item.label}</span>}
                      {isActive && <span className="sidebar-active-indicator" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-profile">
          <span className="sidebar-avatar" aria-hidden="true">{getInitials(user.name)}</span>
          {sidebarOpen && <div className="sidebar-profile-info"><p className="sidebar-profile-name">{user.name}</p><span className="sidebar-role-badge">{user.role}</span><p className="sidebar-profile-email" title={user.email}>{user.email}</p></div>}
        </div>
        <div className="sidebar-footer-actions">
          <button type="button" onClick={() => handleSelect("settings")} title="Settings" aria-label="Settings" className="sidebar-footer-button"><Settings className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" onClick={() => { closeMobileDrawer(); onLogout(); }} title="Sign out" className="sidebar-footer-button is-logout" aria-label="Sign out"><LogOut className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0A0910] text-white flex">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${sidebarWidth}`}>
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileDrawerMounted && (
        <div className={`sidebar-mobile-overlay ${mobileMenuOpen ? "is-open" : "is-closing"}`}>
          <button type="button" className="sidebar-mobile-backdrop" aria-label="Close navigation" onClick={closeMobileDrawer} tabIndex={-1} />
          <aside ref={mobileDrawerRef} className="sidebar-mobile-drawer" role="dialog" aria-modal="true" aria-label="Primary navigation">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-[#0A0910]/95 backdrop-blur-sm border-b border-[#302B38] px-4 sm:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              className="hidden lg:inline-flex p-2 -ml-2 text-[#A6A2AE] hover:text-white rounded-md"
              aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            >
              {sidebarOpen ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeftOpen className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={openMobileDrawer}
              className="lg:hidden p-2 -ml-2 text-[#A6A2AE] hover:text-white rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#77717F] hidden sm:inline whitespace-nowrap">
                Inventory Management System
              </span>
              <span className="text-[#77717F] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-white font-medium truncate">
                {PAGE_LABELS[activePage]}
              </span>
            </div>
          </div>

          {headerAction && <div className="shrink-0 flex items-center gap-3">{headerAction}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>

      {activePage !== "ai-assistant" && (
        <div className="group fixed bottom-5 right-5 z-40 sm:bottom-7 sm:right-7">
          <span className="pointer-events-none absolute right-[calc(100%+0.75rem)] top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-md border border-[#494253] bg-[#191720] px-3 py-2 text-xs font-medium text-white shadow-lg group-hover:block group-focus-within:block sm:block sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
            Ask Inventory Assistant
          </span>
          <button
            type="button"
            onClick={() => setQuickAiOpen(true)}
            aria-label="Ask Inventory Assistant"
            title="Ask Inventory Assistant"
            className="grid h-14 w-14 place-items-center rounded-full border border-[#E5D9FF] bg-[#C9B6FF] text-[#0A0910] shadow-[0_8px_32px_rgba(201,182,255,0.28)] transition-transform hover:scale-105 hover:bg-[#D8CAFF] active:scale-95 sm:h-16 sm:w-16"
          >
            <Bot className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
          </button>
        </div>
      )}
      <QuickAiChat
        open={quickAiOpen}
        userId={user._id}
        onClose={() => setQuickAiOpen(false)}
        onOpenAssistant={() => {
          setQuickAiOpen(false);
          onNavigate("ai-assistant");
        }}
      />
    </div>
  );
}
