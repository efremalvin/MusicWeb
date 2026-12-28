import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;
const pixiStub = path.resolve(__dirname, "src/lib/pixiStub.ts");

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@pixi/app": pixiStub,
      "@pixi/core": pixiStub,
      "@pixi/display": pixiStub,
      "@pixi/filter-blur": pixiStub,
      "@pixi/filter-bulge-pinch": pixiStub,
      "@pixi/filter-color-matrix": pixiStub,
      "@pixi/sprite": pixiStub,
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "esnext",
  },
});
