import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, UserPlus } from "lucide-react";
import { api } from "../services/api";
import type { User } from "../types";
import { formatDateTime } from "../utils/format";
import { Modal } from "../components/ui/Modal";
import { RegistrationAgreements, type AnalyticsConsent } from "../components/ui/RegistrationAgreements";
import { isStrongPassword, PasswordField } from "../components/ui/PasswordField";

export function UserManagementPage({
  currentUser,
  onNotify,
}: {
  currentUser: User;
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "SUPERADMIN">("ADMIN");
  const [saving, setSaving] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [analyticsConsent, setAnalyticsConsent] = useState<AnalyticsConsent>("not_selected");

  const loadUsers = useCallback(async () => {
    if (currentUser.role !== "SUPERADMIN") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getUsers();
      setUsers(res.users);
    } catch (err) {
      onNotify(
        "error",
        "Unable to load users",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser.role, onNotify]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  if (currentUser.role !== "SUPERADMIN") {
    return (
      <div className="bg-[#14121A] border border-[#302B38] rounded-md p-8 max-w-lg">
        <p className="text-xs font-medium text-[#FF5B5B]">Access Restricted</p>
        <h2 className="font-display text-2xl font-semibold text-white mt-1">
          Superadmin Privileges Required
        </h2>
        <p className="text-xs text-[#A6A2AE] mt-2 leading-relaxed">
          Your current account ({currentUser.role}) can manage inventory, sales, expenses,
          investments, and the AI Assistant, but cannot create or manage administrator
          accounts.
        </p>
      </div>
    );
  }

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!isStrongPassword(password) || password !== confirmPassword) return;
    setSaving(true);
    try {
      await api.createUser({
        name,
        email,
        password,
        confirmPassword,
        role,
        privacyAccepted: true,
        termsAccepted: true,
        analyticsConsent,
      });
      onNotify("success", "Account created", `${email} assigned role ${role}.`);
      setModalOpen(false);
      setName("");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setRole("ADMIN");
      setPrivacyAccepted(false);
      setTermsAccepted(false);
      setAnalyticsConsent("not_selected");
      await loadUsers();
    } catch (err) {
      onNotify("error", "Creation failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (target: User) => {
    const nextStatus = target.status === "active" ? "disabled" : "active";
    try {
      await api.updateUserStatus(target._id, nextStatus);
      onNotify(
        "info",
        "Account updated",
        `${target.email} is now ${nextStatus}.`
      );
      await loadUsers();
    } catch (err) {
      onNotify("error", "Update failed", err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            User Management
          </h1>
          <p className="text-sm text-[#A6A2AE] mt-1">
            Create administrator accounts and enforce role-based access control.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Create Administrator</span>
        </button>
      </div>

      <div className="bg-[#14121A] border border-[#302B38] rounded-md overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-10 bg-[#191720] rounded animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#302B38] text-[11px] font-medium text-[#77717F]">
                  <th className="py-3 px-6">Administrator</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-6 text-right">Access Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#302B38] text-xs">
                {users.map((u) => {
                  const isSelf = u._id === currentUser._id;
                  return (
                    <tr key={u._id} className="hover:bg-[#191720]/70">
                      <td className="py-3 px-6">
                        <p className="font-medium text-white">{u.name}</p>
                        <p className="text-[11px] text-[#77717F]">{u.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            u.role === "SUPERADMIN" ? "text-[#C9B6FF]" : "text-white"
                          }`}
                        >
                          {u.role === "SUPERADMIN" && (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          )}
                          <span>{u.role}</span>
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 font-medium ${
                          u.status === "active" ? "text-[#68C99A]" : "text-[#FF5B5B]"
                        }`}
                      >
                        {u.status === "active" ? "Active" : "Disabled"}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-[#77717F]">
                        {formatDateTime(u.createdAt)}
                      </td>
                      <td className="py-3 px-6 text-right">
                        {isSelf ? (
                          <span className="text-[11px] text-[#77717F]">Current session</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(u)}
                            className="px-3 py-1.5 rounded border border-[#302B38] bg-[#0A0910] hover:bg-[#191720] text-xs text-[#A6A2AE] hover:text-white transition-colors"
                          >
                            {u.status === "active" ? "Disable" : "Enable"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Administrator Account"
        subtitle="Passwords are hashed with scrypt on the server before storage in Convex."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Full name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Maria Santos"
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A6A2AE] mb-1">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="maria@store.ph"
              className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <PasswordField
              id="new-admin-password"
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              placeholder="Create a secure password"
              showStrength
            />
            <div>
              <label className="block text-xs font-medium text-[#A6A2AE] mb-1">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "ADMIN" | "SUPERADMIN")}
                className="w-full px-3 py-2 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white focus:outline-none focus:border-[#C9B6FF]"
              >
                <option value="ADMIN">ADMIN</option>
                <option value="SUPERADMIN">SUPERADMIN</option>
              </select>
            </div>
          </div>

          <PasswordField
            id="new-admin-confirm-password"
            label="Confirm password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            placeholder="Re-enter the password"
            confirmationMatches={confirmPassword.length > 0 && password === confirmPassword}
          />

          <RegistrationAgreements
            privacyAccepted={privacyAccepted}
            termsAccepted={termsAccepted}
            analyticsConsent={analyticsConsent}
            onPrivacyChange={setPrivacyAccepted}
            onTermsChange={setTermsAccepted}
            onAnalyticsChange={setAnalyticsConsent}
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-[#302B38]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-md border border-[#302B38] text-xs font-medium text-[#A6A2AE] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !privacyAccepted || !termsAccepted || !isStrongPassword(password) || password !== confirmPassword}
              className="px-4 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white"
            >
              {saving ? "Creating..." : "Create Account"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
