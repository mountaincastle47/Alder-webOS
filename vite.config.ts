import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    target: "chrome79",
    cssTarget: "chrome79",
    outDir: "dist",
    assetsInlineLimit: 0,
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    port: 1420,
    strictPort: false,
  },
});
