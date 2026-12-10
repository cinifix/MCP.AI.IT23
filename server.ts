import "dotenv/config";
import express, { type Request } from "express";
import { createHash, createHmac } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { z } from "zod";
import {
  createConvexClient,
  convexRefs,
  formatConvexError,
  isConvexConfigured,
} from "./server/convexClient.js";
import {
  hashPassword,
  requireAuth,
  requireSuperadmin,
  signSessionToken,
  verifyPassword,
  strongPasswordSchema,
  type AuthUser,
} from "./server/auth.js";
import { discoverMcpTools, resolveMcpServerUrl } from "./server/mcpClient.js";
import {
  confirmAgentAdjustment,
  runAgentChat,
  type AgentChatMessage,
  type PendingAdjustmentConfirmation,
} from "./server/agentOrchestrator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const PRIVACY_POLICY_VERSION = "1.0";
const TERMS_VERSION = "1.0";

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  next();
});

function getClientDevice(req: Request): { deviceName: string; ipAddress: string } {
  const userAgent = req.get("user-agent") || "";
  const platform = /iPhone|iPad/i.test(userAgent)
    ? "iOS"
    : /Android/i.test(userAgent)
      ? "Android"
      : /Windows/i.test(userAgent)
        ? "Windows"
        : /Macintosh|Mac OS/i.test(userAgent)
          ? "macOS"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : "Unknown platform";
  const browser = /Edg\//i.test(userAgent)
    ? "Edge"
    : /Firefox\//i.test(userAgent)
      ? "Firefox"
      : /Chrome\//i.test(userAgent)
        ? "Chrome"
        : /Safari\//i.test(userAgent)
          ? "Safari"
          : "Browser";
  const rawIp = req.ip || req.socket.remoteAddress || "Unknown IP";

  return {
    deviceName: `${platform} · ${browser}`,
    ipAddress: rawIp.replace(/^::ffff:/, ""),
  };
}

async function fetchConvexUserCount(): Promise<number> {
  const convex = createConvexClient();
  try {
    const res = (await convex.query(convexRefs.users.countUsers, {})) as { count: number };
    return res.count;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("Could not find public function for 'users:countUsers'")) {
      const users = (await convex.query(convexRefs.users.listUsers, {})) as unknown[];
      return users.length;
    }
    throw err;
  }
}

function handleRouteError(res: express.Response, err: unknown, fallbackStatus = 400): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.issues[0]?.message || "Please check the submitted information." });
    return;
  }
  const message = formatConvexError(err);
  if (message.includes("CONVEX_URL is not configured")) {
    res.status(503).json({ error: message, code: "CONVEX_NOT_CONFIGURED" });
    return;
  }
  res.status(fallbackStatus).json({ error: message });
}

// ---------- SYSTEM STATUS ----------
app.get("/api/system/status", async (_req, res) => {
  const convexConfigured = isConvexConfigured();
  const geminiConfigured = Boolean((process.env.GEMINI_API_KEY || "").trim());
  let convexReachable = false;
  let convexError: string | undefined;

  if (convexConfigured) {
    try {
      await fetchConvexUserCount();
      convexReachable = true;
    } catch (err) {
      convexError = formatConvexError(err);
    }
  }

  const mcpStatus = await discoverMcpTools(resolveMcpServerUrl());

  res.json({
    app: "Inventory Management System",
    currency: "PHP",
    convexConfigured,
    convexReachable,
    convexError,
    geminiConfigured,
    mcp: mcpStatus,
  });
});

// ---------- AUTHENTICATION ----------
app.get("/api/auth/bootstrap-status", async (_req, res) => {
  if (!isConvexConfigured()) {
    res.json({
      convexConfigured: false,
      hasUsers: false,
      error: "CONVEX_URL is not configured yet.",
    });
    return;
  }
  try {
    const count = await fetchConvexUserCount();
    res.json({
      convexConfigured: true,
      hasUsers: count > 0,
      userCount: count,
    });
  } catch (err) {
    res.status(503).json({
      convexConfigured: true,
      hasUsers: false,
      error: formatConvexError(err),
    });
  }
});

const registerSuperadminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: strongPasswordSchema,
  confirmPassword: z.string().max(128),
  privacyAccepted: z.literal(true),
  termsAccepted: z.literal(true),
  analyticsConsent: z.enum(["accepted", "declined", "not_selected"]),
}).refine((body) => body.password === body.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});

app.post("/api/auth/register-superadmin", async (req, res) => {
  try {
    const body = registerSuperadminSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);
    const convex = createConvexClient();
    const user = (await convex.mutation(convexRefs.users.createInitialSuperadmin, {
      name: body.name,
      email: body.email,
      passwordHash,
      privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      privacyAccepted: body.privacyAccepted,
      termsVersion: TERMS_VERSION,
      termsAccepted: body.termsAccepted,
      analyticsConsent: body.analyticsConsent,
    })) as AuthUser;

    await convex.mutation(convexRefs.devices.registerLogin, {
      userId: String(user._id),
      ...getClientDevice(req),
    });
    const token = signSessionToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.get("/api/privacy/analytics-preference", requireAuth, async (req, res) => {
  try {
    const convex = createConvexClient();
    const preference = await convex.query(convexRefs.users.getAnalyticsConsent, {
      userId: req.authUser!._id,
    });
    res.json(preference);
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

app.patch("/api/privacy/analytics-preference", requireAuth, async (req, res) => {
  try {
    const body = z.object({ preference: z.enum(["accepted", "declined"]) }).parse(req.body);
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.users.setAnalyticsConsent, {
      userId: req.authUser!._id,
      preference: body.preference,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

const analyticsRoutes = [
  "dashboard", "inventory", "product-details", "sales", "expenses", "investments",
  "audit", "ai-assistant", "activity-logs", "devices", "archive", "user-management", "settings",
  "get-started",
] as const;
const analyticsEventNames = ["page_view", "registration_success", "login_success", "navigation", "feature_usage"] as const;

app.post("/api/analytics/events", requireAuth, async (req, res) => {
  try {
    const body = z.object({
      eventName: z.enum(analyticsEventNames),
      route: z.enum(analyticsRoutes),
      eventKey: z.string().min(16).max(100).regex(/^[a-zA-Z0-9_-]+$/),
    }).parse(req.body);
    const userAgent = req.get("user-agent") || "";
    const deviceCategory = /iPad|Tablet/i.test(userAgent)
      ? "tablet"
      : /Mobile|Android|iPhone/i.test(userAgent)
        ? "mobile"
        : "desktop";
    const browserCategory = /Firefox\//i.test(userAgent)
      ? "firefox"
      : /Safari\//i.test(userAgent) && !/Chrome\//i.test(userAgent)
        ? "safari"
        : /Chrome\//i.test(userAgent) || /Edg\//i.test(userAgent)
          ? "chromium"
          : "other";
    const convex = createConvexClient();
    const subjectKey = createHmac("sha256", (process.env.CINI_FIX_SERVER_SECRET || "").trim())
      .update(req.authUser!._id)
      .digest("hex");
    const result = await convex.mutation(convexRefs.analytics.recordEvent, {
      userId: req.authUser!._id,
      subjectKey,
      ...body,
      deviceCategory,
      browserCategory,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const body = loginSchema.parse(req.body);
    const convex = createConvexClient();
    const normalizedEmail = body.email.trim().toLowerCase();
    const device = getClientDevice(req);
    const ipAddress = device.ipAddress;
    const clientKey = createHash("sha256").update(ipAddress).digest("hex");
    const loginContext = (await convex.query(convexRefs.users.getLoginContext, {
      email: normalizedEmail,
      clientKey,
    })) as {
      user: (AuthUser & { passwordHash: string }) | null;
      lockedUntil: number | null;
    };

    if (loginContext.lockedUntil && loginContext.lockedUntil > Date.now()) {
      const remainingMinutes = Math.max(1, Math.ceil((loginContext.lockedUntil - Date.now()) / 60_000));
      res.status(429).json({
        error: `Sign-in is locked for this device. Try again in ${remainingMinutes} minute${remainingMinutes === 1 ? "" : "s"}.`,
      });
      return;
    }

    const userRecord = loginContext.user;

    const validPassword = userRecord
      ? await verifyPassword(body.password, userRecord.passwordHash)
      : false;
    if (!userRecord || !validPassword || userRecord.status !== "active") {
      if (!validPassword) {
        const failure = (await convex.mutation(convexRefs.users.recordLoginFailure, {
          clientKey,
          submittedEmail: normalizedEmail,
          ipAddress,
        })) as { lockedUntil: number | null };
        if (failure.lockedUntil) {
          const remainingMinutes = Math.max(1, Math.ceil((failure.lockedUntil - Date.now()) / 60_000));
          res.status(429).json({
            error: `This device is locked for ${remainingMinutes} minute${remainingMinutes === 1 ? "" : "s"}.`,
          });
          return;
        }
      }
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const safeUser: AuthUser = {
      _id: userRecord._id,
      name: userRecord.name,
      email: userRecord.email,
      role: userRecord.role,
      status: userRecord.status,
      analyticsConsent: userRecord.analyticsConsent ?? "not_selected",
    };
    const completed = (await convex.mutation(convexRefs.users.completeLogin, {
      userId: safeUser._id,
      clientKey,
      ...device,
    })) as { ok: boolean; lockedUntil: number | null };
    if (!completed.ok) {
      if (completed.lockedUntil && completed.lockedUntil > Date.now()) {
        const remainingMinutes = Math.max(1, Math.ceil((completed.lockedUntil - Date.now()) / 60_000));
        res.status(429).json({ error: `Sign-in is locked for this device. Try again in ${remainingMinutes} minute${remainingMinutes === 1 ? "" : "s"}.` });
      } else {
        res.status(401).json({ error: "Invalid email or password." });
      }
      return;
    }
    const token = signSessionToken(safeUser);
    res.json({ token, user: safeUser });
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.authUser });
});

app.get("/api/devices", requireAuth, async (req, res) => {
  try {
    const convex = createConvexClient();
    const userId = String(req.authUser!._id);
    const currentDevice = getClientDevice(req);
    let devices = await convex.query(convexRefs.devices.listForUser, { userId });
    if (!devices.some((device: { deviceName: string; ipAddress: string }) =>
      device.deviceName === currentDevice.deviceName && device.ipAddress === currentDevice.ipAddress
    )) {
      await convex.mutation(convexRefs.devices.registerLogin, { userId, ...currentDevice });
      devices = await convex.query(convexRefs.devices.listForUser, { userId });
    }
    res.json({ devices });
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

// ---------- DASHBOARD & SEED ----------
app.get("/api/dashboard", requireAuth, async (req, res) => {
  try {
    const period = typeof req.query.period === "string" ? req.query.period : "monthly";
    const convex = createConvexClient();
    const overview = await convex.query(convexRefs.dashboard.getOverview, { period });
    res.json(overview);
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

app.post("/api/seed", requireAuth, async (req, res) => {
  try {
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.seed.seedRetailCatalog, {
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

// ---------- PRODUCTS & INVENTORY ----------
app.get("/api/products", requireAuth, async (req, res) => {
  try {
    const convex = createConvexClient();
    const products = await convex.query(convexRefs.products.list, {
      searchQuery: typeof req.query.search === "string" ? req.query.search : undefined,
      category: typeof req.query.category === "string" ? req.query.category : undefined,
      stockStatus: typeof req.query.status === "string" ? req.query.status : undefined,
      includeArchived: req.query.includeArchived === "true",
    });
    const categories = await convex.query(convexRefs.products.listCategories, {});
    res.json({ products, categories });
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

app.get("/api/products/:id", requireAuth, async (req, res) => {
  try {
    const convex = createConvexClient();
    const detail = await convex.query(convexRefs.products.getById, {
      productId: req.params.id,
    });
    if (!detail) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    res.json(detail);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

const productUpsertSchema = z.object({
  name: z.string().trim().min(2).max(120),
  sku: z.string().trim().min(2).max(40),
  categoryName: z.string().trim().min(2).max(60),
  quantity: z.number().int().nonnegative().optional(),
  minStockLevel: z.number().int().nonnegative(),
  costPrice: z.number().nonnegative(),
  sellingPrice: z.number().nonnegative(),
  unit: z.string().trim().min(1).max(30),
  supplier: z.string().trim().optional(),
  expirationDate: z.string().trim().optional(),
});

app.post("/api/products", requireAuth, async (req, res) => {
  try {
    const body = productUpsertSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const created = await convex.mutation(convexRefs.products.create, {
      name: body.name,
      sku: body.sku,
      categoryName: body.categoryName,
      quantity: body.quantity ?? 0,
      minStockLevel: body.minStockLevel,
      costPrice: body.costPrice,
      sellingPrice: body.sellingPrice,
      unit: body.unit,
      supplier: body.supplier || undefined,
      expirationDate: body.expirationDate || undefined,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.status(201).json(created);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.patch("/api/products/:id", requireAuth, async (req, res) => {
  try {
    const body = productUpsertSchema.omit({ quantity: true }).parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const updated = await convex.mutation(convexRefs.products.update, {
      productId: req.params.id,
      name: body.name,
      sku: body.sku,
      categoryName: body.categoryName,
      minStockLevel: body.minStockLevel,
      costPrice: body.costPrice,
      sellingPrice: body.sellingPrice,
      unit: body.unit,
      supplier: body.supplier || undefined,
      expirationDate: body.expirationDate || undefined,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(updated);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.post("/api/products/:id/archive", requireAuth, async (req, res) => {
  try {
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.products.archive, {
      productId: req.params.id,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.post("/api/products/:id/restore", requireAuth, async (req, res) => {
  try {
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.products.restore, {
      productId: req.params.id,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

const adjustmentSchema = z.object({
  adjustmentType: z.enum(["add", "subtract", "set"]),
  quantity: z.number().int().nonnegative(),
  reason: z.string().trim().min(3).max(200),
});

app.post("/api/products/:id/adjust", requireAuth, async (req, res) => {
  try {
    const body = adjustmentSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.products.adjustInventory, {
      productId: req.params.id,
      adjustmentType: body.adjustmentType,
      quantity: body.quantity,
      reason: body.reason,
      source: "manual",
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

// ---------- SALES ----------
app.get("/api/sales", requireAuth, async (req, res) => {
  try {
    const period = typeof req.query.period === "string" ? req.query.period : "monthly";
    const startDate = typeof req.query.startDate === "string" ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === "string" ? req.query.endDate : undefined;
    const convex = createConvexClient();
    const [salesData, summary] = await Promise.all([
      convex.query(convexRefs.sales.list, { period, startDate, endDate }),
      convex.query(convexRefs.sales.getSummary, { period, startDate, endDate }),
    ]);
    const salesResult = Array.isArray(salesData)
      ? { sales: salesData, activeSales: salesData }
      : salesData;
    const allSales = Array.isArray(salesResult?.sales) ? salesResult.sales : [];
    const activeSales = Array.isArray(salesResult?.activeSales)
      ? salesResult.activeSales
      : allSales.filter((sale: { archivedAt?: number }) => !sale.archivedAt);
    res.json({ sales: allSales, activeSales, summary });
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

const recordSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
  paymentMethod: z.enum(["cash", "gcash", "card", "bank_transfer"]),
  customerNote: z.string().trim().max(200).optional(),
});

app.post("/api/sales", requireAuth, async (req, res) => {
  try {
    const body = recordSaleSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const created = await convex.mutation(convexRefs.sales.recordSale, {
      items: body.items,
      paymentMethod: body.paymentMethod,
      customerNote: body.customerNote || undefined,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.status(201).json(created);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.post("/api/sales/:id/archive", requireAuth, async (req, res) => {
  try {
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.sales.archive, {
      saleId: req.params.id,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

// ---------- EXPENSES ----------
app.get("/api/expenses", requireAuth, async (_req, res) => {
  try {
    const convex = createConvexClient();
    const data = await convex.query(convexRefs.expenses.list, {});
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

const expenseSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  amount: z.number().positive(),
  expenseDate: z.string().trim().min(8).max(20),
  notes: z.string().trim().max(250).optional(),
});

app.post("/api/expenses", requireAuth, async (req, res) => {
  try {
    const body = expenseSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const created = await convex.mutation(convexRefs.expenses.create, {
      ...body,
      notes: body.notes || undefined,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.status(201).json(created);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.patch("/api/expenses/:id", requireAuth, async (req, res) => {
  try {
    const body = expenseSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const updated = await convex.mutation(convexRefs.expenses.update, {
      expenseId: req.params.id,
      ...body,
      notes: body.notes || undefined,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(updated);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.post("/api/expenses/:id/archive", requireAuth, async (req, res) => {
  try {
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.expenses.archive, {
      expenseId: req.params.id,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

// ---------- INVESTMENTS ----------
app.get("/api/investments", requireAuth, async (_req, res) => {
  try {
    const convex = createConvexClient();
    const data = await convex.query(convexRefs.investments.list, {});
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

const investmentSchema = z.object({
  investorOrSource: z.string().trim().min(2).max(120),
  amount: z.number().positive(),
  description: z.string().trim().min(2).max(250),
  investmentDate: z.string().trim().min(8).max(20),
});

app.post("/api/investments", requireAuth, async (req, res) => {
  try {
    const body = investmentSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const created = await convex.mutation(convexRefs.investments.create, {
      ...body,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.status(201).json(created);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.patch("/api/investments/:id", requireAuth, async (req, res) => {
  try {
    const body = investmentSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const updated = await convex.mutation(convexRefs.investments.update, {
      investmentId: req.params.id,
      ...body,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(updated);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

app.post("/api/investments/:id/archive", requireAuth, async (req, res) => {
  try {
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.investments.archive, {
      investmentId: req.params.id,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

// ---------- LOGS & ARCHIVE ----------
app.get("/api/logs/activity", requireAuth, async (req, res) => {
  try {
    const aiOnly = req.query.aiOnly === "true";
    const convex = createConvexClient();
    const logs = await convex.query(convexRefs.logs.listActivityLogs, { aiOnly });
    res.json({ logs });
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

app.get("/api/logs/archive", requireAuth, async (_req, res) => {
  try {
    const convex = createConvexClient();
    const archive = await convex.query(convexRefs.logs.listArchivedRecords, {});
    res.json(archive);
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

app.post("/api/logs/archive/restore", requireAuth, async (req, res) => {
  try {
    const body = z.object({
      originalCollection: z.enum(["sales", "expenses", "investments", "activityLogs"]),
      originalId: z.string().min(1),
    }).parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.logs.restoreArchivedRecord, {
      ...body,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

// ---------- USER MANAGEMENT (SUPERADMIN ONLY) ----------
app.get("/api/users", requireAuth, requireSuperadmin, async (_req, res) => {
  try {
    const convex = createConvexClient();
    const users = await convex.query(convexRefs.users.listUsers, {});
    res.json({ users });
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: strongPasswordSchema,
  confirmPassword: z.string().max(128),
  role: z.enum(["SUPERADMIN", "ADMIN"]),
  privacyAccepted: z.literal(true),
  termsAccepted: z.literal(true),
  analyticsConsent: z.enum(["accepted", "declined", "not_selected"]),
}).refine((body) => body.password === body.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});

app.post("/api/users", requireAuth, requireSuperadmin, async (req, res) => {
  try {
    const body = createUserSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const created = await convex.mutation(convexRefs.users.createAccount, {
      name: body.name,
      email: body.email,
      passwordHash,
      role: body.role,
      privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      privacyAccepted: body.privacyAccepted,
      termsVersion: TERMS_VERSION,
      termsAccepted: body.termsAccepted,
      analyticsConsent: body.analyticsConsent,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.status(201).json({ user: created });
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

const updateStatusSchema = z.object({
  status: z.enum(["active", "disabled"]),
});

app.patch("/api/users/:id/status", requireAuth, requireSuperadmin, async (req, res) => {
  try {
    const body = updateStatusSchema.parse(req.body);
    const actor = req.authUser!;
    const convex = createConvexClient();
    const result = await convex.mutation(convexRefs.users.updateAccountStatus, {
      targetUserId: req.params.id,
      status: body.status,
      actorUserId: String(actor._id),
      actorName: actor.name,
      actorRole: actor.role,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

// ---------- AI ASSISTANT + MCP ORCHESTRATOR ----------
app.get("/api/ai/status", requireAuth, async (_req, res) => {
  const discovery = await discoverMcpTools(resolveMcpServerUrl());
  res.json({
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
    convexConfigured: isConvexConfigured(),
    ...discovery,
  });
});

const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(4000),
      })
    )
    .min(1),
});

app.post("/api/ai/chat", requireAuth, async (req, res) => {
  try {
    const body = chatRequestSchema.parse(req.body);
    const result = await runAgentChat(body.messages as AgentChatMessage[], req.authUser!);
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 500);
  }
});

const confirmRequestSchema = z.object({
  confirmationId: z.string().min(1),
  toolName: z.literal("create_inventory_adjustment"),
  productId: z.string().min(1),
  productName: z.string().min(1),
  sku: z.string().min(1),
  unit: z.string().min(1),
  currentQuantity: z.number(),
  adjustmentType: z.enum(["add", "subtract", "set"]),
  quantity: z.number().int().nonnegative(),
  projectedQuantity: z.number(),
  reason: z.string().min(1),
});

app.post("/api/ai/confirm", requireAuth, async (req, res) => {
  try {
    const body = confirmRequestSchema.parse(req.body);
    const result = await confirmAgentAdjustment(
      body as PendingAdjustmentConfirmation,
      req.authUser!
    );
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, 400);
  }
});

// ---------- VITE / STATIC HOSTING ----------
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log("Inventory Management System is ready:");
    console.log(`  Local:   http://localhost:${PORT}`);

    const networkAddresses = Object.values(os.networkInterfaces())
      .flatMap((interfaces) => interfaces ?? [])
      .filter((address) => address.family === "IPv4" && !address.internal)
      .map((address) => address.address);

    if (networkAddresses.length > 0) {
      for (const address of networkAddresses) {
        console.log(`  Network: http://${address}:${PORT}`);
      }
    } else {
      console.log("  Network: no LAN IPv4 address detected");
    }
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`Port ${PORT} is already in use. Stop the existing server or set PORT to another port.`);
      process.exitCode = 1;
      return;
    }
    console.error("Failed to listen for requests:", err);
    process.exitCode = 1;
  });
}

startServer().catch((err) => {
  console.error("Failed to start Inventory Management System server:", err);
  process.exit(1);
});
