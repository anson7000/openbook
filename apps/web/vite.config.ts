import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import svgr from "vite-plugin-svgr";

import { defineConfig, loadEnv } from "vite";
import { aiMiddleware } from "./vite-plugin-ai.ts";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Empty prefix so server-side secrets (AI_API_KEY) are readable here without
  // being exposed through import.meta.env.
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
      }),
      react(),
      tailwindcss(),
      // Only transforms imports ending in `?react`, so `import icon from "./icon.svg"`
      // keeps returning a URL as usual.
      svgr(),
      aiMiddleware(env),
    ],
  };
});
