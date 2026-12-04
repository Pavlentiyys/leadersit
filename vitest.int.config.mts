import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests against the dev Postgres from docker compose (yarn test:int).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: { include: ["src/**/*.int.test.ts"], environment: "node", setupFiles: ["dotenv/config"], fileParallelism: false, testTimeout: 30_000 },
});
