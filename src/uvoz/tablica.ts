import { Unzip, UnzipInflate } from "fflate";
import readXlsxFile from "read-excel-file/node";
import { CP852 } from "./cp852.ts";

export type Celija = string | number | null;

export interface List {
  naziv: string;
  redovi: Celija[][];
}

export const KODIRANJA = ["utf-8", "windows-1250", "cp852"] as const;
export type Kodiranje = (typeof KODIRANJA)[number];

export interface Citanje {
  kodiranje?: Kodiranje;
  razdjelnik?: string;
}

export class Necitljivo extends Error {}

export async function procitajTablicu(naziv: string, sadrzaj: Uint8Array, c: Citanje = {}): Promise<List[]> {
  const nastavak = naziv.toLowerCase().split(".").at(-1);
  if (sadrzaj[0] === 0x50 && sadrzaj[1] === 0x4b) return izExcela(sadrzaj);
  if (sadrzaj[0] === 0xd0 && sadrzaj[1] === 0xcf) throw new Necitljivo("Stari Excel (.xls) prvo spremite kao .xlsx ili .csv");
  if (sadrzaj[0] === 0x25 && sadrzaj[1] === 0x50) throw new Necitljivo("PDF nije tablica. Priložite ga u razgovor s Claudeom, pa neka stavke upiše u paket");
  if (nastavak === "dbf") return [{ naziv, redovi: izDbf(sadrzaj, c.kodiranje ?? "cp852") }];
  const tekst = dekodiraj(sadrzaj, c.kodiranje);
  if (tekst.includes("\0")) throw new Necitljivo("Ova vrsta datoteke nije podržana. Izvezite podatke u .xlsx, .csv ili .dbf");
  if (nastavak === "xml" || nastavak === "json") return [{ naziv, redovi: tekst.split(/\r?\n/).map((r) => [r]) }];
  return [{ naziv, redovi: izCsv(tekst, c.razdjelnik ?? pogodiRazdjelnik(tekst)) }];
}

function dekodiraj(b: Uint8Array, k?: Kodiranje): string {
  if (k === "cp852") return Array.from(b, (x) => (x < 128 ? String.fromCharCode(x) : CP852[x - 128])).join("");
  if (k) return new TextDecoder(k).decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1250").decode(b);
  }
}

const OSTECEN = "Excel datoteka se ne može pročitati";
const NAJVISE_RASPAKIRANO = 100_000_000, DIO = 1 << 16;
function provjeriVelicinu(b: Uint8Array): void {
  let ukupno = 0, najavljeno = 0;
  const z = new Unzip((f) => { najavljeno += f.originalSize ?? 0; f.ondata = (_, d) => { ukupno += d?.length ?? 0; }; f.start(); });
  z.register(UnzipInflate);
  for (let i = 0; i < b.length; i += DIO) {
    try { z.push(b.subarray(i, i + DIO), i + DIO >= b.length); } catch (e) { throw new Necitljivo(OSTECEN, { cause: e }); }
    if (Math.max(ukupno, najavljeno) > NAJVISE_RASPAKIRANO) throw new Necitljivo("Excel datoteka je prevelika. Podijelite je na manje ili je izvezite kao .csv");
  }
}

async function izExcela(b: Uint8Array): Promise<List[]> {
  provjeriVelicinu(b);
  const listovi = await readXlsxFile(Buffer.from(b)).catch((e) => {
    throw new Necitljivo(OSTECEN, { cause: e });
  });
  return listovi.map((l) => ({
    naziv: l.sheet,
    redovi: l.data.map((r) => r.map((x): Celija => (x instanceof Date ? x.toISOString().slice(0, 10) : typeof x === "boolean" ? (x ? "da" : "ne") : (x ?? null)))),
  }));
}

function pogodiRazdjelnik(t: string): string {
  const prvi = t.split(/\r?\n/, 20).filter(Boolean);
  const ocjena = (z: string) => prvi.map((r) => r.split(z).length).sort((x, y) => x - y)[prvi.length >> 1] ?? 0;
  return [";", "\t", "|", ","].reduce((a, b) => (ocjena(b) > ocjena(a) ? b : a));
}

function izCsv(t: string, z: string): Celija[][] {
  const redovi: Celija[][] = [];
  let red: Celija[] = [], polje = "", navodnici = false, bilo = false;
  const kraj = () => {
    red.push(polje.trim() === "" ? null : bilo ? polje : polje.trim());
    polje = "";
    bilo = false;
  };
  for (let i = 0; i < t.length; i++) {
    const x = t[i]!;
    if (navodnici) {
      if (x !== '"') polje += x;
      else if (t[i + 1] === '"') polje += t[++i];
      else navodnici = false;
    } else if (x === '"' && !polje.trim()) {
      navodnici = bilo = true;
      polje = "";
    } else if (t.startsWith(z, i)) {
      kraj();
      i += z.length - 1;
    } else if (x === "\n") {
      kraj();
      redovi.push(red);
      red = [];
    } else if (x !== "\r") polje += x;
  }
  if (polje || red.length) {
    kraj();
    redovi.push(red);
  }
  return redovi;
}

function izDbf(b: Uint8Array, k: Kodiranje): Celija[][] {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 33) throw new Necitljivo("DBF datoteka je oštećena");
  const zapisa = d.getUint32(4, true), pocetak = d.getUint16(8, true), duljina = d.getUint16(10, true);
  const polja: { naziv: string; vrsta: string; od: number; n: number }[] = [];
  for (let p = 32, od = 1; p + 32 <= pocetak && b[p] !== 0x0d; p += 32) {
    const naziv = String.fromCharCode(...b.subarray(p, p + 11)).split("\0")[0]!, n = b[p + 16]!;
    polja.push({ naziv, vrsta: String.fromCharCode(b[p + 11]!), od, n });
    od += n;
  }
  if (!polja.length || !duljina || polja.at(-1)!.od + polja.at(-1)!.n > duljina) throw new Necitljivo("DBF datoteka je oštećena");
  const redovi: Celija[][] = [polja.map((p) => p.naziv)];
  for (let i = 0; i < zapisa; i++) {
    const o = pocetak + i * duljina;
    if (o + duljina > b.length) throw new Necitljivo("DBF datoteka nije cijela");
    if (b[o] === 0x2a) continue;
    redovi.push(polja.map((p): Celija => {
      const t = dekodiraj(b.subarray(o + p.od, o + p.od + p.n), k).trim();
      if (!t || p.vrsta === "M") return null;
      if (p.vrsta === "N" || p.vrsta === "F") return Number.isFinite(Number(t)) ? Number(t) : null;
      if (p.vrsta === "D") return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
      return t;
    }));
  }
  return redovi;
}
