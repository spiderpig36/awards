import { build } from "vite";
import { resolve } from "node:path";

const config = {
  configFile: false,
  envFile: false,
  root: resolve("standalone"),
  resolve: {
    alias: {
      "@": resolve("."),
      "cloudflare:workers": resolve("standalone/storage.mjs"),
    },
  },
  css: { postcss: resolve(".") },
};

await build({
  ...config,
  publicDir: resolve("public"),
  build: { outDir: resolve("dist/node/public"), emptyOutDir: true },
});
await build({
  ...config,
  publicDir: false,
  build: {
    ssr: resolve("standalone/server.mjs"),
    outDir: resolve("dist/node"),
    emptyOutDir: false,
    rolldownOptions: { output: { entryFileNames: "server.mjs" } },
  },
});
