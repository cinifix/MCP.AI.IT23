import { useState } from "react";
import { Check, Circle, Eye, EyeOff } from "lucide-react";

const passwordRules = [
  { label: "At least 12 characters", test: (value: string) => value.length >= 12 },
  { label: "One lowercase letter", test: (value: string) => /[a-z]/.test(value) },
  { label: "One uppercase letter", test: (value: string) => /[A-Z]/.test(value) },
  { label: "One number", test: (value: string) => /\d/.test(value) },
  { label: "One special character", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
  { label: "128 characters or fewer", test: (value: string) => value.length <= 128 },
];

export function isStrongPassword(value: string): boolean {
  return passwordRules.every((rule) => rule.test(value));
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  showStrength = false,
  confirmationMatches,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  placeholder: string;
  showStrength?: boolean;
  confirmationMatches?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const completedRules = passwordRules.filter((rule) => rule.test(value)).length;
  const strength = completedRules === passwordRules.length ? "Strong" : completedRules >= 4 ? "Good" : completedRules >= 1 ? "Fair" : "Getting started";

  return (
    <div className="login-field password-field">
      <label className="login-label" htmlFor={id}>{label}</label>
      <div className="password-input-wrap">
        <input
          autoComplete={autoComplete}
          className="login-input password-input"
          id={id}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required
          type={visible ? "text" : "password"}
          value={value}
          aria-describedby={showStrength ? `${id}-strength` : confirmationMatches === undefined ? undefined : `${id}-match`}
          aria-invalid={confirmationMatches === false || (showStrength && value.length > 0 && !isStrongPassword(value))}
        />
        <button
          type="button"
          className="password-visibility-button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>

      {showStrength && (
        <div className="password-strength" id={`${id}-strength`}>
          <div className="password-strength-heading">
            <span>Password strength</span>
            <strong className={completedRules === 5 ? "is-strong" : ""}>{strength}</strong>
          </div>
          <div className="password-strength-meter" aria-label={`${completedRules} of ${passwordRules.length} password requirements met`}>
            {passwordRules.map((rule, index) => (
              <span key={rule.label} className={index < completedRules ? "is-filled" : ""} />
            ))}
          </div>
          <ul className="password-rule-list">
            {passwordRules.map((rule) => {
              const passed = rule.test(value);
              return (
                <li key={rule.label} className={passed ? "is-passed" : ""}>
                  {passed ? <Check size={13} aria-hidden="true" /> : <Circle size={12} aria-hidden="true" />}
                  {rule.label}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {confirmationMatches !== undefined && (
        <p className={`password-match ${confirmationMatches ? "is-matched" : ""}`} id={`${id}-match`} aria-live="polite">
          {confirmationMatches ? "Passwords match" : value ? "Passwords do not match yet" : "Re-enter your password to confirm"}
        </p>
      )}
    </div>
  );
}
