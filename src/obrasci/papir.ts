import { ispisiDatum } from "../datum.ts";
import { readFileSync } from "node:fs";
import type { PDFDocument, SKRSContext2D } from "@napi-rs/canvas";
import { ispisi } from "../iznos.ts";
import type { Centi } from "../knjige.ts";

export type Pismo = "Tinos" | "Arimo" | "Geist";
type Poravnanje = "l" | "c" | "d";
type Crtaj = (c: SKRSContext2D, stranica: number, ukupno: number) => void;

export interface Celija {
  t?: string;
  s?: number;
  r?: number;
  por?: Poravnanje;
  vel?: number;
  pod?: string;
  uvlaka?: number;
  kucice?: { n: number; c?: Centi };
  bez?: boolean;
}
export interface Red {
  c: Celija[];
  v?: number;
  uz?: boolean;
}
export interface Tablica {
  x: number;
  y: number;
  sirine: number[];
  redovi: Red[];
  zaglavlje?: Red[];
  vel?: number;
  rub?: number;
  okvir?: number;
}
type Novi = () => PDFDocument;
interface Rijec { t: string; b: boolean; w: number }

const DATOTEKE: [string, string][] = [
  ...(["tinos", "arimo"] as const).flatMap((p) => [400, 700].flatMap((w) => ["latin", "latin-ext"].map((s): [string, string] => [`@fontsource/${p}/files/${p}-${s}-${w}-normal.woff2`, `Aldo ${p} ${w} ${s}`]))),
  ...["latin", "latin-ext"].map((s): [string, string] => [`@fontsource-variable/geist/files/geist-${s}-wght-normal.woff2`, `Aldo geist ${s}`]),
];
let spremno = false;
async function platno() {
  const k = await import("@napi-rs/canvas");
  if (!spremno) for (const [put, ime] of DATOTEKE) k.GlobalFonts.register(readFileSync(new URL(import.meta.resolve(put))), ime);
  spremno = true;
  return k;
}
export const crtez = async () => (await platno()).Path2D;
export const slovo = (p: Pismo, vel: number, tezina: number) => {
  const ime = p === "Geist" ? "Aldo geist" : `Aldo ${p.toLowerCase()} ${tezina >= 600 ? 700 : 400}`;
  return `${p === "Geist" ? tezina : 400} ${vel}px "${ime} latin-ext", "${ime} latin", sans-serif`;
};

export const A4 = [595.32, 841.92] as const;

export async function noviPapir(o: { naslov: string; pismo: Pismo; dno?: number }): Promise<Papir> {
  const k = await platno();
  return new Papir(o, k.createCanvas(1, 1).getContext("2d"), () => new k.PDFDocument({ title: o.naslov, creator: "Aldo", producer: "Aldo" }));
}

export class Papir {
  readonly #o: { pismo: Pismo; dno?: number };
  readonly #mjera: SKRSContext2D;
  readonly #novi: Novi;
  readonly #stranice: { w: number; h: number; crtaj: Crtaj[] }[] = [];

  constructor(o: { pismo: Pismo; dno?: number }, mjera: SKRSContext2D, novi: Novi) { this.#o = o; this.#mjera = mjera; this.#novi = novi; }

  get visina(): number { return this.#stranice.at(-1)!.h; }
  nova(w: number = A4[0], h: number = A4[1]): this { this.#stranice.push({ w, h, crtaj: [] }); return this; }
  crtaj(f: Crtaj): this { this.#stranice.at(-1)!.crtaj.push(f); return this; }
  sirina(t: string, vel: number, tezina = 400): number { this.#mjera.font = slovo(this.#o.pismo, vel, tezina); return this.#mjera.measureText(t).width; }

  tekst(t: string | ((stranica: number, ukupno: number) => string), x: number, y: number, o: { vel?: number; b?: boolean; por?: Poravnanje; boja?: string } = {}): this {
    const vel = o.vel ?? 10;
    return this.crtaj((c, i, n) => {
      c.font = slovo(this.#o.pismo, vel, o.b ? 700 : 400);
      c.fillStyle = o.boja ?? "#000";
      c.textAlign = o.por === "c" ? "center" : o.por === "d" ? "right" : "left";
      c.fillText(typeof t === "string" ? t : t(i, n), x, y);
      c.textAlign = "left";
    });
  }
  odlomak(t: string, x: number, y: number, w: number, o: { vel?: number; por?: Poravnanje } = {}): number {
    const vel = o.vel ?? 10, redci = this.#prelomi(t, w, vel);
    this.crtaj((c) => this.#redci(c, redci, x, y, w, vel, o.por ?? "l"));
    return y + redci.length * vel * PRORED;
  }
  tok(t: string, x: number, y: number, w: number, o: { vel?: number; por?: Poravnanje; treba?: number } = {}): number {
    const vel = o.vel ?? 10, dno = this.visina - (this.#o.dno ?? 40), h = vel * PRORED;
    let redci = this.#prelomi(t, w, vel);
    const dalje = () => { const { w: sw, h: sh } = this.#stranice.at(-1)!; this.nova(sw, sh); y = VRH; };
    if (y + Math.max(o.treba ?? 0, h) > dno) dalje();
    for (;;) {
      const stane = Math.max(1, Math.floor((dno - y) / h)), dio = redci.slice(0, stane), gore = y;
      this.crtaj((c) => this.#redci(c, dio, x, gore, w, vel, o.por ?? "l"));
      y += dio.length * h; redci = redci.slice(stane);
      if (!redci.length) return y;
      dalje();
    }
  }
  crta(x1: number, y1: number, x2: number, y2: number, debljina = 0.5): this {
    return this.crtaj((c) => { c.strokeStyle = "#000"; c.lineWidth = debljina; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); });
  }
  okvir(x: number, y: number, w: number, h: number, debljina = 0.5, pod?: string): this {
    return this.crtaj((c) => {
      if (pod) { c.fillStyle = pod; c.fillRect(x, y, w, h); }
      if (debljina) { c.strokeStyle = "#000"; c.lineWidth = debljina; c.strokeRect(x, y, w, h); }
    });
  }
  kvadratic(x: number, y: number, a: number, odabran: boolean): this {
    this.okvir(x, y, a, a, 0.8);
    return odabran ? this.crta(x + 1.5, y + 1.5, x + a - 1.5, y + a - 1.5, 1.2).crta(x + a - 1.5, y + 1.5, x + 1.5, y + a - 1.5, 1.2) : this;
  }

  tablica(t: Tablica): number {
    const vel = t.vel ?? 9, rub = t.rub ?? 3, dno = this.visina - (this.#o.dno ?? 40), zaglavlje = t.zaglavlje ?? [], w = t.sirine.reduce((a, b) => a + b, 0);
    let y = t.y, pocetak = y;
    const zatvori = () => { if (t.okvir) this.okvir(t.x, pocetak, w, y - pocetak, t.okvir); };
    const redci = (r: Red[]) => { for (const s of this.#skupine(this.#slozi(r, t.sirine, vel, rub))) {
      const h = s.reduce((a, x) => a + x.v, 0);
      if (y + h > dno && y > pocetak && r !== zaglavlje) {
        zatvori();
        const { w: sw, h: sh } = this.#stranice.at(-1)!;
        this.nova(sw, sh);
        y = pocetak = VRH;
        redci(zaglavlje);
      }
      this.#nacrtaj(s, t.x, y, rub);
      y += h;
    } };
    redci(zaglavlje);
    redci(t.redovi);
    zatvori();
    return y;
  }

  #slozi(redovi: Red[], sirine: number[], vel: number, rub: number): Slozen[] {
    const zauzeto: number[] = sirine.map(() => 0), ishod: Slozen[] = [];
    for (const r of redovi) {
      const red: Slozen = { v: r.v ?? 0, c: [], veze: zauzeto.some((z) => z > 0) || !!redovi[ishod.length - 1]?.uz };
      let i = 0, x = 0;
      const preskoci = () => { while (zauzeto[i]! > 0) x += sirine[i++]!; };
      for (const c of r.c) {
        preskoci();
        const w = sirine.slice(i, i + (c.s ?? 1)).reduce((a, b) => a + b, 0), v = c.vel ?? vel, l = this.#prelomi(c.t ?? "", w - 2 * rub - (c.uvlaka ?? 0), v);
        const h = c.t ? l.length * v * PRORED + rub : 0;
        red.c.push({ c, x, w, l, vel: v, h });
        for (let j = 0; j < (c.s ?? 1); j++) zauzeto[i + j] = c.r ?? 1;
        i += c.s ?? 1; x += w;
        if ((c.r ?? 1) === 1) red.v = Math.max(red.v, h);
      }
      for (let j = 0; j < zauzeto.length; j++) zauzeto[j] = Math.max(0, zauzeto[j]! - 1);
      ishod.push(red);
    }
    ishod.forEach((r, i) => { for (const c of r.c) { const n = c.c.r ?? 1; if (n > 1) { const dio = ishod.slice(i, i + n), ima = dio.reduce((a, x) => a + x.v, 0); if (c.h > ima) dio.at(-1)!.v += c.h - ima; } } });
    return ishod;
  }
  #skupine(r: Slozen[]): Slozen[][] {
    const s: Slozen[][] = [];
    for (const x of r) if (x.veze && s.length) s.at(-1)!.push(x); else s.push([x]);
    return s;
  }
  #nacrtaj(s: Slozen[], x0: number, y0: number, rub: number) {
    this.crtaj((k) => {
      let y = y0;
      s.forEach((r, i) => {
        for (const { c, x, w, l, vel, h: hh } of r.c) {
          const h = s.slice(i, i + (c.r ?? 1)).reduce((a, z) => a + z.v, 0), lx = x0 + x;
          if (c.pod) { k.fillStyle = c.pod; k.fillRect(lx, y, w, h); }
          if (c.kucice) this.#kucice(k, c.kucice, lx, y, w, h, vel);
          if (!c.bez) { k.strokeStyle = "#000"; k.lineWidth = 0.5; k.strokeRect(lx, y, w, h); }
          if (c.t) this.#redci(k, l, lx + rub + (c.uvlaka ?? 0), y + (h - hh + rub) / 2, w - 2 * rub - (c.uvlaka ?? 0), vel, c.por ?? "l");
        }
        y += r.v;
      });
    });
  }
  #kucice(k: SKRSContext2D, { n, c }: NonNullable<Celija["kucice"]>, x: number, y: number, w: number, h: number, vel: number) {
    const a = w / n, z = c === undefined ? "" : (c < 0 ? "-" : "") + String(Math.abs(c)).padStart(3, "0");
    k.strokeStyle = "#000"; k.lineWidth = 0.4;
    for (let i = 1; i < n; i++) { k.beginPath(); k.moveTo(x + i * a, y); k.lineTo(x + i * a, y + h); k.stroke(); }
    k.font = slovo(this.#o.pismo, vel, 400); k.fillStyle = "#000";
    if (z.length > n) { k.textAlign = "right"; k.fillText(ispisi(c!), x + w - 2, y + h / 2 + vel * 0.35); }
    else { k.textAlign = "center"; [...z].forEach((d, i) => k.fillText(d, x + (n - z.length + i + 0.5) * a, y + h / 2 + vel * 0.35)); }
    k.textAlign = "left";
  }
  #prelomi(t: string, w: number, vel: number): Rijec[][] {
    const redci: Rijec[][] = [[]];
    let b = false, x = 0;
    for (const dio of t.split(/(\*\*|\n)/)) {
      if (dio === "**") { b = !b; continue; }
      if (dio === "\n") { redci.push([]); x = 0; continue; }
      for (const rijec of dio.split(/(\s+)/)) {
        if (!rijec) continue;
        let s = this.sirina(rijec, vel, b ? 700 : 400), ostatak = rijec;
        if (x && x + s > w && rijec.trim()) { redci.push([]); x = 0; }
        while (s > w && ostatak.length > 1) {
          let n = ostatak.length - 1;
          while (n > 1 && this.sirina(ostatak.slice(0, n), vel, b ? 700 : 400) > w) n--;
          redci.at(-1)!.push({ t: ostatak.slice(0, n), b, w: this.sirina(ostatak.slice(0, n), vel, b ? 700 : 400) });
          redci.push([]);
          ostatak = ostatak.slice(n); s = this.sirina(ostatak, vel, b ? 700 : 400); x = 0;
        }
        if (!x && !ostatak.trim()) continue;
        redci.at(-1)!.push({ t: ostatak, b, w: s });
        x += s;
      }
    }
    for (const r of redci) while (r.length && !r.at(-1)!.t.trim()) r.pop();
    return redci;
  }
  #redci(k: SKRSContext2D, redci: Rijec[][], x: number, y: number, w: number, vel: number, por: Poravnanje) {
    k.fillStyle = "#000";
    redci.forEach((r, i) => {
      const s = r.reduce((a, z) => a + z.w, 0);
      let px = por === "c" ? x + (w - s) / 2 : por === "d" ? x + w - s : x;
      for (let j = 0; j < r.length;) {
        let t = "", sirina = 0; const b = r[j]!.b;
        for (; j < r.length && r[j]!.b === b; j++) { t += r[j]!.t; sirina += r[j]!.w; }
        k.font = slovo(this.#o.pismo, vel, b ? 700 : 400);
        k.fillText(t, px, y + i * vel * PRORED + vel * 0.92);
        px += sirina;
      }
    });
  }

  stranice(naslov: string): this {
    this.#stranice.forEach((s) => s.crtaj.push((c, i, n) => {
      c.font = slovo(this.#o.pismo, 8, 400); c.fillStyle = "#444"; c.fillText(naslov, 40, s.h - 28);
      c.textAlign = "right"; c.fillText(`${i} / ${n}`, s.w - 40, s.h - 28); c.textAlign = "left";
    }));
    return this;
  }
  pdf(): Uint8Array {
    const d = this.#novi();
    this.#stranice.forEach((s, i) => {
      const c = d.beginPage(s.w, s.h) as SKRSContext2D;
      for (const f of s.crtaj) f(c, i + 1, this.#stranice.length);
      d.endPage();
    });
    return new Uint8Array(d.close());
  }
}
interface Slozen { v: number; veze: boolean; c: { c: Celija; x: number; w: number; l: Rijec[][]; vel: number; h: number }[] }
const PRORED = 1.16, VRH = 48;

export const iznos = (c: Centi | undefined, nula = false): string => (c || (nula && c === 0) ? ispisi(c) : "");
export const dan = ispisiDatum;
export const znamenke = (t: string, n = t.length): string => `|${[...t.padEnd(n, "_")].map((z) => (z === "_" ? "__" : ` ${z} `)).join("|")}|`;
