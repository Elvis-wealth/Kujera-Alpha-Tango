import "server-only";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { env } from "./env";

// IP-based, fixed-window rate limiter (the industry-standard pattern: a
// per-(route, hashed-IP) window that returns 429 + Retry-After when exceeded).
//
// In-memory store is correct for a single instance (local dev or one server).
// For a multi-instance / serverless deploy, swap `buckets` for Redis or Upstash;
// the call sites in the routes stay unchanged.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: Date;
}

function consumeBucket(key: string, max: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    if (buckets.size > MAX_BUCKETS) {
      const first = buckets.keys().next().value;
      if (first !== undefined) buckets.delete(first);
    }
    return { ok: true, remaining: max - 1, resetAt: new Date(resetAt) };
  }

  bucket.count += 1;
  if (bucket.count > max) {
    return { ok: false, remaining: 0, resetAt: new Date(bucket.resetAt) };
  }
  return { ok: true, remaining: max - bucket.count, resetAt: new Date(bucket.resetAt) };
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "127.0.0.1"; // local dev fallback (no proxy)
}

function keyFor(route: string, ip: string): string {
  return crypto.createHash("sha256").update(`${route}:${ip}:${env.RATE_LIMIT_SALT}`).digest("hex");
}

export function checkIpRateLimit(
  request: Request,
  route: string,
  max: number,
  windowMs: number
): RateLimitResult {
  return consumeBucket(keyFor(route, clientIp(request)), max, windowMs);
}

export function rateLimitedResponse(resetAt: Date): NextResponse {
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Too many requests. Please try again later." } },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

// ---------------------------------------------------------------------------
// Failure-based (fail2ban-style): after N failed attempts per IP, block that
// IP for a period. In-memory only, never persisted to the database.
// ---------------------------------------------------------------------------

interface FailureBucket {
  count: number;
  blockedUntil: number | null;
}

const failureBuckets = new Map<string, FailureBucket>();
const MAX_FAILURES = 5;
const BLOCK_MS = 60 * 60 * 1000; // 1 hour

/** Returns the epoch-ms the IP is blocked until, or null if not blocked. */
export function isIpBlocked(request: Request, route: string): number | null {
  const bucket = failureBuckets.get(keyFor(route, clientIp(request)));
  if (bucket?.blockedUntil && bucket.blockedUntil > Date.now()) {
    return bucket.blockedUntil;
  }
  return null;
}

/** Records a failed attempt; blocks the IP for BLOCK_MS once MAX_FAILURES is hit. */
export function recordIpFailure(request: Request, route: string): void {
  const key = keyFor(route, clientIp(request));
  const bucket = failureBuckets.get(key) ?? { count: 0, blockedUntil: null };
  if (bucket.blockedUntil && bucket.blockedUntil > Date.now()) {
    return;
  }
  bucket.count += 1;
  if (bucket.count >= MAX_FAILURES) {
    bucket.blockedUntil = Date.now() + BLOCK_MS;
    bucket.count = 0;
  }
  failureBuckets.set(key, bucket);
}

/** Clears the failure streak after a successful attempt. */
export function clearIpFailures(request: Request, route: string): void {
  failureBuckets.delete(keyFor(route, clientIp(request)));
}

export function blockedResponse(blockedUntil: number): NextResponse {
  const retryAfterSeconds = Math.max(1, Math.ceil((blockedUntil - Date.now()) / 1000));
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Too many failed attempts. Please try again later." } },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}
