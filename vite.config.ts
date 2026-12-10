import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Strict Content-Security-Policy for production builds only
// (the dev server needs inline scripts for React Fast Refresh).
const csp = (): Plugin => ({
  name: "inject-csp",
  transformIndexHtml: {
    order: "post",
    handler(html, ctx) {
      if (ctx.server) return html;
      const policy =
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: https: http:; font-src 'self' data:; connect-src 'self'";
      return html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
    },
  },
});

export default defineConfig({
  base: "./",
  plugins: [react(), csp()],
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true },
});
