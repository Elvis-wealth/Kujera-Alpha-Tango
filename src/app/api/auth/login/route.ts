import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import argon2 from "argon2";
import { cookies } from "next/headers";
import {
  authUserByEmail,
  authRecordLoginAttempt,
  authOwnerContext,
  authCreateSession,
} from "@/server/db";
import { hashToken, SESSION_COOKIE_NAME } from "@/server/session";
import { isIpBlocked, recordIpFailure, clearIpFailures, blockedResponse } from "@/server/rate-limit";

const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password: z.string().trim().min(1, "Enter your password."),
  })
  .strict();

const SESSION_DAYS = 30;

export async function POST(request: Request) {
  const blockedUntil = isIpBlocked(request, "login");
  if (blockedUntil) {
    return blockedResponse(blockedUntil);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid request." } },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return NextResponse.json({ error: { code: "VALIDATION", message } }, { status: 400 });
  }

  const { email, password } = parsed.data;

  // Same answer for "unknown email", "wrong password" and "locked out"
  // (PRD FR-18: the screen must not reveal whether an email has a login).
  const invalid = NextResponse.json(
    { error: { code: "INVALID_CREDENTIALS", message: "Incorrect email or password." } },
    { status: 401 }
  );

  const user = await authUserByEmail(email);
  if (!user || !user.passwordHash) {
    recordIpFailure(request, "login");
    return invalid;
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    recordIpFailure(request, "login");
    return invalid;
  }

  const passwordOk = await argon2.verify(user.passwordHash, password);
  if (!passwordOk) {
    await authRecordLoginAttempt(email, false);
    recordIpFailure(request, "login");
    return invalid;
  }

  await authRecordLoginAttempt(email, true);
  clearIpFailures(request, "login");

  const owner = await authOwnerContext(user.id);
  if (!owner) {
    return NextResponse.json(
      { error: { code: "NO_OWNER_SPACE", message: "No space found for this account." } },
      { status: 403 }
    );
  }

  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await authCreateSession({
    tokenHash,
    userId: user.id,
    organisationId: owner.organisationId,
    actingAs: "OWNER",
    staffId: owner.staffId,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
    path: "/",
  });

  return NextResponse.json({ ok: true });
}
