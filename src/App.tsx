import { useCallback, useState } from "react";
import { setAuthToken } from "./services/api";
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
import { AiAssistantPage } from "./pages/AiAssistantPage";
import { ActivityLogsPage } from "./pages/ActivityLogsPage";
import { ArchivePage } from "./pages/ArchivePage";
import { UserManagementPage } from "./pages/UserManagementPage";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activePage, setActivePage] = useState<AppPage>("dashboard");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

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
    setUser(null);
    setActivePage("dashboard");
  };

  const handleOpenProduct = (productId: string) => {
    setSelectedProductId(productId);
    setActivePage("product-details");
  };

  if (!user) {
    return (
      <>
        <LoginPage
          onAuthenticated={(authUser) => {
            setUser(authUser);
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
        {activePage === "ai-assistant" && <AiAssistantPage onNotify={notify} />}
        {activePage === "activity-logs" && <ActivityLogsPage onNotify={notify} />}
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
