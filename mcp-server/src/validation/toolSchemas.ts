import { z } from "zod";

export const getInventoryShape = {
  searchQuery: z
    .string()
    .optional()
    .describe("Optional product name, SKU, or category search term."),
  category: z
    .string()
    .optional()
    .describe("Optional category filter such as Beverages, Snacks & Biscuits, Dairy & Chilled, Pantry Staples, or Household & Care."),
  stockStatus: z
    .enum(["all", "in_stock", "low_stock", "out_of_stock", "expiring_soon"])
    .optional()
    .describe("Optional stock status filter."),
};

export const getSalesSummaryShape = {
  period: z
    .enum(["daily", "weekly", "monthly", "all"])
    .optional()
    .describe("Reporting timeframe: daily (today), weekly (last 7 days), monthly (last 30 days), or all."),
  startDate: z
    .string()
    .optional()
    .describe("Optional ISO start date filter (YYYY-MM-DD)."),
  endDate: z
    .string()
    .optional()
    .describe("Optional ISO end date filter (YYYY-MM-DD)."),
};

export const getLowStockProductsShape = {
  threshold: z
    .number()
    .nonnegative()
    .optional()
    .describe("Optional custom stock threshold override; defaults to each product's minimum stock level."),
  category: z
    .string()
    .optional()
    .describe("Optional category filter."),
};

export const getExpiringProductsShape = {
  days: z
    .number()
    .int()
    .positive()
    .max(365)
    .optional()
    .describe("Lookahead window in days for expiring items (defaults to 30)."),
};

export const createInventoryAdjustmentShape = {
  productId: z
    .string()
    .min(1)
    .describe("Convex document ID of the product to adjust."),
  adjustmentType: z
    .enum(["add", "subtract", "set"])
    .describe("Whether to add units, subtract units, or set an exact quantity."),
  quantity: z
    .number()
    .int()
    .nonnegative()
    .describe("Whole number quantity to add, subtract, or set."),
  reason: z
    .string()
    .min(3)
    .describe("Clear operational reason for the adjustment (e.g., Supplier restock, Spoilage, Stock count)."),
  confirmed: z
    .boolean()
    .describe("Must be explicitly true after user confirmation in the UI."),
  actorUserId: z
    .string()
    .min(1)
    .describe("Authenticated user ID executing the operation."),
  actorName: z
    .string()
    .optional()
    .describe("Authenticated user display name."),
  actorRole: z
    .string()
    .optional()
    .describe("Authenticated user role (SUPERADMIN or ADMIN)."),
};

export const getBusinessOverviewShape = {
  period: z
    .enum(["daily", "weekly", "monthly", "all"])
    .optional()
    .describe("Overview period: daily, weekly, monthly, or all."),
};
