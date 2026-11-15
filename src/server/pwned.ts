import "server-only";
import crypto from "crypto";

// Have I Been Pwned "Pwned Passwords" k-anonymity check.
// Only the first 5 hex chars of the SHA-1 hash leave the server, so the full
// password never does. https://haveibeenpwned.com/API/v3#PwnedPasswords

const RANGE_URL = "https://api.pwnedpasswords.com/range/";
const TIMEOUT_MS = 5000;

function sha1Hex(password: string): string {
  return crypto.createHash("sha1").update(password).digest("hex").toUpperCase();
}

/** Returns true if the password appears in a known data breach. */
export async function isPasswordBreached(password: string): Promise<boolean> {
  const hash = sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  const response = await fetch(`${RANGE_URL}${prefix}`, {
    headers: { "User-Agent": "kujera" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`HIBP range request failed: ${response.status}`);
  }

  const body = await response.text();
  return body
    .split(/\r?\n/)
    .some((line) => line.slice(0, 35) === suffix);
}
