import { useState } from "react";
import { BarChart3, CheckCircle2, Circle, FileText, ShieldCheck, XCircle } from "lucide-react";
import { Modal } from "./Modal";

export type AnalyticsConsent = "accepted" | "declined" | "not_selected";
type DocumentKind = "privacy" | "terms" | "analytics";

const documentCopy: Record<DocumentKind, { title: string; subtitle: string; sections: { title: string; body: string }[] }> = {
  privacy: {
    title: "Privacy Policy",
    subtitle: "Version 1.0 · Inventory Management System · Philippine Data Privacy Act of 2012 (RA 10173)",
    sections: [
      { title: "Who is responsible", body: "Inventory Management System is operated by [BUSINESS / DATA CONTROLLER NAME — owner must supply]. Privacy contact: [PRIVACY EMAIL OR CONTACT — owner must supply]. No Data Protection Officer or business address is identified here because the owner has not supplied those details." },
      { title: "Information we handle", body: "Account details include your name, email address, role, account status, and a password hash (the password itself is not stored). The system processes product names, SKUs, stock, prices, suppliers and expiry dates; sales, expense and investment records; and activity/security logs. The application may receive your IP address and browser/device details for login security and device records." },
      { title: "AI Assistant", body: "When you use the AI Assistant, your question is processed by the application server and may be sent to the configured Gemini service. The assistant can query or update only the store records exposed by its registered tools. Do not include sensitive personal information in prompts. Private conversation text is not sent to website analytics." },
      { title: "Purpose and access", body: "Information is used to authenticate users, operate inventory and financial features, protect accounts, maintain audit trails, and answer store questions. Access is limited by application roles and server-side authorization. The database is hosted by Convex; the owner should confirm deployment region, subprocessors, and applicable vendor terms before publication." },
      { title: "Storage, retention and security", body: "Records are stored in the configured Convex deployment. Archived business records remain in the database and the archive module currently provides a restore workflow; there is no automatic 30-day deletion or normal permanent-delete action. Activity and security logs are retained for operational review. Analytics events also have no automatic cleanup. The application uses password hashing, authenticated server routes, role checks, and server-side secrets; no system can guarantee absolute security. The owner must define and publish a final retention schedule and incident contact." },
      { title: "Your choices and rights", body: "You may ask the workspace owner to access, correct, or request deletion/blocking of personal information, subject to legal and legitimate business-record obligations. You may change optional analytics consent in Settings. Privacy-related requests: [PRIVACY CONTACT — owner must supply]. These notices describe intended handling and do not claim certification or legal compliance." },
      { title: "Before publishing this policy", body: "The owner must replace the bracketed business/controller name and privacy contact, confirm hosting region and service providers, set a retention schedule, and review the policy with qualified Philippine privacy counsel. This policy references RA 10173 as the relevant framework; it is not legal advice." },
    ],
  },
  terms: {
    title: "Terms and Conditions",
    subtitle: "Version 1.0 · Effective upon account creation",
    sections: [
      { title: "Acceptance and account eligibility", body: "By creating an account, you confirm that you are authorized by the store or organization to use Inventory Management System and agree to these terms. Keep your account information accurate and your credentials private. Each user is responsible for activity performed through their account." },
      { title: "Roles and responsibilities", body: "Superadmins manage administrator accounts and workspace settings. Admins use the operational features allowed by their role. Do not share accounts or attempt to access another user's account or records. The owner must configure users and permissions appropriately." },
      { title: "Business records", body: "Users are responsible for entering accurate product, inventory, sales, expense, investment, and expiry information. Confirm amounts, quantities, and stock adjustments before saving. Inventory Management System is an operational tool and does not replace accounting, tax, inventory, or professional advice." },
      { title: "AI Assistant limitations", body: "AI responses are generated from available records and registered tools and may be incomplete or incorrect. Verify important answers against the underlying records. The assistant must not be used for unrelated questions, and stock-changing actions require the application's confirmation flow." },
      { title: "Prohibited use and security", body: "Do not disrupt, probe, reverse engineer, bypass access controls, upload malicious content, or use the service unlawfully. Protect your device and report suspected unauthorized access promptly to the workspace owner." },
      { title: "Availability, records and liability", body: "The service may be unavailable during maintenance, outages, or third-party failures. Maintain appropriate business backups and review critical records. To the extent permitted by law, the application is provided without a guarantee of uninterrupted or error-free operation. Nothing here excludes liability that cannot legally be excluded." },
      { title: "Suspension, changes and contact", body: "The workspace owner may suspend accounts to protect the service or organization. Updated terms will be versioned and may require renewed acceptance. Questions about these terms: [BUSINESS CONTACT — owner must supply]. The owner should obtain legal review before publishing." },
    ],
  },
  analytics: {
    title: "Analytics Preferences",
    subtitle: "Optional and separate from required account agreements",
    sections: [
      { title: "What may be recorded", body: "If you opt in, the application records allowlisted page views, successful registration/login, navigation and general feature-use events, plus broad device and browser categories. Events contain a route name, timestamp, and a keyed pseudonymous account identifier, but no direct user ID, user-entered text, private AI conversation, product or financial values, password, or authentication token." },
      { title: "Where it is stored", body: "With consent, these events are stored in this workspace's Convex database for aggregate product-usage review. There is currently no external analytics provider configured. Analytics events are not recorded unless your account preference is accepted. Events have no automatic cleanup schedule and remain until the workspace owner applies a retention process. You may decline without blocking registration or change the preference later in Settings." },
      { title: "Your choice", body: "Choose Allow analytics to enable this limited first-party event collection, or Decline analytics to keep it off. Leaving the choice unset also keeps collection off. Your choice is stored with your account and can be changed later." },
    ],
  },
};

export function RegistrationAgreements({
  privacyAccepted,
  termsAccepted,
  analyticsConsent,
  onPrivacyChange,
  onTermsChange,
  onAnalyticsChange,
}: {
  privacyAccepted: boolean;
  termsAccepted: boolean;
  analyticsConsent: AnalyticsConsent;
  onPrivacyChange: (value: boolean) => void;
  onTermsChange: (value: boolean) => void;
  onAnalyticsChange: (value: AnalyticsConsent) => void;
}) {
  const [activeDocument, setActiveDocument] = useState<DocumentKind | null>(null);
  const [analyticsPreferencesOpen, setAnalyticsPreferencesOpen] = useState(false);

  const statusLabel = (complete: boolean) => complete ? "Acknowledged" : "Required";
  const analyticsStatus = analyticsConsent === "accepted"
    ? "Consent provided"
    : analyticsConsent === "declined"
      ? "Consent declined"
      : "Not yet selected";

  return (
    <section className="agreement-section" aria-labelledby="agreement-heading">
      <div className="agreement-section-heading">
        <div>
          <p className="agreement-eyebrow">05 — 07</p>
          <h2 id="agreement-heading">Privacy &amp; account agreements</h2>
        </div>
        <span>Review the required documents and choose your optional analytics preference.</span>
      </div>

      <article className="agreement-card">
        <span className="agreement-number">05</span>
        <span className="agreement-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
        <div className="agreement-copy">
          <h3>Privacy Policy</h3>
          <p>Data Privacy Act (RA 10173)</p>
        </div>
        <span className={`agreement-status ${privacyAccepted ? "is-complete" : ""}`}>
          {privacyAccepted ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />} {statusLabel(privacyAccepted)}
        </span>
        <button className="agreement-view" type="button" onClick={() => setActiveDocument("privacy")}>Read policy</button>
        <div className="agreement-check">
          <input id="privacy-acknowledgement" type="checkbox" checked={privacyAccepted} onChange={(event) => onPrivacyChange(event.target.checked)} />
          <label htmlFor="privacy-acknowledgement">I have read and agree to the Privacy Policy.</label>
        </div>
      </article>

      <article className="agreement-card">
        <span className="agreement-number">06</span>
        <span className="agreement-icon"><FileText size={18} aria-hidden="true" /></span>
        <div className="agreement-copy">
          <h3>Terms and Conditions</h3>
          <p>Rules for using Inventory Management System</p>
        </div>
        <span className={`agreement-status ${termsAccepted ? "is-complete" : ""}`}>
          {termsAccepted ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />} {statusLabel(termsAccepted)}
        </span>
        <button className="agreement-view" type="button" onClick={() => setActiveDocument("terms")}>Read terms</button>
        <div className="agreement-check">
          <input id="terms-acknowledgement" type="checkbox" checked={termsAccepted} onChange={(event) => onTermsChange(event.target.checked)} />
          <label htmlFor="terms-acknowledgement">I agree to the Terms and Conditions.</label>
        </div>
      </article>

      <article className="agreement-card agreement-card-optional">
        <span className="agreement-number">07</span>
        <span className="agreement-icon"><BarChart3 size={18} aria-hidden="true" /></span>
        <div className="agreement-copy">
          <h3>Analytics Preferences</h3>
          <p>Manage website analytics and tracking preferences</p>
        </div>
        <span className={`agreement-status ${analyticsConsent === "accepted" ? "is-complete" : analyticsConsent === "declined" ? "is-declined" : ""}`}>
          {analyticsConsent === "declined" ? <XCircle size={15} aria-hidden="true" /> : analyticsConsent === "accepted" ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
          {analyticsStatus}
        </span>
        <button className="agreement-view" type="button" onClick={() => setAnalyticsPreferencesOpen(true)}>Manage</button>
        <p className="agreement-optional-note">Optional. Declining does not affect account creation.</p>
      </article>

      <Modal open={activeDocument !== null} onClose={() => setActiveDocument(null)} title={activeDocument ? documentCopy[activeDocument].title : "Document"} subtitle={activeDocument ? documentCopy[activeDocument].subtitle : undefined} maxWidth="max-w-2xl">
        <div className="agreement-document">
          {activeDocument && documentCopy[activeDocument].sections.map((section) => (
            <section key={section.title}>
              <h3>{section.title}</h3>
              <p>{section.body}</p>
            </section>
          ))}
          {activeDocument === "privacy" && (
            <p className="agreement-legal-note">This notice is a draft disclosure for the current application. It is not a legal opinion or a claim of certification. Complete the marked owner details and seek review before publishing.</p>
          )}
        </div>
        {activeDocument === "privacy" && (
          <button type="button" className="agreement-confirm-button" onClick={() => { onPrivacyChange(true); setActiveDocument(null); }}>
            I have read and agree to the Privacy Policy
          </button>
        )}
        {activeDocument === "terms" && (
          <button type="button" className="agreement-confirm-button" onClick={() => { onTermsChange(true); setActiveDocument(null); }}>
            I agree to the Terms and Conditions
          </button>
        )}
      </Modal>

      <Modal open={analyticsPreferencesOpen} onClose={() => setAnalyticsPreferencesOpen(false)} title="Analytics Preferences" subtitle="Optional · You can change this later in Settings" maxWidth="max-w-lg">
        <div className="agreement-document">
          {documentCopy.analytics.sections.map((section) => <section key={section.title}><h3>{section.title}</h3><p>{section.body}</p></section>)}
        </div>
        <div className="agreement-preference-actions">
          <button type="button" className="agreement-secondary-button" onClick={() => { onAnalyticsChange("declined"); setAnalyticsPreferencesOpen(false); }}>Decline analytics</button>
          <button type="button" className="agreement-confirm-button" onClick={() => { onAnalyticsChange("accepted"); setAnalyticsPreferencesOpen(false); }}>Allow analytics</button>
          <button type="button" className="agreement-text-button" onClick={() => setAnalyticsPreferencesOpen(false)}>Leave unset</button>
        </div>
      </Modal>
    </section>
  );
}
