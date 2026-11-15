"use client";

import { useState } from "react";

const strongStyle = {
  fontSize: "var(--font-size-title-medium)",
  lineHeight: "var(--line-height-title-medium)",
  fontWeight: "var(--font-weight-title-medium)",
  color: "var(--on-surface)",
} as const;

const bodyStyle = {
  fontSize: "var(--font-size-body-medium)",
  lineHeight: "var(--line-height-body-medium)",
  color: "var(--on-surface-variant)",
} as const;

export function VerifyEmailBanner() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  async function verify() {
    setError(undefined);
    setNotice(undefined);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not verify. Please try again.");
        setSubmitting(false);
        return;
      }
      setNotice("Email verified ✅");
      setSubmitting(false);
    } catch {
      setError("Could not verify. Please try again.");
      setSubmitting(false);
    }
  }

  async function resend() {
    setError(undefined);
    setNotice(undefined);
    try {
      const res = await fetch("/api/auth/verify-email/resend", { method: "POST" });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not resend. Please try again.");
        return;
      }
      setNotice("A new code has been sent to your email.");
    } catch {
      setError("Could not resend. Please try again.");
    }
  }

  return (
    <div
      style={{
        marginTop: "var(--spacing-200)",
        padding: "var(--spacing-300)",
        border: "var(--border-hairline) solid var(--outline-variant)",
        borderRadius: "var(--radius-large)",
        backgroundColor: "var(--surface-container-low)",
        maxWidth: 480,
      }}
    >
      <strong style={strongStyle}>Verify your email address</strong>
      <p style={{ ...bodyStyle, marginTop: "var(--spacing-50)" }}>
        We sent a 6-digit code to your inbox. Enter it below.
      </p>

      <div style={{ display: "flex", gap: "var(--spacing-100)", marginTop: "var(--spacing-150)" }}>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          style={{
            width: "100%",
            padding: "var(--spacing-100) var(--spacing-150)",
            borderRadius: "var(--radius-medium)",
            border: "var(--border-hairline) solid var(--outline)",
            fontSize: "var(--font-size-body-large)",
            lineHeight: "var(--line-height-body-large)",
            color: "var(--on-surface)",
            backgroundColor: "var(--surface-container-lowest)",
          }}
        />
        <button
          type="button"
          onClick={verify}
          disabled={submitting || code.length !== 6}
          style={{
            whiteSpace: "nowrap",
            padding: "0 var(--spacing-200)",
            borderRadius: "var(--radius-medium)",
            border: "none",
            backgroundColor: "var(--primary)",
            color: "var(--on-primary)",
            fontSize: "var(--font-size-label-large)",
            lineHeight: "var(--line-height-label-large)",
            fontWeight: "var(--font-weight-label-large)",
            cursor: code.length === 6 && !submitting ? "pointer" : "not-allowed",
          }}
        >
          {submitting ? "Verifying…" : "Verify"}
        </button>
      </div>

      <button
        type="button"
        onClick={resend}
        disabled={submitting}
        style={{
          marginTop: "var(--spacing-100)",
          background: "none",
          border: "none",
          color: "var(--primary)",
          fontSize: "var(--font-size-label-large)",
          lineHeight: "var(--line-height-label-large)",
          fontWeight: "var(--font-weight-label-large)",
          cursor: submitting ? "not-allowed" : "pointer",
          padding: 0,
        }}
      >
        Resend code
      </button>

      {error && (
        <p
          style={{
            color: "var(--error)",
            fontSize: "var(--font-size-body-small)",
            lineHeight: "var(--line-height-body-small)",
            marginTop: "var(--spacing-100)",
          }}
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          style={{
            color: "var(--success)",
            fontSize: "var(--font-size-body-small)",
            lineHeight: "var(--line-height-body-small)",
            marginTop: "var(--spacing-100)",
          }}
        >
          {notice}
        </p>
      )}
    </div>
  );
}
