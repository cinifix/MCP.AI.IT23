import type {
  ActivityLog,
  AiStatusResponse,
  ArchivedRecord,
  Category,
  DashboardOverview,
  Expense,
  Investment,
  McpTraceStep,
  PendingAdjustmentConfirmation,
  Product,
  Sale,
  SalesSummary,
  User,
  UserDevice,
} from "../types";

// Keep the token scoped to the current browser tab while allowing page refreshes.
const SESSION_TOKEN_KEY = "cini-fix-ai.session-token";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

function readStoredSessionToken(): string | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

let sessionToken: string | null = readStoredSessionToken();

export function setAuthToken(token: string | null): void {
  sessionToken = token;
  try {
    if (typeof window === "undefined") return;
    if (token) window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    else window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Authentication remains usable for the current page if browser storage is unavailable.
  }
}

export function getAuthToken(): string | null {
  return sessionToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const res = await fetch(path, {
    ...options,
    cache: "no-store",
    headers,
  });

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ApiError(
      "The web server returned a page instead of API data. Check that the site is connected to the Inventory Management System backend server.",
      res.status || 502
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof data?.error === "string"
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new ApiError(errMsg, res.status);
  }
  return data as T;
}

export const api = {
  getCurrentUser: () => request<{ user: User }>("/api/auth/me"),

  getDevices: () => request<{ devices: UserDevice[] }>("/api/devices"),

  getBootstrapStatus: () =>
    request<{
      convexConfigured: boolean;
      hasUsers: boolean;
      userCount?: number;
      error?: string;
    }>("/api/auth/bootstrap-status"),

  registerSuperadmin: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    privacyAccepted: true;
    termsAccepted: true;
    analyticsConsent: "accepted" | "declined" | "not_selected";
  }) =>
    request<{ token: string; user: User }>("/api/auth/register-superadmin", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getAnalyticsPreference: () =>
    request<{ preference: "accepted" | "declined" | "not_selected"; updatedAt: number | null }>(
      "/api/privacy/analytics-preference",
      { signal: AbortSignal.timeout(10_000) }
    ),

  setAnalyticsPreference: (preference: "accepted" | "declined") =>
    request<{ preference: "accepted" | "declined"; updatedAt: number }>(
      "/api/privacy/analytics-preference",
      { method: "PATCH", body: JSON.stringify({ preference }) }
    ),

  recordAnalyticsEvent: (payload: {
    eventName: "page_view" | "registration_success" | "login_success" | "navigation" | "feature_usage";
    route: string;
    eventKey: string;
  }) => request<{ recorded: boolean; reason?: string }>("/api/analytics/events", {
    method: "POST",
    body: JSON.stringify(payload),
  }),

  trackAnalyticsEvent: (
    eventName: "page_view" | "registration_success" | "login_success" | "navigation" | "feature_usage",
    route: string
  ) => {
    const eventKey = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
    return api.recordAnalyticsEvent({ eventName, route, eventKey });
  },

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getSystemStatus: () =>
    request<{
      app: string;
      currency: string;
      convexConfigured: boolean;
      convexReachable: boolean;
      convexError?: string;
      geminiConfigured: boolean;
      mcp: AiStatusResponse;
    }>("/api/system/status"),

  getDashboard: (period = "monthly") =>
    request<DashboardOverview>(`/api/dashboard?period=${encodeURIComponent(period)}`),

  seedCatalog: () =>
    request<{ seeded: boolean; productsCreated?: number; message?: string }>("/api/seed", {
      method: "POST",
    }),

  getProducts: (params?: {
    search?: string;
    category?: string;
    status?: string;
    includeArchived?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.category) qs.set("category", params.category);
    if (params?.status) qs.set("status", params.status);
    if (params?.includeArchived) qs.set("includeArchived", "true");
    return request<{ products: Product[]; categories: Category[] }>(
      `/api/products?${qs.toString()}`
    );
  },

  getProductDetail: (id: string) =>
    request<{
      product: Product;
      adjustments: Array<{
        _id: string;
        adjustmentType: string;
        quantityDelta: number;
        previousQuantity: number;
        newQuantity: number;
        reason: string;
        source: "manual" | "ai_mcp";
        performedByName: string;
        createdAt: number;
      }>;
      saleItems: Array<{
        _id: string;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        createdAt: number;
      }>;
    }>(`/api/products/${encodeURIComponent(id)}`),

  createProduct: (payload: {
    name: string;
    sku: string;
    categoryName: string;
    quantity: number;
    minStockLevel: number;
    costPrice: number;
    sellingPrice: number;
    unit: string;
    supplier?: string;
    expirationDate?: string;
  }) =>
    request<Product>("/api/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProduct: (
    id: string,
    payload: {
      name: string;
      sku: string;
      categoryName: string;
      minStockLevel: number;
      costPrice: number;
      sellingPrice: number;
      unit: string;
      supplier?: string;
      expirationDate?: string;
    }
  ) =>
    request<Product>(`/api/products/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  archiveProduct: (id: string) =>
    request<{ success: boolean }>(`/api/products/${encodeURIComponent(id)}/archive`, {
      method: "POST",
    }),

  restoreProduct: (id: string) =>
    request<Product>(`/api/products/${encodeURIComponent(id)}/restore`, {
      method: "POST",
    }),

  adjustInventory: (
    id: string,
    payload: {
      adjustmentType: "add" | "subtract" | "set";
      quantity: number;
      reason: string;
    }
  ) =>
    request<{ product: Product; previousQuantity: number; newQuantity: number }>(
      `/api/products/${encodeURIComponent(id)}/adjust`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  getSales: async (period = "monthly") => {
    // Accept both the current flattened response and the nested shape returned
    // by an already-running server during hot reloads.
    const response = await request<{
      sales?: Sale[] | { sales?: Sale[]; activeSales?: Sale[] };
      activeSales?: Sale[];
      summary: SalesSummary;
    }>(`/api/sales?period=${encodeURIComponent(period)}`);
    const nestedSales = response.sales && !Array.isArray(response.sales)
      ? response.sales
      : undefined;
    const sales = Array.isArray(response.sales)
      ? response.sales
      : Array.isArray(nestedSales?.sales)
        ? nestedSales.sales
        : [];
    const activeSales = Array.isArray(response.activeSales)
      ? response.activeSales
      : Array.isArray(nestedSales?.activeSales)
        ? nestedSales.activeSales
        : sales.filter((sale) => !sale.archivedAt);
    return { sales, activeSales, summary: response.summary };
  },

  recordSale: (payload: {
    items: Array<{ productId: string; quantity: number }>;
    paymentMethod: "cash" | "gcash" | "card" | "bank_transfer";
    customerNote?: string;
  }) =>
    request<{ saleId: string; saleNumber: string; totalAmount: number; itemCount: number }>(
      "/api/sales",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  archiveSale: (id: string) =>
    request<{ success: boolean }>(`/api/sales/${encodeURIComponent(id)}/archive`, {
      method: "POST",
    }),

  getExpenses: () =>
    request<{
      expenses: Expense[];
      activeExpenses: Expense[];
      totalExpenses: number;
      categoryBreakdown: Array<{ category: string; total: number }>;
    }>("/api/expenses"),

  createExpense: (payload: {
    title: string;
    category: string;
    amount: number;
    expenseDate: string;
    notes?: string;
  }) =>
    request<Expense>("/api/expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateExpense: (id: string, payload: {
    title: string;
    category: string;
    amount: number;
    expenseDate: string;
    notes?: string;
  }) => request<Expense>(`/api/expenses/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  }),

  archiveExpense: (id: string) =>
    request<{ success: boolean }>(`/api/expenses/${encodeURIComponent(id)}/archive`, {
      method: "POST",
    }),

  getInvestments: () =>
    request<{ investments: Investment[]; activeInvestments: Investment[]; totalInvestments: number }>("/api/investments"),

  createInvestment: (payload: {
    investorOrSource: string;
    amount: number;
    description: string;
    investmentDate: string;
  }) =>
    request<Investment>("/api/investments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateInvestment: (id: string, payload: {
    investorOrSource: string;
    amount: number;
    description: string;
    investmentDate: string;
  }) => request<Investment>(`/api/investments/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  }),

  archiveInvestment: (id: string) =>
    request<{ success: boolean }>(`/api/investments/${encodeURIComponent(id)}/archive`, {
      method: "POST",
    }),

  getActivityLogs: (aiOnly = false) =>
    request<{ logs: ActivityLog[] }>(`/api/logs/activity?aiOnly=${aiOnly ? "true" : "false"}`),

  getArchive: () =>
    request<{ archivedProducts: Product[]; archiveEntries: ArchivedRecord[] }>(
      "/api/logs/archive"
    ),

  restoreArchivedRecord: (payload: {
    originalCollection: "sales" | "expenses" | "investments" | "activityLogs";
    originalId: string;
  }) => request<{ success: boolean }>("/api/logs/archive/restore", {
    method: "POST",
    body: JSON.stringify(payload),
  }),

  getUsers: () => request<{ users: User[] }>("/api/users"),

  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    role: "SUPERADMIN" | "ADMIN";
    privacyAccepted: true;
    termsAccepted: true;
    analyticsConsent: "accepted" | "declined" | "not_selected";
  }) =>
    request<{ user: User }>("/api/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateUserStatus: (id: string, status: "active" | "disabled") =>
    request<{ success: boolean }>(`/api/users/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  getAiStatus: () => request<AiStatusResponse>("/api/ai/status"),

  sendAiChat: (messages: Array<{ role: "user" | "assistant"; content: string }>) =>
    request<{
      reply: string;
      trace: McpTraceStep[];
      pendingConfirmation?: PendingAdjustmentConfirmation;
      mcpConnected: boolean;
      discoveredToolsCount: number;
    }>("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({ messages }),
    }),

  confirmAiAdjustment: (confirmation: PendingAdjustmentConfirmation) =>
    request<{
      reply: string;
      trace: McpTraceStep[];
      mcpConnected: boolean;
    }>("/api/ai/confirm", {
      method: "POST",
      body: JSON.stringify(confirmation),
    }),
};
