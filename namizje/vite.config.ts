import { defineConfig } from "vite";

export default defineConfig({
  ssr: { noExternal: true, external: ["electron"] },
  build: { ssr: "glavni.ts", outDir: "program/namizje", target: "node24", rolldownOptions: { output: { entryFileNames: "glavni.js" } } },
});
