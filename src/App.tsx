import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, getAuthToken, setAuthToken } from "./services/api";
import type { AppPage, User } from "./types";
import { AppShell } from "./layouts/AppShell";
import { ToastContainer, type ToastMessage } from "./components/ui/Toast";
import { LoginPage } from "./pages/LoginPage";

const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const InventoryPage = lazy(() => import("./pages/InventoryPage").then((m) => ({ default: m.InventoryPage })));
const ProductDetailsPage = lazy(() => import("./pages/ProductDetailsPage").then((m) => ({ default: m.ProductDetailsPage })));
const SalesPage = lazy(() => import("./pages/SalesPage").then((m) => ({ default: m.SalesPage })));
const ExpensesPage = lazy(() => import("./pages/ExpensesPage").then((m) => ({ default: m.ExpensesPage })));
const InvestmentsPage = lazy(() => import("./pages/InvestmentsPage").then((m) => ({ default: m.InvestmentsPage })));
const AuditPage = lazy(() => import("./pages/AuditPage").then((m) => ({ default: m.AuditPage })));
const AiAssistantPage = lazy(() => import("./pages/AiAssistantPage").then((m) => ({ default: m.AiAssistantPage })));
const ActivityLogsPage = lazy(() => import("./pages/ActivityLogsPage").then((m) => ({ default: m.ActivityLogsPage })));
const DevicesPage = lazy(() => import("./pages/DevicesPage").then((m) => ({ default: m.DevicesPage })));
const ArchivePage = lazy(() => import("./pages/ArchivePage").then((m) => ({ default: m.ArchivePage })));
const UserManagementPage = lazy(() => import("./pages/UserManagementPage").then((m) => ({ default: m.UserManagementPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const LandingPage = lazy(() => import("./pages/LandingPage").then((m) => ({ default: m.LandingPage })));

type PublicRoute = "landing" | "get-started" | "workspace";

function getInitialPublicRoute(hasSavedSession: boolean): PublicRoute {
  if (hasSavedSession) return "workspace";
  return window.location.pathname === "/get-started" ? "get-started" : "landing";
}

const PAGE_KEY = "cini-fix-ai.active-page";
const PRODUCT_KEY = "cini-fix-ai.selected-product";
const USER_KEY = "cini-fix-ai.session-user";
const APP_PAGES: AppPage[] = [
  "dashboard",
  "inventory",
  "product-details",
  "sales",
  "expenses",
  "investments",
  "audit",
  "ai-assistant",
  "activity-logs",
  "devices",
  "archive",
  "user-management",
  "settings",
];

function readSessionValue(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function clearSavedWorkspace(): void {
  try {
    window.sessionStorage.removeItem(PAGE_KEY);
    window.sessionStorage.removeItem(PRODUCT_KEY);
    window.sessionStorage.removeItem(USER_KEY);
  } catch {
    // The workspace can still be used when browser storage is unavailable.
  }
}

function readCachedUser(): User | null {
  const serializedUser = readSessionValue(USER_KEY);
  if (!serializedUser) return null;
  try {
    const user = JSON.parse(serializedUser) as User;
    if (
      typeof user._id === "string" &&
      typeof user.name === "string" &&
      typeof user.email === "string" &&
      (user.role === "SUPERADMIN" || user.role === "ADMIN") &&
      (user.status === "active" || user.status === "disabled")
    ) {
      return user;
    }
  } catch {
    return null;
  }
  return null;
}

function saveCachedUser(user: User): void {
  try {
    window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // The workspace can still be used when browser storage is unavailable.
  }
}

function getInitialPage(hasSession: boolean): AppPage {
  if (!hasSession) return "dashboard";
  const savedPage = readSessionValue(PAGE_KEY);
  if (!savedPage || !APP_PAGES.includes(savedPage as AppPage)) return "dashboard";
  if (savedPage === "product-details" && !readSessionValue(PRODUCT_KEY)) return "inventory";
  return savedPage as AppPage;
}

export default function App() {
  const [hasSavedSession] = useState(() => Boolean(getAuthToken()));
  const [publicRoute, setPublicRoute] = useState<PublicRoute>(() => getInitialPublicRoute(hasSavedSession));
  const [user, setUser] = useState<User | null>(null);
  const [restoringSession, setRestoringSession] = useState(hasSavedSession);
  const [activePage, setActivePage] = useState<AppPage>(() => getInitialPage(hasSavedSession));
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() =>
    hasSavedSession ? readSessionValue(PRODUCT_KEY) : null
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const lastAnalyticsPage = useRef<AppPage | null>(null);

  useEffect(() => {
    if (!user || user.analyticsConsent !== "accepted" || !getAuthToken()) return;
    const previousPage = lastAnalyticsPage.current;
    lastAnalyticsPage.current = activePage;
    // Keep optional analytics off the critical path for dashboard/page loading.
    const timer = window.setTimeout(() => {
      void api.trackAnalyticsEvent("page_view", activePage).catch(() => undefined);
      if (previousPage && previousPage !== activePage) {
        void api.trackAnalyticsEvent("navigation", activePage).catch(() => undefined);
        void api.trackAnalyticsEvent("feature_usage", activePage).catch(() => undefined);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activePage, user]);

  useEffect(() => {
    if (!hasSavedSession) return;
    let active = true;

    api.getCurrentUser()
      .then(({ user: currentUser }) => {
        if (active) {
          setUser(currentUser);
          saveCachedUser(currentUser);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (!(error instanceof ApiError && error.status === 401)) {
          const cachedUser = readCachedUser();
          if (cachedUser) {
            setUser(cachedUser);
            return;
          }
        }
        setAuthToken(null);
        clearSavedWorkspace();
      })
      .finally(() => {
        if (active) setRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, [hasSavedSession]);

  useEffect(() => {
    const handlePopState = () => {
      if (window.location.pathname === "/get-started") setPublicRoute("get-started");
      else if (window.location.pathname === "/") setPublicRoute("landing");
      else setPublicRoute(getAuthToken() ? "workspace" : "get-started");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigateRoute = useCallback((path: string) => {
    const pathname = path.split("#")[0] || "/";
    if (path.startsWith("/#")) {
      window.history.pushState({}, "", path);
      return;
    }
    if (pathname === "/") {
      setPublicRoute("landing");
    } else if (pathname === "/get-started") {
      setPublicRoute(getAuthToken() ? "workspace" : "get-started");
    } else if (pathname === "/dashboard" && getAuthToken()) {
      setActivePage("dashboard");
      setPublicRoute("workspace");
    } else {
      setPublicRoute(getAuthToken() ? "workspace" : "get-started");
    }
    window.history.pushState({}, "", path);
  }, []);

  useEffect(() => {
    if (!user) return;
    try {
      window.sessionStorage.setItem(PAGE_KEY, activePage);
      if (selectedProductId) window.sessionStorage.setItem(PRODUCT_KEY, selectedProductId);
      else window.sessionStorage.removeItem(PRODUCT_KEY);
    } catch {
      // The workspace can still be used when browser storage is unavailable.
    }
  }, [activePage, selectedProductId, user]);

  const notify = useCallback(
    (type: "success" | "error" | "info", title: string, message?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleAnalyticsPreferenceChange = useCallback((preference: "accepted" | "declined" | "not_selected") => {
    setUser((current) => current ? { ...current, analyticsConsent: preference } : current);
  }, []);

  const handleLogout = () => {
    setAuthToken(null);
    clearSavedWorkspace();
    setUser(null);
    setActivePage("dashboard");
    setSelectedProductId(null);
    setPublicRoute("landing");
    window.history.replaceState({}, "", "/");
  };

  const handleOpenProduct = (productId: string) => {
    setSelectedProductId(productId);
    setActivePage("product-details");
  };

  if (restoringSession) {
    return (
      <div aria-label="Restoring your session" className="session-loading" role="status">
        <span className="session-loading-indicator" />
      </div>
    );
  }

  if (!user) {
    if (publicRoute === "landing") {
      return (
        <Suspense fallback={<div className="session-loading" role="status" aria-label="Loading Inventory Management System"><span className="session-loading-indicator" /></div>}>
          <LandingPage onNavigateRoute={navigateRoute} />
        </Suspense>
      );
    }
    return (
      <>
        <LoginPage
          onBackToLanding={() => navigateRoute("/")}
          onAuthenticated={(authUser) => {
            setUser(authUser);
            saveCachedUser(authUser);
            setActivePage("dashboard");
            setPublicRoute("workspace");
            window.history.replaceState({}, "", "/dashboard");
            notify("success", `Welcome, ${authUser.name}`, `Signed in as ${authUser.role}`);
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (publicRoute === "landing") {
    return (
      <Suspense fallback={<div className="session-loading" role="status" aria-label="Loading Inventory Management System"><span className="session-loading-indicator" /></div>}>
        <LandingPage onNavigateRoute={navigateRoute} isAuthenticated />
      </Suspense>
    );
  }

  return (
    <>
      <AppShell
        user={user}
        activePage={activePage}
        onNavigate={setActivePage}
        onLogout={handleLogout}
      >
        <Suspense fallback={(
          <div className="page-loading" role="status" aria-label="Loading Inventory Management System workspace">
            <div className="page-loading-brand">
              <span className="page-loading-glow" aria-hidden="true" />
              <span className="page-loading-name">Inventory Management System</span>
              <span className="page-loading-caption" aria-hidden="true">Loading workspace</span>
              <span className="page-loading-dots" aria-hidden="true"><i /><i /><i /></span>
            </div>
          </div>
        )}>
        {activePage === "dashboard" && (
          <DashboardPage onNavigate={setActivePage} onNotify={notify} />
        )}
        {activePage === "inventory" && (
          <InventoryPage onOpenProduct={handleOpenProduct} onNotify={notify} />
        )}
        {activePage === "product-details" && (
          <ProductDetailsPage
            productId={selectedProductId}
            onBack={() => setActivePage("inventory")}
            onNotify={notify}
          />
        )}
        {activePage === "sales" && <SalesPage onNotify={notify} />}
        {activePage === "expenses" && <ExpensesPage onNotify={notify} />}
        {activePage === "investments" && <InvestmentsPage onNotify={notify} />}
        {activePage === "audit" && <AuditPage onNotify={notify} />}
        {activePage === "ai-assistant" && (
          <AiAssistantPage currentUserId={user._id} onNotify={notify} />
        )}
        {activePage === "activity-logs" && <ActivityLogsPage onNotify={notify} />}
        {activePage === "devices" && <DevicesPage onNotify={notify} />}
        {activePage === "archive" && <ArchivePage onNotify={notify} />}
        {activePage === "user-management" && (
          <UserManagementPage currentUser={user} onNotify={notify} />
        )}
        {activePage === "settings" && (
          <SettingsPage
            currentUser={user}
            onNotify={notify}
            onAnalyticsPreferenceChange={handleAnalyticsPreferenceChange}
          />
        )}
        </Suspense>
      </AppShell>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
