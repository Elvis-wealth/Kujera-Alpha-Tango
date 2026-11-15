"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Check, CircleAlert, Eye, EyeOff } from "lucide-react";

type View = "signup" | "login" | "forgot";

const labelStyle: CSSProperties = {
  display: "block",
  fontSize: "var(--font-size-label-large)",
  lineHeight: "var(--line-height-label-large)",
  fontWeight: "var(--font-weight-label-large)",
  letterSpacing: "var(--letter-spacing-label-large)",
  color: "var(--on-surface)",
  marginBottom: "var(--spacing-50)",
};

const formStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--spacing-200)",
  maxWidth: 400,
};

const submitStyle: CSSProperties = {
  width: "100%",
  height: "var(--control-height-expanded)",
  borderRadius: "var(--radius-medium)",
  border: "none",
  fontSize: "var(--font-size-label-large)",
  lineHeight: "var(--line-height-label-large)",
  fontWeight: "var(--font-weight-label-large)",
  letterSpacing: "var(--letter-spacing-label-large)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const switchLinkStyle: CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  fontSize: "var(--font-size-body-medium)",
  lineHeight: "var(--line-height-body-medium)",
};

const backLinkStyle: CSSProperties = {
  position: "absolute",
  top: "var(--spacing-200)",
  left: 0,
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--spacing-50)",
  fontSize: "var(--font-size-body-medium)",
  lineHeight: "var(--line-height-body-medium)",
};

const passwordWrapperStyle: CSSProperties = {
  position: "relative",
};

const eyeButtonStyle: CSSProperties = {
  position: "absolute",
  right: "var(--spacing-100)",
  top: "50%",
  transform: "translateY(-50%)",
  background: "none",
  border: "none",
  padding: 0,
  cursor: "pointer",
  color: "var(--on-surface-variant)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const errorTextStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--spacing-50)",
  fontSize: "var(--font-size-body-small)",
  lineHeight: "var(--line-height-body-small)",
  color: "var(--error)",
  marginTop: "var(--spacing-50)",
};

const pillContainerStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "var(--spacing-50)",
  marginTop: "var(--spacing-100)",
};

const pillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--spacing-25)",
  padding: "var(--spacing-50) var(--spacing-100)",
  borderRadius: "var(--radius-full)",
  backgroundColor: "var(--surface-container-lowest)",
  border: "var(--border-hairline) solid var(--outline-variant)",
  fontSize: "var(--font-size-label-small)",
  lineHeight: "var(--line-height-label-small)",
  fontWeight: "var(--font-weight-label-small)",
  letterSpacing: "var(--letter-spacing-label-small)",
};

const passwordRequirements: { label: string; test: (value: string) => boolean }[] = [
  { label: "Minimum 10 characters", test: (value) => value.length >= 10 },
  { label: "1 uppercase", test: (value) => /[A-Z]/.test(value) },
  { label: "1 lowercase", test: (value) => /[a-z]/.test(value) },
  { label: "1 number", test: (value) => /[0-9]/.test(value) },
  { label: "1 special character", test: (value) => /[^A-Za-z0-9]/.test(value) },
];

const footerTextStyle: CSSProperties = {
  textAlign: "center",
  fontSize: "var(--font-size-body-medium)",
  lineHeight: "var(--line-height-body-medium)",
  color: "var(--on-surface-variant)",
};

const termsTextStyle: CSSProperties = {
  textAlign: "left",
  fontSize: "var(--font-size-body-small)",
  lineHeight: "var(--line-height-body-small)",
  color: "var(--outline)",
};

const successStyle: CSSProperties = {
  backgroundColor: "var(--success-container)",
  color: "var(--on-success-container)",
  padding: "var(--spacing-250)",
  borderRadius: "var(--radius-medium)",
  textAlign: "center",
};

function Field({
  label,
  id,
  validate,
  liveValidate,
  ...inputProps
}: {
  label: string;
  id: string;
  validate?: (value: string) => string | undefined;
  liveValidate?: (value: string) => string | undefined;
} & InputHTMLAttributes<HTMLInputElement>) {
  const [touched, setTouched] = useState(false);

  const rawValue = inputProps.value;
  const value = typeof rawValue === "string" ? rawValue : "";

  const liveError = liveValidate ? liveValidate(value) : undefined;

  let blurError: string | undefined;
  if (touched) {
    if (value === "") {
      blurError = "This field must not be empty";
    } else if (validate) {
      blurError = validate(value);
    }
  }

  const errorMessage = blurError ?? liveError;
  const hasError = Boolean(errorMessage);

  return (
    <div>
      <label htmlFor={id} style={labelStyle}>
        {label}
      </label>
      <input
        id={id}
        className="auth-input"
        {...inputProps}
        onBlur={() => setTouched(true)}
        aria-invalid={hasError || undefined}
        aria-describedby={hasError ? `${id}-error` : undefined}
      />
      {hasError && (
        <p id={`${id}-error`} role="alert" style={errorTextStyle}>
          <CircleAlert size={16} aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      )}
    </div>
  );
}

function PasswordField({
  label,
  id,
  value,
  onChange,
  minLength,
  autoComplete,
  action,
  hint,
  liveValidate,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  minLength?: number;
  autoComplete?: string;
  action?: ReactNode;
  hint?: boolean;
  liveValidate?: (value: string) => string | undefined;
}) {
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);

  const emptyError = touched && value === "" ? "This field must not be empty" : undefined;
  const liveError = liveValidate ? liveValidate(value) : undefined;
  const errorMessage = emptyError ?? liveError;
  const hasError = Boolean(errorMessage);
  const describedBy =
    [hasError ? `${id}-error` : undefined, hint ? `${id}-hint` : undefined]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginBottom: "var(--spacing-50)",
        }}
      >
        <label htmlFor={id} style={{ ...labelStyle, marginBottom: 0 }}>
          {label}
        </label>
        {action}
      </div>
      <div style={passwordWrapperStyle}>
        <input
          id={id}
          className="auth-input"
          type={show ? "text" : "password"}
          placeholder="••••••••••"
          value={value}
          minLength={minLength}
          autoComplete={autoComplete}
          onChange={onChange}
          required
          onBlur={() => setTouched(true)}
          aria-invalid={hasError || undefined}
          aria-describedby={describedBy}
          style={{ paddingRight: "var(--spacing-500)" }}
        />
        <button
          type="button"
          onClick={() => setShow((prev) => !prev)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          style={eyeButtonStyle}
        >
          {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
        </button>
      </div>
      {hasError && (
        <p id={`${id}-error`} role="alert" style={errorTextStyle}>
          <CircleAlert size={16} aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      )}
      {hint && (
        <>
          <div id={`${id}-hint`} style={pillContainerStyle}>
            {passwordRequirements.map((req) => {
              const met = req.test(value);
              return (
                <span
                  key={req.label}
                  style={{
                    ...pillStyle,
                    color: met ? "var(--success)" : "var(--outline)",
                  }}
                >
                  {met && <Check size={16} aria-hidden="true" />}
                  {req.label}
                  <span className="sr-only">{met ? " met" : " not met"}</span>
                </span>
              );
            })}
          </div>
          <p className="sr-only" aria-live="polite">
            {`${passwordRequirements.filter((req) => req.test(value)).length} of ${passwordRequirements.length} password requirements met.`}
          </p>
        </>
      )}
    </div>
  );
}

function SignupForm({ onSwitch }: { onSwitch: (view: View) => void }) {
  const [spaceName, setSpaceName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dpaAccepted, setDpaAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const successRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (submitted) {
      successRef.current?.focus();
    }
  }, [submitted]);

  if (submitted) {
    return (
      <div ref={successRef} tabIndex={-1} role="status" style={successStyle}>
        <p style={{ fontSize: "var(--font-size-title-small)", lineHeight: "var(--line-height-title-small)", fontWeight: "var(--font-weight-title-small)", letterSpacing: "var(--letter-spacing-title-small)" }}>
          Check your email to confirm your space.
        </p>
        <p
          style={{
            fontSize: "var(--font-size-body-small)",
            lineHeight: "var(--line-height-body-small)",
            marginTop: "var(--spacing-50)",
          }}
        >
          We sent a single-use confirmation link to <strong>{email}</strong>. It remains valid for
          24 hours.
        </p>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    let error: string | undefined;
    let focusId: string | undefined;
    if (spaceName.trim() === "") {
      error = "Enter your space name.";
      focusId = "spaceName";
    } else if (fullName.trim().split(/\s+/).length < 2) {
      error = "Enter your first and last name.";
      focusId = "fullName";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      error = "Enter a valid email address.";
      focusId = "email";
    } else if (password.length < 10) {
      error = "Password must be at least 10 characters.";
      focusId = "password";
    } else if (!/[A-Z]/.test(password)) {
      error = "Password needs at least 1 uppercase letter.";
      focusId = "password";
    } else if (!/[a-z]/.test(password)) {
      error = "Password needs at least 1 lowercase letter.";
      focusId = "password";
    } else if (!/[0-9]/.test(password)) {
      error = "Password needs at least 1 number.";
      focusId = "password";
    } else if (!/[^A-Za-z0-9]/.test(password)) {
      error = "Password needs at least 1 special character.";
      focusId = "password";
    } else if (!dpaAccepted) {
      error = "You must accept the terms and the data processing agreement.";
      focusId = "dpaAccepted";
    }

    if (error) {
      setFormError(error);
      if (focusId) {
        document.getElementById(focusId)?.focus();
      }
      return;
    }

    setFormError(undefined);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceName, ownerName: fullName, email, password, dpaAccepted }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        setFormError(data?.error?.message ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }

      window.location.href = "/owner";
    } catch {
      setFormError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} style={{ ...formStyle, gap: "var(--spacing-150)" }}>
      <Field
        id="spaceName"
        label="Space Name"
        type="text"
        autoComplete="organization"
        placeholder="e.g. Wuse Hub"
        value={spaceName}
        onChange={(e) => setSpaceName(e.target.value)}
        required
        validate={(value) => (value.trim() === "" ? "Enter your space name" : undefined)}
      />
      <Field
        id="fullName"
        label="Full Name"
        type="text"
        autoComplete="name"
        placeholder="e.g. Amaka Eze"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        required
        minLength={2}
        validate={(value) => {
          const words = value.trim().split(/\s+/);
          return words.length < 2 ? "Enter your first and last name" : undefined;
        }}
      />
      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="amaka@example.ng"
        value={email}
        onChange={(e) => setEmail(e.target.value.toLowerCase())}
        required
        liveValidate={(value) => {
          if (value === "") return undefined;
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
            ? undefined
            : "Enter a valid email address";
        }}
      />
      <PasswordField
        id="password"
        label="Password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value.trim())}
        minLength={10}
        hint
      />
      <label
        htmlFor="dpaAccepted"
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: "var(--spacing-100)",
          cursor: "pointer",
        }}
      >
        <input
          id="dpaAccepted"
          type="checkbox"
          checked={dpaAccepted}
          onChange={(e) => setDpaAccepted(e.target.checked)}
          required
          style={{ marginTop: "var(--spacing-25)" }}
        />
        <span style={termsTextStyle}>I agree to the Terms and the data processing agreement</span>
      </label>
      {formError && (
        <p role="alert" style={errorTextStyle}>
          <CircleAlert size={16} aria-hidden="true" />
          <span>{formError}</span>
        </p>
      )}
      <button type="submit" className="btn-filled" style={submitStyle} disabled={submitting}>
        {submitting ? "Sending…" : "Get Started"}
      </button>
      <p style={footerTextStyle}>
        Already have an account?{" "}
        <button type="button" className="auth-link" style={switchLinkStyle} onClick={() => onSwitch("login")}>
          Log in
        </button>
      </p>
    </form>
  );
}

function LoginForm({ onSwitch }: { onSwitch: (view: View) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const isLoginValid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && password !== "";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        setFormError(data?.error?.message ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }

      window.location.href = "/owner";
    } catch {
      setFormError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={formStyle}>
      <Field
        id="email"
        label="Email address"
        type="email"
        autoComplete="email"
        placeholder="amaka@example.ng"
        value={email}
        onChange={(e) => setEmail(e.target.value.toLowerCase())}
        required
      />
      <PasswordField
        id="password"
        label="Password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value.trim())}
        action={
          <button type="button" className="auth-link" style={switchLinkStyle} onClick={() => onSwitch("forgot")}>
            Forgot password?
          </button>
        }
      />
      {formError && (
        <p role="alert" style={errorTextStyle}>
          <CircleAlert size={16} aria-hidden="true" />
          <span>{formError}</span>
        </p>
      )}
      <button type="submit" className="btn-filled" style={submitStyle} disabled={!isLoginValid || submitting}>
        {submitting ? "Logging in…" : "Log In"}
      </button>
      <p style={footerTextStyle}>
        Don&apos;t have an account?{" "}
        <button type="button" className="auth-link" style={switchLinkStyle} onClick={() => onSwitch("signup")}>
          Sign up
        </button>
      </p>
    </form>
  );
}

function ForgotForm({ onSwitch }: { onSwitch: (view: View) => void }) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | undefined>(undefined);

  if (submitted) {
    return (
      <div style={successStyle}>
        <p style={{ fontSize: "var(--font-size-title-small)", lineHeight: "var(--line-height-title-small)", fontWeight: "var(--font-weight-title-small)", letterSpacing: "var(--letter-spacing-title-small)" }}>
          If that email has a Kujera login, we&apos;ve sent a reset link.
        </p>
        <button
          type="button"
          className="auth-link"
          style={{ ...switchLinkStyle, marginTop: "var(--spacing-150)" }}
          onClick={() => onSwitch("login")}
        >
          Back to log in
        </button>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        setFormError(data?.error?.message ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }

      setSubmitted(true);
    } catch {
      setFormError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={formStyle}>
      <Field
        id="email"
        label="Email address"
        type="email"
        autoComplete="email"
        placeholder="amaka@example.ng"
        value={email}
        onChange={(e) => setEmail(e.target.value.toLowerCase())}
        required
      />
      {formError && (
        <p role="alert" style={errorTextStyle}>
          <CircleAlert size={16} aria-hidden="true" />
          <span>{formError}</span>
        </p>
      )}
      <button type="submit" className="btn-filled" style={submitStyle} disabled={submitting}>
        {submitting ? "Sending…" : "Send reset link"}
      </button>
      <p style={footerTextStyle}>
        <button type="button" className="auth-link" style={switchLinkStyle} onClick={() => onSwitch("login")}>
          Back to log in
        </button>
      </p>
    </form>
  );
}

const pageStyle: CSSProperties = {
  position: "relative",
  minHeight: "100vh",
  maxWidth: 1024,
  margin: "0 auto",
  paddingTop: "var(--spacing-800)",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
};

const cardStyle: CSSProperties = {
  width: "100%",
  maxWidth: 350,
  backgroundColor: "var(--surface-container-lowest)",
  border: "var(--border-hairline) solid var(--outline-variant)",
  borderRadius: "var(--radius-xl)",
  padding: "var(--card-padding-expanded)",
};

const contentStyle: CSSProperties = {
  width: "100%",
  maxWidth: 350,
};

const headingStyle: CSSProperties = {
  fontSize: "var(--font-size-headline-small)",
  lineHeight: "var(--line-height-headline-small)",
  fontWeight: "var(--font-weight-headline-small)",
  letterSpacing: "var(--letter-spacing-headline-small)",
  color: "var(--on-surface)",
  marginBottom: "var(--spacing-50)",
};

const subtitleStyle: CSSProperties = {
  fontSize: "var(--font-size-body-medium)",
  lineHeight: "var(--line-height-body-medium)",
  color: "var(--on-surface-variant)",
  marginBottom: "var(--spacing-300)",
};

const content: Record<View, { title: string; subtitle: string }> = {
  signup: { title: "Create Account", subtitle: "Sign up to create your space account on Kujera." },
  login: { title: "Log In", subtitle: "Sign in to manage your space." },
  forgot: { title: "Forgot password", subtitle: "Enter your email and we'll send a reset link." },
};

export function AuthView({ initialView }: { initialView?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [view, setView] = useState<View>(() => {
    if (initialView === "signup" || initialView === "login" || initialView === "forgot") {
      return initialView;
    }
    return "login";
  });

  const switchView = (next: View) => {
    setView(next);
    router.replace(`${pathname}?view=${next}`, { scroll: false });
  };

  return (
    <div style={pageStyle}>
      <Link href="/" className="auth-link" style={backLinkStyle}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to home
      </Link>

      <div style={contentStyle}>
        <h1 style={headingStyle}>{content[view].title}</h1>
        <p style={subtitleStyle}>{content[view].subtitle}</p>

        <div style={cardStyle}>
          {view === "signup" && <SignupForm onSwitch={switchView} />}
          {view === "login" && <LoginForm onSwitch={switchView} />}
          {view === "forgot" && <ForgotForm onSwitch={switchView} />}
        </div>
      </div>
    </div>
  );
}
