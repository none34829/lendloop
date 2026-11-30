import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { signedHeaders, verifySignature } from "../../convex/lib/signing";
import { rangesOverlap } from "../../convex/lib/dates";

const SECRET = "a-shared-secret-that-is-long-enough-1234";

describe("request signing", () => {
  test("matches a plain Node HMAC, which is what the n8n Crypto node computes", async () => {
    const body = JSON.stringify({ reminderKey: "overdue:abc:2026-11-30", status: "sent" });
    const headers = await signedHeaders(SECRET, body, 1_800_000_000_000);
    const expected = createHmac("sha256", SECRET).update(`1800000000.${body}`).digest("hex");
    expect(headers["X-LendLoop-Signature"]).toBe(expected);
  });

  test("verifies a fresh signature and rejects anything altered", async () => {
    const now = Date.now();
    const body = '{"status":"sent"}';
    const headers = await signedHeaders(SECRET, body, now);
    const input = {
      secret: SECRET,
      body,
      timestamp: headers["X-LendLoop-Timestamp"],
      signature: headers["X-LendLoop-Signature"],
      now,
    };

    expect(await verifySignature(input)).toEqual({ ok: true });
    expect(await verifySignature({ ...input, body: '{"status":"failed"}' })).toMatchObject({
      ok: false,
    });
    expect(await verifySignature({ ...input, secret: `${SECRET}x` })).toMatchObject({ ok: false });
    expect(await verifySignature({ ...input, signature: null })).toEqual({
      ok: false,
      reason: "missing",
    });
    expect(await verifySignature({ ...input, now: now + 6 * 60 * 1000 })).toEqual({
      ok: false,
      reason: "stale",
    });
  });
});

describe("date ranges", () => {
  test("are inclusive, so back-to-back loans on the same day clash", () => {
    const a = { startDate: "2026-12-01", endDate: "2026-12-03" };
    expect(rangesOverlap(a, { startDate: "2026-12-03", endDate: "2026-12-05" })).toBe(true);
    expect(rangesOverlap(a, { startDate: "2026-12-04", endDate: "2026-12-05" })).toBe(false);
  });
});
