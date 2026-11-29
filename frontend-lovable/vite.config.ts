// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// The analysis API is the FastAPI backend (python -m src.serve.app, port 8000). The dev server forwards /api/* to it,
// so the browser sees one origin and no CORS configuration is needed. Override with CRISK_API=http://host:port.
const API = process.env["CRISK_API"] ?? "http://127.0.0.1:8000";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    server: {
      host: "127.0.0.1", // this machine only: the proxied API has no login, so never expose it on the LAN
      proxy: { "/api": { target: API, changeOrigin: false } },
    },
  },
});
