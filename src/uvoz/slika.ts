import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Necitljivo } from "./tablica.ts";

export interface Stranica {
  brojStranica: number;
  tekst: string;
  slika(): Promise<Uint8Array>;
}

const NAJVECA = 1600;
const NAJVISE_TOCAKA = 100_000_000;
const platno = () => import("@napi-rs/canvas");

export async function stranica(vrsta: string, sadrzaj: Uint8Array, broj: number): Promise<Stranica> {
  if (vrsta === "slika") {
    if (broj !== 1) throw new Necitljivo("Dokument nema tu stranicu");
    return { brojStranica: 1, tekst: "", slika: () => smanji(sadrzaj) };
  }
  if (vrsta !== "pdf") throw new Necitljivo("Pregled postoji samo za slike i PDF");
  return izPdfa(sadrzaj, broj);
}

export function brojTocaka(b: Uint8Array): number | null {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    if (b[0] === 0x89) return d.getUint32(16) * d.getUint32(20);
    if (b[0] === 0x52) {
      const vrsta = String.fromCharCode(...b.subarray(12, 16)), tri = (i: number) => d.getUint16(i, true) + d.getUint8(i + 2) * 65536 + 1;
      if (vrsta === "VP8X") return tri(24) * tri(27);
      if (vrsta === "VP8 ") return (d.getUint16(26, true) & 0x3fff) * (d.getUint16(28, true) & 0x3fff);
      if (vrsta === "VP8L") { const x = d.getUint32(21, true); return ((x & 0x3fff) + 1) * (((x >>> 14) & 0x3fff) + 1); }
      return null;
    }
    for (let i = 2; i < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = d.getUint8(i + 1);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return d.getUint16(i + 5) * d.getUint16(i + 7);
      i += m === 0xff ? 1 : m === 0 || m === 1 || (m >= 0xd0 && m <= 0xd9) ? 2 : 2 + d.getUint16(i + 2);
    }
  } catch { }
  return null;
}

async function smanji(sadrzaj: Uint8Array): Promise<Uint8Array> {
  const tocaka = brojTocaka(sadrzaj);
  if (tocaka === null) throw new Necitljivo("Slika se ne može pročitati. Spremite je kao JPG ili PNG");
  if (tocaka > NAJVISE_TOCAKA) throw new Necitljivo("Slika je prevelika. Smanjite je na najviše 100 megapiksela");
  const { loadImage, createCanvas } = await platno();
  const s = await loadImage(Buffer.from(sadrzaj)).catch((e) => { throw new Necitljivo("Slika se ne može pročitati. Spremite je kao JPG ili PNG", { cause: e }); });
  const m = Math.min(1, NAJVECA / Math.max(s.width, s.height)), c = createCanvas(Math.max(1, Math.round(s.width * m)), Math.max(1, Math.round(s.height * m))), x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(s, 0, 0, c.width, c.height);
  return c.encode("jpeg", 80);
}

async function izPdfa(sadrzaj: Uint8Array, broj: number): Promise<Stranica> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs"), mapa = dirname(fileURLToPath(import.meta.resolve("pdfjs-dist/package.json")));
  const otvori = () => pdfjs.getDocument({ data: new Uint8Array(sadrzaj), standardFontDataUrl: `${mapa}/standard_fonts/`, cMapUrl: `${mapa}/cmaps/`, wasmUrl: `${mapa}/wasm/`, verbosity: 0, maxImageSize: NAJVISE_TOCAKA }).promise
    .catch((e: Error) => { throw new Necitljivo(e.name === "PasswordException" ? "PDF je zaključan lozinkom" : "PDF je oštećen i ne može se pročitati", { cause: e }); });
  const d = await otvori();
  try {
    if (broj < 1 || broj > d.numPages) throw new Necitljivo("Dokument nema tu stranicu");
    const tekst = redci((await (await d.getPage(broj)).getTextContent()).items as Dio[]);
    return {
      brojStranica: d.numPages, tekst,
      slika: async () => {
        const e = await otvori();
        try {
          const p = await e.getPage(broj), v = p.getViewport({ scale: 1 }), m = Math.min(3, NAJVECA / Math.max(v.width, v.height)), { createCanvas } = await platno();
          const v2 = p.getViewport({ scale: m }), c = createCanvas(Math.ceil(v2.width), Math.ceil(v2.height));
          await p.render({ canvas: c as unknown as HTMLCanvasElement, viewport: v2 }).promise;
          return await c.encode("jpeg", 80);
        } finally {
          await e.loadingTask.destroy();
        }
      },
    };
  } finally {
    await d.loadingTask.destroy();
  }
}

type Dio = { str: string; transform: number[]; width: number; height: number };
function redci(dijelovi: Dio[]): string {
  const r: { y: number; d: Dio[] }[] = [];
  for (const d of dijelovi) {
    if (!d.str?.trim()) continue;
    const y = d.transform[5]!, isti = r.find((x) => Math.abs(x.y - y) < Math.max(2, d.height / 3));
    if (isti) isti.d.push(d);
    else r.push({ y, d: [d] });
  }
  return r.sort((a, b) => b.y - a.y).map(({ d }) => {
    let t = "", kraj = -Infinity;
    for (const x of d.sort((a, b) => a.transform[4]! - b.transform[4]!)) {
      const razmak = x.transform[4]! - kraj;
      t += (!t || razmak < 1 ? "" : razmak > 12 ? "  " : " ") + x.str;
      kraj = x.transform[4]! + x.width;
    }
    return t;
  }).join("\n");
}
