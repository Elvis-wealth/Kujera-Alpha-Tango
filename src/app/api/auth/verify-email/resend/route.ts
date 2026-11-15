import "server-only";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { authCreateEmailVerification } from "@/server/db";
import { hashToken, getSession } from "@/server/session";
import { sendEmailVerificationCode } from "@/server/email";
import { checkIpRateLimit, rateLimitedResponse } from "@/server/rate-limit";

function generateVerificationCode(): string {
  const value = crypto.randomBytes(3).readUIntBE(0, 3) % 1_000_000;
  return String(value).padStart(6, "0");
}

export async function POST(request: Request) {
  const limit = checkIpRateLimit(request, "verify-email-resend", 5, 60 * 60 * 1000);
  if (!limit.ok) {
    return rateLimitedResponse(limit.resetAt);
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to verify your email." } },
      { status: 401 }
    );
  }

  const code = generateVerificationCode();
  const codeHash = hashToken(code);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await authCreateEmailVerification({
    userId: session.userId,
    email: session.email,
    codeHash,
    expiresAt,
  });

  void sendEmailVerificationCode({ to: session.email, code }).catch(() => {
    console.error("verify: verification code email failed to send");
  });

  return NextResponse.json({ ok: true });
}
