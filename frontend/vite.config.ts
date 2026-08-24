import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Dev-only convenience so the app can call `/api/v1/...` without CORS
    // setup; the backend's CORS_ORIGIN in .env.example already assumes
    // this dev server origin regardless. Point target at wherever the
    // API server (src/server.ts) is actually running.
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
});
