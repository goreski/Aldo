import { readFile } from "node:fs/promises";
import { strToU8, zipSync } from "fflate";

export async function prosirenje(most: string, adresa: string): Promise<Uint8Array<ArrayBuffer>> {
  const manifest = {
    manifest_version: "0.3", name: "aldo", display_name: "Aldo", version: "1.2.0",
    description: "Čita knjige u Aldu i priprema prijedloge koje odobrava osoba.",
    author: { name: "Aldo" }, icon: "icon.png",
    server: {
      type: "node", entry_point: "index.js",
      mcp_config: { command: "node", args: ["${__dirname}/index.js", "${user_config.mape}"], env: { ALDO_URL: "${user_config.adresa}", ALDO_KLJUC: "${user_config.kljuc}" } },
    },
    tools_generated: true,
    user_config: {
      adresa: { type: "string", title: "Adresa Alda", description: "Adresa koju otvarate u pregledniku", default: adresa, required: true },
      kljuc: { type: "string", title: "Ključ", description: "Iz Alda, ekran Povezivanje", sensitive: true, required: true },
      mape: { type: "directory", title: "Mape za uvoz", description: "Samo iz ovih mapa Claude smije slati datoteke u Aldo. Nije obvezno.", multiple: true, required: false },
    },
    compatibility: { platforms: ["win32", "darwin"], runtimes: { node: ">=20.12" } },
  };
  return zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
    "package.json": strToU8('{"type":"module"}'),
    "index.js": await readFile(most),
    "icon.png": await readFile(new URL("./ikona.png", import.meta.url)),
  }) as Uint8Array<ArrayBuffer>;
}
