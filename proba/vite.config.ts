import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";
import glavno from "../web/vite.config.ts";

const korijen = join(import.meta.dirname, ".."), paket = (p: string) => join(korijen, "node_modules", p), zamjena = (f: string) => join(import.meta.dirname, "zamjene", f);
const NEMA = zamjena("nema.ts");
const ZAMJENE: Record<string, string> = {
  "node:sqlite": zamjena("baza.ts"), "node:fs": zamjena("datoteke.ts"), "node:fs/promises": zamjena("datotekeObecanja.ts"), "node:crypto": zamjena("kriptografija.ts"),
  "node:zlib": zamjena("sazimanje.ts"), "node:stream": zamjena("tokovi.ts"), "node:stream/promises": zamjena("tokovi.ts"), "node:path": paket("path-browserify/index.js"),
  events: paket("events/events.js"), "node:events": paket("events/events.js"),
  "node:string_decoder": paket("string_decoder/lib/string_decoder.js"), buffer: paket("buffer/index.js"), "node:buffer": paket("buffer/index.js"),
  "@napi-rs/canvas": zamjena("platno.ts"), "pdfjs-dist/legacy/build/pdf.mjs": zamjena("pdf.ts"), "read-excel-file/node": paket("read-excel-file/universal/index.js"),
  ...Object.fromEntries(["node:child_process", "node:https", "node:net", "node:os", "node:readline/promises", "node:tls", "node:url", "node:util", "node:worker_threads", "nodemailer", "pg", "xml-crypto", "@hono/node-server/conninfo", "@hono/node-server/serve-static"].map((m) => [m, NEMA])),
};
const PDF_PISMA = paket("pdfjs-dist/standard_fonts"), IZVOR = "file:///aldo/";

function paketi(): string {
  const { packages } = JSON.parse(readFileSync(join(korijen, "package-lock.json"), "utf8")) as { packages: Record<string, { dev?: boolean; dependencies?: Record<string, string> }> };
  const ulaze = ["@noble/ciphers", "@noble/hashes", "@sqlite.org/sqlite-wasm", "buffer", "memfs", "path-browserify", "process", "readable-stream"];
  for (const n of ulaze) {
    const p = packages[`node_modules/${n}`];
    if (!p) throw new Error(`Paketa ${n} nema u package-lock.json`);
    delete p.dev;
    for (const d of Object.keys(p.dependencies ?? {})) if (!ulaze.includes(d)) ulaze.push(d);
  }
  return JSON.stringify({ packages });
}

const proba = (): Plugin => ({
  name: "aldo-proba",
  enforce: "pre",
  resolveId(id, tko) {
    if (id === "virtual:datoteke") return "\0datoteke";
    if (ZAMJENE[id] && tko !== ZAMJENE[id]) return ZAMJENE[id];
    if (id.startsWith("node:")) this.error(`${id} (${tko}) nema zamjenu za preglednik. Dodajte je u proba/vite.config.ts`);
  },
  load(id) {
    if (id !== "\0datoteke") return;
    const sve: Record<string, string> = {};
    const dodaj = (put: string) => { sve[`/aldo/${put}`] = readFileSync(join(korijen, put), /\.(xls|png)$/.test(put) ? "base64" : "utf8"); };
    for (const f of readdirSync(join(korijen, "src"), { recursive: true }) as string[]) if (/\.(sql|txt|xls|png)$/.test(f) && !f.startsWith("postgres")) dodaj(join("src", f).replaceAll("\\", "/"));
    sve["/aldo/package-lock.json"] = paketi();
    return `export default import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: "asset", name: "datoteke.json", source: JSON.stringify(sve) })}`;
  },
  transform(kod, id) {
    const put = relative(korijen, id).replaceAll("\\", "/");
    if (!/^src\/.*\.ts$/.test(put)) return;
    return kod.replaceAll("import.meta.resolve(", `((p) => "${IZVOR}package-lock.json")(`).replaceAll("import.meta.url", JSON.stringify(IZVOR + put)).replaceAll("import.meta.dirname", JSON.stringify(`/aldo/${dirname(put)}`));
  },
});

export default defineConfig({
  ...glavno,
  base: "./",
  root: join(korijen, "web"),
  plugins: [
    proba(), ...glavno.plugins!,
    { name: "aldo-proba-stranica", transformIndexHtml: { order: "pre", handler: (html) => html.replace("/src/main.tsx", "../proba/ulaz.ts") },
      generateBundle() { for (const f of readdirSync(PDF_PISMA)) this.emitFile({ type: "asset", fileName: `assets/pdf-pisma/${f}`, source: readFileSync(join(PDF_PISMA, f)) }); } },
  ],
  worker: { format: "es", plugins: () => [proba()] },
  build: { ...glavno.build, outDir: join(korijen, "dist-proba") },
});
