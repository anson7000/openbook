import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  base: "./",
  plugins: [react()],
  optimizeDeps: {
    exclude: ["@openbook/tiptap-bsp"],
  },
  server: {
    port: 3001,
    strictPort: true,
  },
});
