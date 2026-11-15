import { redirect } from "next/navigation";
import { getSession } from "@/server/session";
import { VerifyEmailBanner } from "./verify-email-banner";

export default async function OwnerPage() {
  const session = await getSession();
  if (!session) {
    redirect("/auth?view=login");
  }
  if (session.role !== "OWNER") {
    redirect("/auth?view=login");
  }

  return (
    <main
      style={{
        maxWidth: "var(--content-max-width)",
        margin: "0 auto",
        padding: "var(--spacing-400)",
      }}
    >
      <h1
        style={{
          fontSize: "var(--font-size-headline-small)",
          lineHeight: "var(--line-height-headline-small)",
          fontWeight: "var(--font-weight-headline-small)",
          letterSpacing: "var(--letter-spacing-headline-small)",
          color: "var(--on-surface)",
        }}
      >
        Your dashboard
      </h1>
      <p
        style={{
          fontSize: "var(--font-size-body-medium)",
          lineHeight: "var(--line-height-body-medium)",
          color: "var(--on-surface-variant)",
        }}
      >
        Signed in as {session.email}
      </p>
      {!session.emailVerified && <VerifyEmailBanner />}
      <p
        style={{
          fontSize: "var(--font-size-body-medium)",
          lineHeight: "var(--line-height-body-medium)",
          color: "var(--on-surface-variant)",
          marginTop: "var(--spacing-300)",
        }}
      >
        Welcome to your space. Setup tools will appear here.
      </p>
    </main>
  );
}
