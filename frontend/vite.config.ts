import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const apiProxy = {
  "/api/v1": { target: process.env.FN_API_TARGET ?? "http://127.0.0.1:8000" },
};
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: apiProxy,
  },
  preview: { proxy: apiProxy },
  test: {
    maxWorkers: 2,
    testTimeout: 15000,
    hookTimeout: 30000,
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://127.0.0.1:5173" } },
    setupFiles: ["./src/test-setup.ts"],
  },
});
