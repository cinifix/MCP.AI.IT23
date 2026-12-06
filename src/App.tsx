import { useCallback, useEffect, useState } from "react";
import { ApiError, api, getAuthToken, setAuthToken } from "./services/api";
import type { AppPage, User } from "./types";
import { AppShell } from "./layouts/AppShell";
import { ToastContainer, type ToastMessage } from "./components/ui/Toast";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { InventoryPage } from "./pages/InventoryPage";
import { ProductDetailsPage } from "./pages/ProductDetailsPage";
import { SalesPage } from "./pages/SalesPage";
import { ExpensesPage } from "./pages/ExpensesPage";
import { InvestmentsPage } from "./pages/InvestmentsPage";
import { AuditPage } from "./pages/AuditPage";
import { AiAssistantPage } from "./pages/AiAssistantPage";
import { ActivityLogsPage } from "./pages/ActivityLogsPage";
import { DevicesPage } from "./pages/DevicesPage";
import { ArchivePage } from "./pages/ArchivePage";
import { UserManagementPage } from "./pages/UserManagementPage";
import { SettingsPage } from "./pages/SettingsPage";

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
  const [user, setUser] = useState<User | null>(null);
  const [restoringSession, setRestoringSession] = useState(hasSavedSession);
  const [activePage, setActivePage] = useState<AppPage>(() => getInitialPage(hasSavedSession));
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() =>
    hasSavedSession ? readSessionValue(PRODUCT_KEY) : null
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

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

  const handleLogout = () => {
    setAuthToken(null);
    clearSavedWorkspace();
    setUser(null);
    setActivePage("dashboard");
    setSelectedProductId(null);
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
    return (
      <>
        <LoginPage
          onAuthenticated={(authUser) => {
            setUser(authUser);
            saveCachedUser(authUser);
            setActivePage("dashboard");
            notify("success", `Welcome, ${authUser.name}`, `Signed in as ${authUser.role}`);
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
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
          <SettingsPage currentUser={user} onNotify={notify} />
        )}
      </AppShell>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
