import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const DIR = join(__dirname, "../../n8n/workflows");
const workflows = readdirSync(DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({ file, json: JSON.parse(readFileSync(join(DIR, file), "utf8")) }));

type Node = {
  name: string;
  type: string;
  parameters: Record<string, unknown>;
  credentials?: Record<string, unknown>;
  retryOnFail?: boolean;
};

describe("exported n8n workflows", () => {
  test("there are three: notifications, reminders, error handling", () => {
    expect(workflows.map((w) => w.json.name).sort()).toEqual([
      "LendLoop · Error handler",
      "LendLoop · Loan event notifications",
      "LendLoop · Overdue reminders",
    ]);
  });

  test.each(workflows)("$file holds no secrets, only credential references", ({ json }) => {
    const raw = JSON.stringify(json);
    expect(raw).not.toMatch(/[A-Za-z0-9_-]{40,}/);
    expect(raw).not.toMatch(/\$env\./);
    expect(raw).not.toMatch(/password|hmacSecret/i);

    for (const node of json.nodes as Node[]) {
      for (const credential of Object.values(node.credentials ?? {})) {
        expect(Object.keys(credential as object).sort()).toEqual(["id", "name"]);
      }
    }
  });

  test.each(workflows)("$file keeps environment config in a single Config node", ({ json }) => {
    const raw = JSON.stringify(json.nodes.filter((n: Node) => n.name !== "Config"));
    expect(raw).not.toMatch(/https?:\/\/(?!\{)/);
  });

  test("trigger workflows report failures to the error handler", () => {
    const handler = workflows.find((w) => w.json.name === "LendLoop · Error handler")!;
    for (const { json } of workflows.filter((w) => w !== handler)) {
      expect(json.settings.errorWorkflow).toBe(handler.json.id);
    }
  });

  test("every network call and email retries before failing", () => {
    for (const { json } of workflows) {
      for (const node of json.nodes as Node[]) {
        if (node.type.endsWith(".httpRequest") || node.type.endsWith(".emailSend")) {
          expect(node.retryOnFail, `${json.name} → ${node.name}`).toBe(true);
        }
      }
    }
  });

  test("successful runs don't keep payloads (they contain emails)", () => {
    for (const { json } of workflows.filter((w) => w.json.name !== "LendLoop · Error handler")) {
      expect(json.settings.saveDataSuccessExecution).toBe("none");
    }
  });
});
