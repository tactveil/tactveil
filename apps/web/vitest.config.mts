import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "server-only": path.resolve(import.meta.dirname, "tests/empty.ts"),
      "@": import.meta.dirname,
    },
  },
  test: {
    env: { PGLITE_DIR: "memory://", TACTVEIL_MASTER_KEY: Buffer.alloc(32, 7).toString("base64"), TACTVEIL_ORIGIN: "http://localhost:3000" },
    testTimeout: 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
