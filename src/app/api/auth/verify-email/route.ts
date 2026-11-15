import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authVerifyEmail } from "@/server/db";
import { hashToken, getSession } from "@/server/session";
import { checkIpRateLimit, rateLimitedResponse } from "@/server/rate-limit";

const verifySchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
  })
  .strict();

export async function POST(request: Request) {
  const limit = checkIpRateLimit(request, "verify-email", 10, 15 * 60 * 1000);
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid request." } },
      { status: 400 }
    );
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return NextResponse.json({ error: { code: "VALIDATION", message } }, { status: 400 });
  }

  const codeHash = hashToken(parsed.data.code);
  const verified = await authVerifyEmail(session.userId, codeHash);

  if (!verified) {
    return NextResponse.json(
      { error: { code: "INVALID_CODE", message: "Incorrect or expired code." } },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
