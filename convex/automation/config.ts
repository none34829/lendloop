import { MIN_SECRET_LENGTH } from "../lib/signing";

function readSecret(name: string): string | null {
  const value = process.env[name];
  if (!value) return null;
  if (value.length < MIN_SECRET_LENGTH) {
    throw new Error(`${name} must be at least ${MIN_SECRET_LENGTH} characters long.`);
  }
  return value;
}

/** Where loan events go. Null means automation is switched off for this deployment. */
export function outboundConfig() {
  const webhookUrl = process.env.N8N_LOAN_EVENTS_URL;
  const signingSecret = readSecret("CONVEX_TO_N8N_SECRET");
  return webhookUrl && signingSecret ? { webhookUrl, signingSecret } : null;
}

export function inboundSecret() {
  return readSecret("N8N_TO_CONVEX_SECRET");
}

export function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}
