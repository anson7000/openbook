import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  base: "./",
  plugins: [react()],
  optimizeDeps: {
    exclude: ["@openbook/tiptap-ai"],
  },
  server: {
    port: 3002,
    strictPort: true,
  },
});
