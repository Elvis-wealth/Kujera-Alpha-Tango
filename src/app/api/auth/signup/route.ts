import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import argon2 from "argon2";
import { cookies } from "next/headers";
import { authCreateAccount, authCreateEmailVerification, authCreateSession } from "@/server/db";
import { hashToken, SESSION_COOKIE_NAME } from "@/server/session";
import { sendEmailVerificationCode, sendWelcomeEmail } from "@/server/email";
import { isPasswordBreached } from "@/server/pwned";
import {
  checkIpRateLimit,
  rateLimitedResponse,
  isIpBlocked,
  recordIpFailure,
  clearIpFailures,
  blockedResponse,
} from "@/server/rate-limit";

const signupSchema = z
  .object({
    spaceName: z.string().trim().min(1, "Enter your space name.").max(120, "Space name is too long."),
    ownerName: z.string().trim().min(2, "Enter your first and last name."),
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password: z
      .string()
      .trim()
      .min(10, "Password must be at least 10 characters.")
      .regex(/[A-Z]/, "Password needs at least 1 uppercase letter.")
      .regex(/[a-z]/, "Password needs at least 1 lowercase letter.")
      .regex(/[0-9]/, "Password needs at least 1 number.")
      .regex(/[^A-Za-z0-9]/, "Password needs at least 1 special character."),
    dpaAccepted: z.boolean().refine((value) => value === true, {
      message: "You must accept the terms and the data processing agreement.",
    }),
  })
  .strict();

const SESSION_DAYS = 30;

function generateVerificationCode(): string {
  const value = crypto.randomBytes(3).readUIntBE(0, 3) % 1_000_000;
  return String(value).padStart(6, "0");
}

export async function POST(request: Request) {
  const limit = checkIpRateLimit(request, "signup", 5, 60 * 60 * 1000);
  if (!limit.ok) {
    return rateLimitedResponse(limit.resetAt);
  }

  const blockedUntil = isIpBlocked(request, "signup");
  if (blockedUntil) {
    return blockedResponse(blockedUntil);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    recordIpFailure(request, "signup");
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid request." } },
      { status: 400 }
    );
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    recordIpFailure(request, "signup");
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return NextResponse.json({ error: { code: "VALIDATION", message } }, { status: 400 });
  }

  const { spaceName, ownerName, email, password } = parsed.data;

  // Reject passwords known to have appeared in a data breach (HIBP k-anonymity).
  let breached = false;
  try {
    breached = await isPasswordBreached(password);
  } catch {
    console.error("signup: breached-password check failed");
  }
  if (breached) {
    recordIpFailure(request, "signup");
    return NextResponse.json(
      {
        error: {
          code: "BREACHED_PASSWORD",
          message: "This password has appeared in a data breach. Please choose a different password.",
        },
      },
      { status: 400 }
    );
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  // Create the account immediately (space, owner login, staff, trial invoice).
  const account = await authCreateAccount({ spaceName, ownerName, email, passwordHash }).catch(
    () => null
  );
  if (!account) {
    recordIpFailure(request, "signup");
    console.error("signup: auth_create_account failed");
    return NextResponse.json(
      { error: { code: "SIGNUP_FAILED", message: "Something went wrong. Please try again." } },
      { status: 500 }
    );
  }

  // Generate the 6-digit verification code, store its hash, and email it.
  const code = generateVerificationCode();
  const codeHash = hashToken(code);
  const codeExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  await authCreateEmailVerification({
    userId: account.userId,
    email,
    codeHash,
    expiresAt: codeExpiresAt,
  });
  void sendEmailVerificationCode({ to: email, code }).catch(() => {
    console.error("signup: verification code email failed to send");
  });

  // Welcome email in the background.
  void sendWelcomeEmail({ to: email, ownerName, spaceName }).catch(() => {
    console.error("signup: welcome email failed to send");
  });

  // Auto-login: create the session cookie.
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const sessionExpiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await authCreateSession({
    tokenHash,
    userId: account.userId,
    organisationId: account.organisationId,
    actingAs: "OWNER",
    staffId: account.staffId,
    expiresAt: sessionExpiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
    path: "/",
  });

  clearIpFailures(request, "signup");
  return NextResponse.json({ ok: true });
}
