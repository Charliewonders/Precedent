import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

// The app lives in web/; /api goes to the local API (npm run api) during development.
export default defineConfig({
  plugins: [preact()],
  server: { port: 5173, proxy: { "/api": "http://localhost:8787" } },
  build: { outDir: "dist", sourcemap: true },
});
