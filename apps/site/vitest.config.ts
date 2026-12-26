import mdx from "@mdx-js/rollup";
import remarkGfm from "remark-gfm";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [{ enforce: "pre", ...mdx({ remarkPlugins: [remarkGfm] }) }],
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.{ts,tsx}"],
    // Reuse each worker's jsdom and compiled pages. Starting both again for every file took
    // twice as long as the tests. A test that changes a global must put it back.
    isolate: false,
    // These limits only catch a test that hangs. Nothing here waits on a clock, so a slow
    // answer from a busy runner isn't a failure.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    setupFiles: ["tests/support/setup.ts"],
  },
});
