import fs from "node:fs"
import path from "node:path"
import { defineConfig, type Plugin } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

/**
 * Optional local mock mode (`MONITOR_MOCK=1 npm run dev`) that injects the
 * official-compatible stand-in hub script before app modules so you can develop
 * without a live hub running. Never active during `vite build`.
 */
function mockHubPlugin(): Plugin {
  return {
    name: "monitor-mock-hub",
    apply: "serve",
    configureServer(server) {
      if (process.env.MONITOR_MOCK !== "1") return
      const mockFile = path.resolve(import.meta.dirname, "scripts/mock-hub.js")
      server.middlewares.use("/__mock-hub.js", (_req, res, next) => {
        if (!fs.existsSync(mockFile)) return next()
        res.setHeader("content-type", "application/javascript; charset=utf-8")
        res.end(fs.readFileSync(mockFile, "utf8"))
      })
    },
    transformIndexHtml(html) {
      if (process.env.MONITOR_MOCK !== "1") return html
      return html.replace("<head>", '<head><script src="/__mock-hub.js"></script>')
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), mockHubPlugin()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  build: {
    chunkSizeWarningLimit: 600,
    // Keep country flag SVGs as separate files fetched on demand rather than
    // inlining all 260 flags into the main entry chunk.
    assetsInlineLimit: (file) => (file.includes("country-flag-icons") ? false : undefined),
  },
  server: {
    proxy:
      process.env.MONITOR_MOCK === "1"
        ? undefined
        : {
            "/api": {
              target: process.env.MONITOR_HUB || "http://127.0.0.1:9911",
              changeOrigin: true,
              ws: true,
            },
          },
  },
})
