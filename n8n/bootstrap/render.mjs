#!/usr/bin/env node
// Renders the committed workflows (and optionally credentials) for one n8n instance.
//
//   node n8n/bootstrap/render.mjs --env n8n/.env.bootstrap --workflows out/
//   node n8n/bootstrap/render.mjs --workflows /tmp/wf --credentials /tmp/creds.json
//
// The committed JSON never contains secrets or environment-specific URLs: each
// workflow has a "Config" node whose values are filled in here, and secrets only
// ever reach n8n through its encrypted credential store.

import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    env: { type: "string" },
    workflows: { type: "string" },
    credentials: { type: "string" },
  },
});

if (args.env) {
  if (!existsSync(args.env)) throw new Error(`No env file at ${args.env}`);
  process.loadEnvFile(args.env);
}

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const CONFIG_FROM_ENV = {
  convexSiteUrl: "LENDLOOP_CONVEX_SITE_URL",
  fromEmail: "LENDLOOP_FROM_EMAIL",
  opsEmail: "LENDLOOP_OPS_EMAIL",
};

if (args.workflows) {
  const source = join(dirname(fileURLToPath(import.meta.url)), "..", "workflows");
  mkdirSync(args.workflows, { recursive: true });

  for (const file of readdirSync(source).filter((name) => name.endsWith(".json"))) {
    const workflow = JSON.parse(readFileSync(join(source, file), "utf8"));
    const config = workflow.nodes.find((node) => node.name === "Config");
    for (const assignment of config?.parameters.assignments.assignments ?? []) {
      const envName = CONFIG_FROM_ENV[assignment.name];
      if (envName) assignment.value = required(envName).replace(/\/+$/, "");
    }
    // A fresh version id makes n8n record and publish this revision instead of
    // keeping whichever version it published last time.
    workflow.versionId = randomUUID();
    writeFileSync(join(args.workflows, file), `${JSON.stringify(workflow, null, 2)}\n`);
    console.log(`Rendered ${file}`);
  }
}

if (args.credentials) {
  const secure = process.env.SMTP_SECURE === "true";
  const credentials = [
    {
      id: "llConvexToN8nKey",
      name: "LendLoop · Convex → n8n signing key",
      type: "crypto",
      data: { hmacSecret: required("CONVEX_TO_N8N_SECRET") },
    },
    {
      id: "llN8nToConvexKey",
      name: "LendLoop · n8n → Convex signing key",
      type: "crypto",
      data: { hmacSecret: required("N8N_TO_CONVEX_SECRET") },
    },
    {
      id: "llSmtpMailer0001",
      name: "LendLoop · SMTP",
      type: "smtp",
      data: {
        host: required("SMTP_HOST"),
        port: Number(required("SMTP_PORT")),
        secure,
        user: process.env.SMTP_USER ?? "",
        password: process.env.SMTP_PASSWORD ?? "",
        disableStartTls: !secure && !process.env.SMTP_USER,
      },
    },
  ];
  writeFileSync(args.credentials, JSON.stringify(credentials), { mode: 0o600 });
  console.log(`Rendered ${credentials.length} credentials`);
}
