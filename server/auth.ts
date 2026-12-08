import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import type { NextFunction, Request, Response } from "express";
import { createConvexClient, convexRefs } from "./convexClient.js";

const scryptAsync = promisify(scryptCb);

export const strongPasswordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  .max(128, "Password must be 128 characters or fewer.")
  .regex(/[a-z]/, "Password must include a lowercase letter.")
  .regex(/[A-Z]/, "Password must include an uppercase letter.")
  .regex(/\d/, "Password must include a number.")
  .regex(/[^A-Za-z0-9]/, "Password must include a special character.");

const configuredSessionSecret = (process.env.SESSION_SECRET || "").trim();
if (process.env.NODE_ENV === "production" && configuredSessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must be configured with at least 32 random characters in production.");
}
const RUNTIME_SESSION_SECRET = configuredSessionSecret || randomBytes(32).toString("hex");

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: "SUPERADMIN" | "ADMIN";
  status: "active" | "disabled";
  analyticsConsent?: "accepted" | "declined" | "not_selected";
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

interface TokenPayload {
  userId: string;
  email: string;
  role: "SUPERADMIN" | "ADMIN";
  name: string;
  exp: number;
}

export function signSessionToken(user: AuthUser): string {
  const payload: TokenPayload = {
    userId: String(user._id),
    email: user.email,
    role: user.role,
    name: user.name,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = createHmac("sha256", RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as TokenPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return;
  }

  try {
    const convex = createConvexClient();
    const user = (await convex.query(convexRefs.users.getById, {
      userId: payload.userId,
    })) as AuthUser | null;

    if (!user || user.status !== "active") {
      res.status(401).json({ error: "Account is inactive or unavailable." });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : "Database authentication verification failed.",
    });
  }
}

export function requireSuperadmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== "SUPERADMIN") {
    res.status(403).json({
      error: "Forbidden: This action requires SUPERADMIN privileges.",
    });
    return;
  }
  next();
}
