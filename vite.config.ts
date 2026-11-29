// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isMobileBuild = process.env["PING_MOBILE_BUILD"] === "1";
const appBasePath = isMobileBuild ? "/" : process.env["VITE_APP_BASE_PATH"] || "/app";

export default defineConfig({
  vite: {
    define: {
      "import.meta.env.VITE_APP_BASE_PATH": JSON.stringify(appBasePath),
    },
  },
  ...(isMobileBuild
    ? {
        nitro: {
          output: {
            dir: ".output-mobile",
            publicDir: ".output-mobile/public",
            serverDir: ".output-mobile/server",
          },
        },
      }
    : {}),
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error & /app routing wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    router: { basepath: appBasePath },
    ...(isMobileBuild ? { spa: { enabled: true } } : {}),
  },
});
