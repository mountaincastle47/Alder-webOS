import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * LG webOS loads packaged web apps from `file://` (Chromium 79 on CineBeam Q HU710PB-GL).
 * `<script type="module">` and `crossorigin` attributes are blocked by Chromium's `file://`
 * CORS policy (`origin: null`), causing an empty black screen.
 * This plugin strips those attributes and moves the classic IIFE script to the end of <body>.
 */
function webosClassicHtml(): Plugin {
  return {
    name: "webos-classic-html",
    apply: "build",
    enforce: "post",
    transformIndexHtml(html) {
      let scriptTag = "";
      let out = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>\s*/gi, (_match, src) => {
        scriptTag = `<script src="${src}"></script>`;
        return "";
      });
      out = out.replace(/\s*crossorigin(?:="[^"]*")?/gi, "");
      out = out.replace(/\s*type="module"/gi, "");
      if (scriptTag) {
        out = out.replace("</body>", `  ${scriptTag}\n  </body>`);
      }
      return out;
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), webosClassicHtml()],
  build: {
    target: "chrome79",
    cssTarget: "chrome79",
    outDir: "dist",
    assetsInlineLimit: 0,
    emptyOutDir: true,
    sourcemap: false,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: "iife",
        inlineDynamicImports: true,
        entryFileNames: "assets/alder.js",
        assetFileNames: "assets/[name].[ext]",
      },
    },
  },
  server: {
    port: 1420,
    strictPort: false,
  },
});
