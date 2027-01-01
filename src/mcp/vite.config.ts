import { defineConfig } from "vite";

export default defineConfig({
  ssr: { noExternal: true },
  build: { ssr: "most.ts", outDir: "../../dist-most", emptyOutDir: true, target: "node20", rolldownOptions: { experimental: { attachDebugInfo: "none" }, output: { entryFileNames: "index.js" } } },
});
