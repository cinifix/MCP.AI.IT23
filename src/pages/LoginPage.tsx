import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Boxes, RefreshCw } from "lucide-react";
import { ApiError, api, setAuthToken } from "../services/api";
import type { User } from "../types";

function getFriendlyConnectionError(error: unknown): string {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const isOnline = typeof navigator === "undefined" || navigator.onLine;

  if (
    !isOnline ||
    error instanceof TypeError ||
    /failed to fetch|network request failed|networkerror|connection timed out|offline/.test(message)
  ) {
    return "Low Internet Connection. Check your connection, then try again.";
  }

  if (
    /convex|database|argumentvalidationerror|server error|deployment|backend|unavailable/.test(message) ||
    (error instanceof ApiError && error.status >= 500)
  ) {
    return "Database Disconnected. The workspace server could not complete this request. Try again shortly.";
  }

  if (error instanceof ApiError && error.status === 401) {
    return "Invalid email or password.";
  }
  if (error instanceof ApiError && error.status === 429) {
    return error.message;
  }
  if (error instanceof ApiError && error.status === 400) {
    return "Please check the email address and password, then try again.";
  }

  return "Database Disconnected. The workspace could not complete this request. Try again shortly.";
}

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
      if (status.error && status.convexConfigured) setConnectionError(getFriendlyConnectionError(status.error));
    } catch (err) {
      setConnectionError(getFriendlyConnectionError(err));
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
      setFormError(getFriendlyConnectionError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-screen">
      <div className="login-layout">
        <header className="login-brand">
          <div aria-hidden="true" className="login-brand-mark">
            <Boxes size={20} strokeWidth={1.8} />
          </div>
          <span className="login-brand-name">CINI FIX AI</span>
        </header>
      {checking ? (
        <section aria-label="Checking workspace" className="login-card login-skeleton" role="status">
          <div className="login-skeleton-title" />
          <div className="login-skeleton-copy" />
          <div className="login-skeleton-field" />
          <div className="login-skeleton-field" />
          <div className="login-skeleton-button" />
        </section>
      ) : !convexConfigured || connectionError ? (
        <section className="login-card">
          <h1 className="login-heading">Workspace unavailable</h1>
          <p className="login-description">We couldn’t connect to your workspace. Please try again.</p>
          {connectionError && <p className="login-error" role="alert">{connectionError}</p>}
          <button className="login-submit login-retry" onClick={checkBootstrap} type="button">
            <RefreshCw aria-hidden="true" size={17} />
            Try again
          </button>
        </section>
      ) : (
        <section className="login-card">
          <h1 className="login-heading">
            {hasUsers ? "Sign in to workspace" : "Create initial Superadmin"}
          </h1>
          <p className="login-description">
            {hasUsers
              ? ""
              : "Create your administrator account to get started."}
          </p>

          <form className="login-form" onSubmit={handleSubmit}>
            {!hasUsers && (
              <div className="login-field">
                <label className="login-label" htmlFor="login-name">Full name</label>
                <input
                  autoComplete="name"
                  className="login-input"
                  id="login-name"
                  minLength={2}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  required
                  type="text"
                  value={name}
                />
              </div>
            )}

            <div className="login-field">
              <label className="login-label" htmlFor="login-email">Email address</label>
              <input
                autoComplete="email"
                className="login-input"
                id="login-email"
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@store.ph"
                required
                type="email"
                value={email}
              />
            </div>

            <div className="login-field">
              <label className="login-label" htmlFor="login-password">Password</label>
              <input
                autoComplete={hasUsers ? "current-password" : "new-password"}
                className="login-input"
                id="login-password"
                minLength={hasUsers ? 1 : 8}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={hasUsers ? "Enter password" : "Minimum 8 characters"}
                required
                type="password"
                value={password}
              />
            </div>

            {formError && <div className="login-error" role="alert">{formError}</div>}

            <button className="login-submit" disabled={submitting} type="submit">
              <span>{submitting ? "Authenticating..." : hasUsers ? "Sign In" : "Create account"}</span>
              {!submitting && <ArrowRight aria-hidden="true" size={18} />}
            </button>
          </form>
        </section>
      )}
      </div>
    </main>
  );
}
