import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  // Vercel previews of a branch often have no API settings, and the app stops at
  // "Loading" without them. Show the demo data there; production is unaffected.
  if (
    process.env.VERCEL_ENV === "preview" &&
    !env.VITE_API_MODE &&
    !env.VITE_API_BASE_URL
  )
    process.env.VITE_API_MODE = "mock";
  return {
    base: mode === "production" ? "/admin/" : "/",
    plugins: [react()],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "react-vendor": ["react", "react-dom", "react-router-dom"],
            "data-vendor": ["@tanstack/react-query"],
            "forms-vendor": ["react-hook-form", "@hookform/resolvers", "zod"],
            "icons-vendor": ["lucide-react"],
          },
        },
      },
    },
    server: {
      port: 5175,
      proxy: {
        "/api": {
          target: env.VITE_DEV_API_TARGET || "http://localhost:4000",
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: "jsdom",
      setupFiles: "./src/test/setup.ts",
      globals: true,
    },
  };
});
