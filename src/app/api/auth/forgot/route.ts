import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { authRequestReset } from "@/server/db";
import { hashToken } from "@/server/session";
import { env } from "@/server/env";
import { sendPasswordResetEmail } from "@/server/email";
import {
  checkIpRateLimit,
  rateLimitedResponse,
  isIpBlocked,
  recordIpFailure,
  clearIpFailures,
  blockedResponse,
} from "@/server/rate-limit";

const forgotSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  })
  .strict();

export async function POST(request: Request) {
  const limit = checkIpRateLimit(request, "forgot", 5, 60 * 60 * 1000);
  if (!limit.ok) {
    return rateLimitedResponse(limit.resetAt);
  }

  const blockedUntil = isIpBlocked(request, "forgot");
  if (blockedUntil) {
    return blockedResponse(blockedUntil);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    recordIpFailure(request, "forgot");
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid request." } },
      { status: 400 }
    );
  }

  const parsed = forgotSchema.safeParse(body);
  if (!parsed.success) {
    recordIpFailure(request, "forgot");
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return NextResponse.json({ error: { code: "VALIDATION", message } }, { status: 400 });
  }

  const { email } = parsed.data;

  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  const hasLogin = await authRequestReset(email, tokenHash, expiresAt);

  if (hasLogin) {
    const resetUrl = `${env.APP_URL}/reset?token=${token}`;
    void sendPasswordResetEmail({ to: email, resetUrl }).catch(() => {
      console.error("forgot: reset email failed to send");
    });
  }

  // Always the same answer, whether or not the email has a login (PRD FR-18).
  clearIpFailures(request, "forgot");
  return NextResponse.json({ ok: true });
}
