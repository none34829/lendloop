import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "edge-runtime",
    include: ["tests/convex/**/*.test.ts", "tests/unit/**/*.test.ts"],
    server: { deps: { inline: ["convex-test"] } },
    // The first test in each file compiles every Convex module; on a cold cache
    // that can take longer than Vitest's 5s default.
    testTimeout: 30_000,
  },
});
