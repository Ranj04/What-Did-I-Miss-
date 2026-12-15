import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Tests must never reach live Butterbase / Slack: integration env vars are
    // cleared in tests/setup.ts so every adapter runs in demo mode.
    setupFiles: ["tests/setup.ts"],
  },
});
