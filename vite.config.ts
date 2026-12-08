import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

// The app lives in web/; /api goes to the local API (npm run api) during development.
export default defineConfig({
  plugins: [preact()],
  server: { port: 5173, proxy: {
    // xfwd sends the page's own host, so Blink links point at the app, not the API port.
    "/api": { target: "http://localhost:8787", xfwd: true },
    "/actions.json": { target: "http://localhost:8787", xfwd: true },
  } },
  build: { outDir: "dist", sourcemap: true },
});
