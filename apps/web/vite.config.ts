import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 4040,
    strictPort: true,
    proxy: { "/api": process.env.SLOPSTAR_API_URL ?? "http://localhost:8000" },
  },
  test: { environment: "jsdom" },
});
