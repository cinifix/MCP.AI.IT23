import { useState, type ReactNode } from "react";
import {
  Activity,
  Archive,
  Bot,
  Box,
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
  group: "Operations" | "Intelligence" | "Governance";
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
  { id: "settings", label: "Settings", group: "Governance", icon: Settings },
];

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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickAiOpen, setQuickAiOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.superadminOnly || user.role === "SUPERADMIN"
  );

  const groups: Array<"Operations" | "Intelligence" | "Governance"> = [
    "Operations",
    "Intelligence",
    "Governance",
  ];

  const handleSelect = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const sidebarWidth = sidebarOpen ? "w-64" : "w-[72px]";
  const sidebarContent = (
    <div className={`flex h-full flex-col border-r border-[#302B38] bg-[#14121A] transition-[width] duration-200 ${sidebarWidth}`}>
      <div className={`${sidebarOpen ? "px-6" : "px-3"} py-5 border-b border-[#302B38]`}>
        <div className="flex items-center justify-between">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            {sidebarOpen ? "CINI FIX AI" : "CF"}
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-[#A6A2AE] hover:text-white p-1"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {sidebarOpen && <p className="text-xs text-[#77717F] mt-1">Manage Smarter. Stock Better.</p>}
      </div>

      <nav className={`flex-1 ${sidebarOpen ? "px-3" : "px-2"} py-5 space-y-6 overflow-y-auto`} aria-label="Primary navigation">
        {groups.map((group) => {
          const items = visibleItems.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group}>
              {sidebarOpen && <p className="px-3 text-[11px] font-medium text-[#77717F] mb-2">{group}</p>}
              <div className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    activePage === item.id ||
                    (item.id === "inventory" && activePage === "product-details");
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      title={sidebarOpen ? undefined : item.label}
                      aria-label={item.label}
                      className={`w-full flex items-center ${sidebarOpen ? "justify-start gap-3 px-3" : "justify-center px-2"} py-2 rounded-md text-sm transition-colors whitespace-nowrap ${
                        isActive
                          ? "bg-[#191720] text-[#C9B6FF] font-medium border border-[#302B38]"
                          : "text-[#A6A2AE] hover:text-white hover:bg-[#191720]/60 border border-transparent"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? "text-[#C9B6FF]" : "text-[#77717F]"
                        }`}
                      />
                      {sidebarOpen && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className={`${sidebarOpen ? "p-4" : "p-3"} border-t border-[#302B38] bg-[#14121A]`}>
        <div className={`flex items-center ${sidebarOpen ? "justify-between" : "justify-center"} gap-2`}>
          {sidebarOpen && <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">{user.name}</p>
            <p className="text-[11px] text-[#A6A2AE] truncate">
              {user.role} · {user.email}
            </p>
          </div>}
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="p-2 text-[#A6A2AE] hover:text-[#FF5B5B] hover:bg-[#191720] rounded-md transition-colors shrink-0"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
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
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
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
              onClick={() => {
                setSidebarOpen(true);
                setMobileMenuOpen(true);
              }}
              className="lg:hidden p-2 -ml-2 text-[#A6A2AE] hover:text-white rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#77717F] hidden sm:inline whitespace-nowrap">
                CINI FIX AI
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
            Ask CINI FIX AI
          </span>
          <button
            type="button"
            onClick={() => setQuickAiOpen(true)}
            aria-label="Ask CINI FIX AI"
            title="Ask CINI FIX AI"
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
