import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // *.int.test.ts need Postgres and run via vitest.int.config.mts (yarn test:int)
  test: { include: ["src/**/*.test.ts"], exclude: ["**/node_modules/**", "src/**/*.int.test.ts"], environment: "node" },
});
