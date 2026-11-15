import "server-only";
import { PrismaClient } from "@prisma/client";

// Global single instance of raw client (internal to this module only)
const globalForPrisma = globalThis as unknown as {
  rawPrisma: PrismaClient | undefined;
};

const rawPrisma =
  globalForPrisma.rawPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.rawPrisma = rawPrisma;
}

export type SessionRole = "MEMBER" | "DESK" | "OWNER" | "WEBHOOK" | "SYSTEM";

export interface SessionContext {
  organisationId: string;
  userId: string;
  memberId?: string | null;
  role: SessionRole;
}

/**
 * Creates an RLS-scoped transaction.
 * Sets app.org_id, app.user_id, app.member_id, and app.role with is_local=true.
 * Every query executed against the returned client is scoped to that transaction.
 */
export async function withRLS<T>(
  context: SessionContext,
  fn: (tx: PrismaClient) => Promise<T>
): Promise<T> {
  return rawPrisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT
        set_config('app.org_id', ${context.organisationId}, true),
        set_config('app.user_id', ${context.userId}, true),
        set_config('app.member_id', ${context.memberId ?? ""}, true),
        set_config('app.role', ${context.role}, true)
    `;
    return fn(tx as unknown as PrismaClient);
  });
}

/**
 * System-scoped transaction for webhooks (after signature verification) and cron jobs.
 */
export async function withSystemRLS<T>(
  organisationId: string,
  fn: (tx: PrismaClient) => Promise<T>
): Promise<T> {
  return rawPrisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT
        set_config('app.org_id', ${organisationId}, true),
        set_config('app.user_id', '', true),
        set_config('app.member_id', '', true),
        set_config('app.role', 'SYSTEM', true)
    `;
    return fn(tx as unknown as PrismaClient);
  });
}

// ============================================================================
// SECURITY DEFINER Function Wrappers
// Reference: .agents/rules/security-rls.md
// ============================================================================

export interface AuthSessionResult {
  sessionId: string;
  userId: string;
  email: string;
  emailVerified: boolean;
  organisationId: string;
  memberId: string | null;
  staffId: string | null;
  role: SessionRole;
}

export async function authSession(sessionTokenHash: string): Promise<AuthSessionResult | null> {
  const rows = await rawPrisma.$queryRaw<
    {
      session_id: string;
      user_id: string;
      email: string;
      email_verified: boolean;
      organisation_id: string;
      member_id: string | null;
      staff_id: string | null;
      role: string;
    }[]
  >`
    SELECT * FROM auth_session(${sessionTokenHash})
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    sessionId: row.session_id,
    userId: row.user_id,
    email: row.email,
    emailVerified: row.email_verified,
    organisationId: row.organisation_id,
    memberId: row.member_id,
    staffId: row.staff_id,
    role: row.role as SessionRole,
  };
}

export async function orgPaymentSecret(organisationId: string): Promise<string | null> {
  const rows = await rawPrisma.$queryRaw<{ secret: string }[]>`
    SELECT org_payment_secret(${organisationId}) as secret
  `;
  return rows[0]?.secret ?? null;
}

export async function orgWebhookSecret(organisationId: string): Promise<string | null> {
  const rows = await rawPrisma.$queryRaw<{ secret: string }[]>`
    SELECT org_webhook_secret(${organisationId}) as secret
  `;
  return rows[0]?.secret ?? null;
}

export async function orgSubscriptionStatus(organisationId: string): Promise<boolean> {
  const rows = await rawPrisma.$queryRaw<{ is_active: boolean }[]>`
    SELECT org_subscription_status(${organisationId}) as is_active
  `;
  return rows[0]?.is_active ?? false;
}

// ============================================================================
// Login and password reset (FR-18)
// ============================================================================

export interface LoginUser {
  id: string;
  email: string;
  passwordHash: string | null;
  failedPasswordCount: number;
  lockedUntil: Date | null;
}

export async function authUserByEmail(email: string): Promise<LoginUser | null> {
  const rows = await rawPrisma.$queryRaw<
    {
      id: string;
      email: string;
      password_hash: string | null;
      failed_password_count: number;
      locked_until: Date | null;
    }[]
  >`
    SELECT * FROM auth_user_by_email(${email})
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    failedPasswordCount: row.failed_password_count,
    lockedUntil: row.locked_until,
  };
}

export async function authRecordLoginAttempt(email: string, success: boolean): Promise<void> {
  await rawPrisma.$queryRaw`SELECT auth_record_login_attempt(${email}, ${success})`;
}

export interface OwnerContext {
  organisationId: string;
  staffId: string;
}

export async function authOwnerContext(userId: string): Promise<OwnerContext | null> {
  const rows = await rawPrisma.$queryRaw<{ organisation_id: string; staff_id: string }[]>`
    SELECT * FROM auth_owner_context(${userId})
  `;
  const row = rows[0];
  if (!row) return null;
  return { organisationId: row.organisation_id, staffId: row.staff_id };
}

export async function authCreateSession(params: {
  tokenHash: string;
  userId: string;
  organisationId: string;
  actingAs: "OWNER";
  staffId: string;
  expiresAt: Date;
}): Promise<void> {
  await rawPrisma.$queryRaw`
    SELECT auth_create_session(
      ${params.tokenHash},
      ${params.userId},
      ${params.organisationId},
      ${params.actingAs},
      ${params.staffId},
      ${params.expiresAt}
    )
  `;
}

export async function authRequestReset(
  email: string,
  tokenHash: string,
  expiresAt: Date
): Promise<boolean> {
  const rows = await rawPrisma.$queryRaw<{ has_login: boolean }[]>`
    SELECT auth_request_reset(${email}, ${tokenHash}, ${expiresAt}) AS has_login
  `;
  return rows[0]?.has_login ?? false;
}

// ============================================================================
// Email verification (FR-17 revision)
// ============================================================================

export interface CreateAccountResult {
  organisationId: string;
  userId: string;
  staffId: string;
}

export async function authCreateAccount(input: {
  spaceName: string;
  ownerName: string;
  email: string;
  passwordHash: string;
}): Promise<CreateAccountResult> {
  const rows = await rawPrisma.$queryRaw<
    { organisation_id: string; user_id: string; staff_id: string }[]
  >`
    SELECT * FROM auth_create_account(
      ${input.spaceName},
      ${input.ownerName},
      ${input.email},
      ${input.passwordHash}
    )
  `;
  const row = rows[0];
  if (!row) throw new Error("auth_create_account returned no row");
  return {
    organisationId: row.organisation_id,
    userId: row.user_id,
    staffId: row.staff_id,
  };
}

export async function authCreateEmailVerification(input: {
  userId: string;
  email: string;
  codeHash: string;
  expiresAt: Date;
}): Promise<void> {
  await rawPrisma.$queryRaw`
    SELECT auth_create_email_verification(
      ${input.userId},
      ${input.email},
      ${input.codeHash},
      ${input.expiresAt}
    )
  `;
}

export async function authVerifyEmail(userId: string, codeHash: string): Promise<boolean> {
  const rows = await rawPrisma.$queryRaw<{ auth_verify_email: boolean }[]>`
    SELECT auth_verify_email(${userId}, ${codeHash}) AS auth_verify_email
  `;
  return rows[0]?.auth_verify_email ?? false;
}

