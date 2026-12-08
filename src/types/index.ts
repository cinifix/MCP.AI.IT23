export type UserRole = "SUPERADMIN" | "ADMIN";

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  status: "active" | "disabled";
  analyticsConsent?: "accepted" | "declined" | "not_selected";
  createdAt?: number;
  updatedAt?: number;
}

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export interface Product {
  _id: string;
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
  status: "active" | "archived";
  archivedAt?: number;
  computedStatus?: StockStatus;
  isExpiringSoon?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  _id: string;
  name: string;
  description?: string;
}

export interface InventoryAdjustment {
  _id: string;
  productId: string;
  productName: string;
  sku: string;
  adjustmentType: "add" | "subtract" | "set";
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  source: "manual" | "ai_mcp";
  performedByUserId: string;
  performedByName: string;
  createdAt: number;
}

export interface SaleItem {
  _id: string;
  saleId: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  createdAt: number;
}

export interface Sale {
  _id: string;
  saleNumber: string;
  totalAmount: number;
  itemCount: number;
  paymentMethod: string;
  customerNote?: string;
  recordedByUserId: string;
  recordedByName: string;
  createdAt: number;
  archivedAt?: number;
  items?: SaleItem[];
}

export interface SalesSummary {
  period: string;
  totalSales: number;
  transactionCount: number;
  itemsSold: number;
  averageOrderValue: number;
  bestSellingProducts: Array<{
    productId: string;
    productName: string;
    sku: string;
    unitsSold: number;
    revenue: number;
  }>;
  salesBreakdown: Array<{
    date: string;
    totalSales: number;
    transactions: number;
  }>;
}

export interface Expense {
  _id: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  notes?: string;
  recordedByUserId: string;
  recordedByName: string;
  createdAt: number;
  archivedAt?: number;
}

export interface Investment {
  _id: string;
  investorOrSource: string;
  amount: number;
  description: string;
  investmentDate: string;
  recordedByUserId: string;
  recordedByName: string;
  createdAt: number;
  archivedAt?: number;
}

export interface ActivityLog {
  _id: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  affectedRecord: string;
  recordType: string;
  isAiTriggered: boolean;
  details?: string;
  createdAt: number;
}

export interface UserDevice {
  _id: string;
  userId: string;
  deviceName: string;
  ipAddress: string;
  firstSeenAt: number;
  lastSeenAt: number;
  loginCount: number;
}

export interface ArchivedRecord {
  _id: string;
  originalCollection: string;
  originalId: string;
  recordTitle: string;
  snapshotJson: string;
  archivedByUserId: string;
  archivedByName: string;
  archivedAt: number;
}

export interface DashboardOverview {
  period: string;
  dailySales: number;
  weeklySales: number;
  monthlySales: number;
  periodSales: number;
  periodExpenses: number;
  periodInvestments: number;
  totalExpenses: number;
  totalInvestments: number;
  netOperatingBalance: number;
  totalInventoryValuation: number;
  totalProducts: number;
  lowStockCount: number;
  expiringCount: number;
  lowStockProducts: Product[];
  expiringProducts: Product[];
  salesChart: Array<{ date: string; sales: number; transactions: number }>;
  recentTransactions: Sale[];
  recentInventoryActivities: InventoryAdjustment[];
}

export interface McpTraceStep {
  step: number;
  toolName: string;
  args: Record<string, unknown>;
  status: "success" | "error" | "awaiting_confirmation";
  durationMs: number;
  summary: string;
  result?: unknown;
}

export interface PendingAdjustmentConfirmation {
  confirmationId: string;
  toolName: "create_inventory_adjustment";
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  currentQuantity: number;
  adjustmentType: "add" | "subtract" | "set";
  quantity: number;
  projectedQuantity: number;
  reason: string;
}

export interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  trace?: McpTraceStep[];
  pendingConfirmation?: PendingAdjustmentConfirmation;
  confirmationState?: "pending" | "confirmed" | "cancelled";
}

export interface ConversationThread {
  id: string;
  title: string;
  updatedAt: number;
  saved: boolean;
  messages: ChatTurn[];
}

export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface AiStatusResponse {
  geminiConfigured: boolean;
  convexConfigured: boolean;
  connected: boolean;
  serverUrl: string;
  tools: McpToolInfo[];
  error?: string;
}

export type AppPage =
  | "dashboard"
  | "inventory"
  | "product-details"
  | "sales"
  | "expenses"
  | "investments"
  | "audit"
  | "ai-assistant"
  | "activity-logs"
  | "devices"
  | "archive"
  | "user-management"
  | "settings";
