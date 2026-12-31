import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  build: { rolldownOptions: { input: ["index.html", "phone.html"] } },
  server: {
    host: "0.0.0.0",
    port: 4040,
    strictPort: true,
    proxy: { "/api": process.env.SLOPSTAR_API_URL ?? "http://localhost:8000" },
  },
  test: {
    environment: "jsdom",
    coverage: {
      // Rules only. Components and adapters have tests but no threshold.
      include: ["src/domains/*/domain/**/*.ts", "src/domains/microphones/{analyzer,feedback}.ts"],
      exclude: ["src/**/*.test.ts"],
      reporter: ["text"],
      thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
    },
  },
});
