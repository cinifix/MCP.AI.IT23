import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, RefreshCw, ShieldCheck } from "lucide-react";
import { api, setAuthToken } from "../services/api";
import type { User } from "../types";

export function LoginPage({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const [checking, setChecking] = useState(true);
  const [convexConfigured, setConvexConfigured] = useState(false);
  const [hasUsers, setHasUsers] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const checkBootstrap = async () => {
    setChecking(true);
    setConnectionError(null);
    try {
      const status = await api.getBootstrapStatus();
      setConvexConfigured(status.convexConfigured);
      setHasUsers(status.hasUsers);
      if (status.error && status.convexConfigured) {
        setConnectionError(status.error);
      }
    } catch (err) {
      setConnectionError(
        err instanceof Error ? err.message : "Unable to verify backend connection."
      );
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void checkBootstrap();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (!hasUsers) {
        const res = await api.registerSuperadmin({ name, email, password });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0910] text-white grid lg:grid-cols-12">
      {/* Left Editorial Brand Column */}
      <div className="lg:col-span-6 p-8 sm:p-14 lg:p-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#302B38] bg-[#0A0910]">
        <div>
          <p className="text-sm font-medium text-[#C9B6FF]">CINI FIX AI</p>
          <p className="text-xs text-[#77717F] mt-1">Manage Smarter. Stock Better.</p>
        </div>

        <div className="my-12 lg:my-0 max-w-xl">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-white">
            Inventory intelligence backed by live protocol execution.
          </h1>
          <p className="text-base text-[#A6A2AE] mt-5 leading-relaxed">
            Built for retail and beverage operations in Philippine Peso. Every query,
            low-stock alert, and confirmed stock adjustment executes over Model Context
            Protocol against your live Convex Cloud database.
          </p>

          <div className="mt-10 grid sm:grid-cols-3 gap-6 pt-8 border-t border-[#302B38]">
            <div>
              <p className="text-xs text-[#77717F]">Database Engine</p>
              <p className="text-sm font-medium text-white mt-1">Convex Cloud</p>
            </div>
            <div>
              <p className="text-xs text-[#77717F]">Agent Protocol</p>
              <p className="text-sm font-medium text-[#C9B6FF] mt-1">Streamable HTTP MCP</p>
            </div>
            <div>
              <p className="text-xs text-[#77717F]">Reporting Currency</p>
              <p className="text-sm font-medium text-white mt-1 font-mono-num">PHP (₱)</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#77717F]">
          IT23 System Integration and Architecture II · Retail & Beverage Operations Suite
        </p>
      </div>

      {/* Right Authentication / Setup Column */}
      <div className="lg:col-span-6 p-8 sm:p-14 lg:p-16 flex items-center justify-center bg-[#14121A]">
        <div className="w-full max-w-md">
          {checking ? (
            <div className="space-y-4">
              <div className="h-6 w-48 bg-[#191720] rounded" />
              <div className="h-4 w-72 bg-[#191720] rounded" />
              <div className="h-11 w-full bg-[#191720] rounded mt-6" />
              <div className="h-11 w-full bg-[#191720] rounded" />
            </div>
          ) : !convexConfigured || connectionError ? (
            <div className="bg-[#0A0910] border border-[#302B38] rounded-md p-6 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#FF5B1F]">
                  Database Setup Required
                </p>
                <h2 className="font-display text-2xl font-semibold text-white mt-1">
                  Connect Convex Cloud
                </h2>
                <p className="text-sm text-[#A6A2AE] mt-2 leading-relaxed">
                  CINI FIX AI is configured for Convex Cloud persistence without simulated data.
                  {connectionError ? ` ${connectionError}` : ""}
                </p>
              </div>

              <ol className="space-y-3 text-xs text-[#A6A2AE] border-t border-[#302B38] pt-4">
                <li>
                  <span className="text-white font-medium">1. Deploy Convex schema:</span>{" "}
                  Run <code className="font-mono-num text-[#C9B6FF]">npx convex dev</code> or{" "}
                  <code className="font-mono-num text-[#C9B6FF]">npx convex deploy</code> to push
                  the <code className="font-mono-num">convex/</code> modules.
                </li>
                <li>
                  <span className="text-white font-medium">2. Set CONVEX_URL:</span> Add your
                  deployment URL (e.g. {" "}
                  <code className="font-mono-num text-[#C9B6FF]">
                    https://your-deployment.convex.cloud
                  </code>
                  ) to environment secrets or <code className="font-mono-num">.env</code>.
                </li>
                <li>
                  <span className="text-white font-medium">3. Verify connection:</span> Click
                  below once configured to claim your initial Superadmin account.
                </li>
              </ol>

              <button
                type="button"
                onClick={checkBootstrap}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-white text-sm font-medium transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Re-check Convex Connection</span>
              </button>
            </div>
          ) : (
            <div>
              <div className="mb-8">
                {!hasUsers && (
                  <div className="flex items-center gap-2 text-xs text-[#C9B6FF] mb-2">
                    <ShieldCheck className="w-4 h-4" />
                    <span>First-Run Superadmin Registration</span>
                  </div>
                )}
                <h2 className="font-display text-2xl font-semibold text-white">
                  {hasUsers ? "Sign in to workspace" : "Create initial Superadmin"}
                </h2>
                <p className="text-sm text-[#A6A2AE] mt-1.5">
                  {hasUsers
                    ? "Enter your administrator credentials to access inventory and AI tools."
                    : "No accounts exist in Convex yet. Claim your primary Superadmin account."}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {!hasUsers && (
                  <div>
                    <label
                      htmlFor="login-name"
                      className="block text-xs font-medium text-[#A6A2AE] mb-1.5"
                    >
                      Full name
                    </label>
                    <input
                      id="login-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Juan Dela Cruz"
                      className="w-full px-3.5 py-2.5 bg-[#0A0910] border border-[#302B38] rounded-md text-sm text-white placeholder-[#77717F] focus:outline-none focus:border-[#C9B6FF]"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-medium text-[#A6A2AE] mb-1.5"
                  >
                    Email address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@store.ph"
                    className="w-full px-3.5 py-2.5 bg-[#0A0910] border border-[#302B38] rounded-md text-sm text-white placeholder-[#77717F] focus:outline-none focus:border-[#C9B6FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-[#A6A2AE] mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    minLength={hasUsers ? 1 : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={hasUsers ? "Enter password" : "Minimum 8 characters"}
                    className="w-full px-3.5 py-2.5 bg-[#0A0910] border border-[#302B38] rounded-md text-sm text-white placeholder-[#77717F] focus:outline-none focus:border-[#C9B6FF]"
                  />
                </div>

                {formError && (
                  <div className="p-3 rounded-md bg-[#FF5B5B]/10 border border-[#FF5B5B]/40 text-xs text-[#FF5B5B]">
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] disabled:opacity-60 text-white text-sm font-medium transition-colors"
                >
                  <span>
                    {submitting
                      ? "Authenticating..."
                      : hasUsers
                      ? "Sign In"
                      : "Claim Superadmin & Continue"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
