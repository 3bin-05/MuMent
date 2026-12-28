import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

/**
 * Dev-only middleware that mounts `/server/vercel-entry.ts` directly inside Vite's Node.js
 * dev server so `/api/storage/*`, `/api/media/*`, and `/api/health` work out of the box
 * during `npm run dev` without needing a separate server process.
 * Strictly `apply: "serve"` — never included in production `vite build`.
 */
function localApiDevPlugin(mode: string): Plugin {
  return {
    name: "ument-local-api-dev",
    apply: "serve",
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), "");
      for (const [k, v] of Object.entries(env)) {
        if (!k.startsWith("VITE_") && process.env[k] === undefined) {
          process.env[k] = v;
        }
      }

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !(req.url === "/api" || req.url.startsWith("/api/"))) {
          next();
          return;
        }

        try {
          const mod = (await server.ssrLoadModule("/server/vercel-entry.ts")) as {
            default: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
          };
          await mod.default(req, res);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Local API handler failed.";
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(
            JSON.stringify({
              error: {
                code: "LOCAL_API_ERROR",
                message,
              },
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), localApiDevPlugin(mode)],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
  server: {
    port: 5173,
  },
  worker: {
    format: "es",
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-query": ["@tanstack/react-query"],
          "vendor-forms": ["react-hook-form", "@hookform/resolvers", "zod"],
          "vendor-firebase-auth": ["firebase/app", "firebase/auth"],
          "vendor-firebase-db": ["firebase/firestore"],
          "vendor-ui": ["lucide-react", "sonner", "class-variance-authority", "clsx", "tailwind-merge"],
          "vendor-gsap": ["gsap"],
          "vendor-charts": ["recharts"],
        },
      },
    },
  },
}));
