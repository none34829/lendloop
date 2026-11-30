// HMAC-SHA256 request signing shared by both directions of the n8n integration.
//
//   X-LendLoop-Timestamp: <unix seconds>
//   X-LendLoop-Signature: hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))
//
// Each direction has its own secret, and receivers reject stale timestamps.

export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const SIGNATURE_TOLERANCE_SECONDS = 5 * 60;
export const MIN_SECRET_LENGTH = 32;

const encoder = new TextEncoder();

async function importKey(secret: string) {
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export async function signPayload(secret: string, timestamp: number, body: string) {
  const key = await importKey(secret);
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`)));
}

export async function signedHeaders(secret: string, body: string, now = Date.now()) {
  const timestamp = Math.floor(now / 1000);
  return {
    [TIMESTAMP_HEADER]: String(timestamp),
    [SIGNATURE_HEADER]: await signPayload(secret, timestamp, body),
  };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "missing" | "stale" | "mismatch" };

export async function verifySignature(input: {
  secret: string;
  body: string;
  timestamp: string | null;
  signature: string | null;
  now?: number;
}): Promise<VerifyResult> {
  const { secret, body, timestamp, signature, now = Date.now() } = input;
  if (!timestamp || !signature) return { ok: false, reason: "missing" };

  const seconds = Number(timestamp);
  if (!Number.isInteger(seconds)) return { ok: false, reason: "missing" };
  if (Math.abs(now / 1000 - seconds) > SIGNATURE_TOLERANCE_SECONDS) {
    return { ok: false, reason: "stale" };
  }

  const expected = fromHex(signature.trim());
  if (!expected) return { ok: false, reason: "mismatch" };

  // crypto.subtle.verify compares in constant time.
  const key = await importKey(secret);
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    expected,
    encoder.encode(`${seconds}.${body}`),
  );
  return valid ? { ok: true } : { ok: false, reason: "mismatch" };
}
