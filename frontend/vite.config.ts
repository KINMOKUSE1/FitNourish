import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-runtime": ["react", "react-dom", "react-dom/client"],
        },
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api/v1": {
        target: process.env.FN_API_TARGET ?? "http://127.0.0.1:8000",
      },
    },
  },
  test: {
    maxWorkers: 2,
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://127.0.0.1:5173" } },
    setupFiles: ["./src/test-setup.ts"],
  },
});
