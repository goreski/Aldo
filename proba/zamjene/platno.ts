import { zlibSync } from "fflate";

const PISMA = import.meta.glob(["../../node_modules/@fontsource/{tinos,arimo}/files/*-{latin,latin-ext}-{400,700}-normal.woff2", "../../node_modules/@fontsource-variable/geist/files/geist-{latin,latin-ext}-wght-normal.woff2"], { query: "?url", import: "default", eager: true }) as Record<string, string>;
const svaPisma = (self as unknown as { fonts: FontFaceSet }).fonts;
await Promise.all(Object.entries(PISMA).map(async ([put, url]) => {
  const [, pismo, skup, tezina] = /\/(tinos|arimo|geist)-(latin(?:-ext)?)-(400|700|wght)-/.exec(put)!;
  const f = tezina === "wght" ? new FontFace(`Aldo geist ${skup}`, `url(${url})`, { weight: "100 900" }) : new FontFace(`Aldo ${pismo} ${tezina} ${skup}`, `url(${url})`);
  svaPisma.add(f);
  await f.load();
}));
export const GlobalFonts = { register() {} };
const P = globalThis.Path2D;
export { P as Path2D };

export function createCanvas(sirina: number, visina: number) {
  const c = new OffscreenCanvas(sirina, visina);
  return Object.assign(c, { encode: async (vrsta: string, kvaliteta = 90) => Buffer.from(await (await c.convertToBlob({ type: `image/${vrsta}`, quality: kvaliteta / 100 })).arrayBuffer()) });
}
export const loadImage = (b: Uint8Array) => createImageBitmap(new Blob([new Uint8Array(b)]));

const GUSTOCA = 2.5;
export class PDFDocument {
  #c: OffscreenCanvas | null = null;
  #mjere = [0, 0];
  readonly #stranice: { w: number; h: number; sirina: number; visina: number; slika: Uint8Array }[] = [];

  beginPage(w: number, h: number) {
    this.#c = new OffscreenCanvas(Math.round(w * GUSTOCA), Math.round(h * GUSTOCA));
    this.#mjere = [w, h];
    const x = this.#c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, this.#c.width, this.#c.height);
    x.fillStyle = "#000";
    x.scale(GUSTOCA, GUSTOCA);
    return x;
  }
  endPage(): void {
    const { width: sirina, height: visina } = this.#c!, d = this.#c!.getContext("2d")!.getImageData(0, 0, sirina, visina).data, b = new Uint8Array(sirina * visina * 3);
    for (let i = 0, j = 0; i < d.length; i += 4) { b[j++] = d[i]!; b[j++] = d[i + 1]!; b[j++] = d[i + 2]!; }
    this.#stranice.push({ w: this.#mjere[0]!, h: this.#mjere[1]!, sirina, visina, slika: zlibSync(b) });
    this.#c = null;
  }
  close(): Buffer {
    const dijelovi: Uint8Array[] = [], mjesta: number[] = [];
    let n = 0;
    const pisi = (...d: (string | Uint8Array)[]) => { for (const x of d) { const b = typeof x === "string" ? Buffer.from(x, "latin1") : x; dijelovi.push(b); n += b.length; } };
    const objekt = (...d: (string | Uint8Array)[]) => { mjesta.push(n); pisi(`${mjesta.length} 0 obj\n`, ...d, "\nendobj\n"); };
    const tok = (opis: string, s: string | Uint8Array) => objekt(`<<${opis}/Length ${s.length}>>stream\n`, s, "\nendstream");
    pisi("%PDF-1.4\n");
    objekt("<</Type/Catalog/Pages 2 0 R>>");
    objekt(`<</Type/Pages/Count ${this.#stranice.length}/Kids[${this.#stranice.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`);
    for (const [i, s] of this.#stranice.entries()) {
      objekt(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${s.w} ${s.h}]/Resources<</XObject<</S ${4 + i * 3} 0 R>>>>/Contents ${5 + i * 3} 0 R>>`);
      tok(`/Type/XObject/Subtype/Image/Width ${s.sirina}/Height ${s.visina}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/FlateDecode`, s.slika);
      tok("", `q ${s.w} 0 0 ${s.h} 0 0 cm /S Do Q`);
    }
    const popis = n;
    pisi(`xref\n0 ${mjesta.length + 1}\n0000000000 65535 f \n`, ...mjesta.map((m) => `${String(m).padStart(10, "0")} 00000 n \n`), `trailer<</Size ${mjesta.length + 1}/Root 1 0 R>>\nstartxref\n${popis}\n%%EOF`);
    return Buffer.concat(dijelovi);
  }
}
