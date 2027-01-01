import { readFileSync } from "node:fs";
import { basename } from "node:path";

const RAZMACI: [od: number, razmak: number][] = [
  [138, 144], [150, 152], [157, 160], [167, 168], [171, 176], [178, 184], [189, 192], [195, 200], [206, 208],
  [212, 212], [214, 224], [226, 232], [235, 236], [238, 240], [244, 248], [256, 256], [271, 288], [294, 304],
  [306, 312], [320, 320], [338, 352], [370, 384], [405, 448], [463, 480], [487, 496], [498, 504], [585, 640],
  [683, 768], [796, 800], [861, 896], [1016, 1024], [1103, 1280], [1987, 2016], [2684, 3072],
];

export type Vrijednost = string | number | boolean | null;
export type Zapis = Record<string, Vrijednost>;

interface Polje {
  naziv: string;
  tip: string;
  duljina: number;
  pomak: number;
  bajtova: number;
}

export class Nx1Greska extends Error {}

const cp1250 = new TextDecoder("windows-1250");

export function procitajTablicu(putanja: string): Zapis[] {
  if (/^([$_]|korisnici)/i.test(basename(putanja))) throw new Nx1Greska("Ova se tablica namjerno ne čita");
  try {
    return zapisi(readFileSync(putanja));
  } catch (e) {
    if (e instanceof Nx1Greska || e instanceof RangeError)
      throw new Nx1Greska(`${basename(putanja)}: ${e instanceof RangeError ? "datoteka je oštećena" : e.message}`, { cause: e });
    throw e;
  }
}

function zapisi(d: Buffer): Zapis[] {
  if (d.toString("latin1", 0, 4) !== "NX!2") throw new Nx1Greska("nije NexusDB tablica");
  const blok = d.readUInt32LE(0x14) + 4;
  const polja = citajPolja(rjecnik(d, blok));
  const zadnje = polja.at(-1);
  if (!zadnje) throw new Nx1Greska("rječnik nema polja");

  const stranice: { pocetak: number; zauzeto: number }[] = [];
  for (let i = 0; i + blok <= d.length; i += blok)
    if (d.toString("latin1", i, i + 4) === "NXDH" && d.readUInt16LE(i + 30)) stranice.push({ pocetak: i, zauzeto: d.readUInt16LE(i + 30) });
  if (!stranice.length) return [];

  const kraj = zadnje.pomak + zadnje.bajtova;
  const prazna = na4(kraj);
  const velicina = prazna + Math.ceil(polja.length / 8);
  const poznat = razmak(blok, velicina);
  const moguci: Zapis[][] = [];
  for (let korak = poznat ?? na4(velicina); korak <= (poznat ?? velicina * 1.25 + 48); korak += 4) {
    const r = pokusaj(d, blok, polja, stranice, korak, prazna);
    if (r) moguci.push(r);
  }
  if (moguci.length !== 1) throw new Nx1Greska(moguci.length ? "raspored zapisa nije jednoznačan" : "raspored zapisa nije prepoznat");
  return moguci[0]!;
}

function razmak(blok: number, velicina: number): number | undefined {
  if (blok !== 4096) return undefined;
  return velicina <= 132 ? na4(velicina) : RAZMACI.find(([od, r]) => od <= velicina && velicina <= r)?.[1];
}

const na4 = (n: number) => Math.ceil(n / 4) * 4;

function rjecnik(d: Buffer, blok: number): Buffer {
  let i = 0;
  while (i < d.length && !(d.toString("latin1", i, i + 4) === "NXSH" && d.toString("latin1", i + 20, i + 24) === "DICT")) i += blok;
  if (i >= d.length) throw new Nx1Greska("nema rječnika");
  const duljina = d.readUInt32LE(i + 24);
  const dijelovi: Buffer[] = [];
  for (let n = 0; n < duljina;) {
    const dio = d.subarray(i + 32, i + blok - 4);
    if (!dio.length) throw new Nx1Greska("rječnik je prekinut");
    dijelovi.push(dio);
    n += dio.length;
    const dalje = d.readUInt32LE(i + 16);
    if (dalje === 0xffffffff) break;
    i = dalje * blok;
  }
  return Buffer.concat(dijelovi).subarray(0, duljina);
}

function citajPolja(b: Buffer): Polje[] {
  const t = b.toString("latin1");
  const kraj = t.indexOf("\x11IndicesDescriptor");
  const s = t.slice(Math.max(0, t.indexOf("FieldsDescriptor")), kraj < 0 ? undefined : kraj);
  const broj = (i: number): [number, number] => {
    if (s.charCodeAt(i) === 2) return [s.charCodeAt(i + 1), i + 2];
    if (s.charCodeAt(i) === 3) return [s.charCodeAt(i + 1) | (s.charCodeAt(i + 2) << 8), i + 3];
    throw new Nx1Greska("neočekivan broj u rječniku");
  };
  const polja: Polje[] = [];
  let ocekivano = 0;
  for (const m of s.matchAll(/\x06([^])([^\x00-\x1f]{1,60})(?:\x12\0{4}|\x06[^][^\x00-\x1f]{1,255})\x06([^])nxt/g)) {
    if (m[1]!.charCodeAt(0) !== m[2]!.length) continue;
    const naziv = cp1250.decode(Buffer.from(m[2]!, "latin1"));
    const tip = m.index + m[0].length;
    const iza = tip - 3 + m[3]!.charCodeAt(0);
    const [duljina, a] = broj(iza);
    const k = s.indexOf("\x12\0\0\0\0\x02\x03", a);
    if (k < 0) throw new Nx1Greska(`nema opisa polja ${naziv}`);
    const [pomak, c] = broj(k + 7);
    const [bajtova] = broj(c);
    if (pomak !== ocekivano) throw new Nx1Greska(`nedostaje polje prije ${naziv}`);
    ocekivano += bajtova;
    polja.push({ naziv, tip: s.slice(tip, iza), duljina, pomak, bajtova });
  }
  return polja;
}

function pokusaj(d: Buffer, blok: number, polja: Polje[], stranice: { pocetak: number; zauzeto: number }[], korak: number, prazna: number): Zapis[] | null {
  let mjesta = Math.floor((blok - 36) / korak);
  while (mjesta > 0 && 32 + Math.ceil(mjesta / 8) + mjesta * korak > blok - 4) mjesta--;
  if (!mjesta) return null;
  const prvi = blok - 4 - mjesta * korak;
  const rezultat: Zapis[] = [];
  for (const { pocetak, zauzeto } of stranice) {
    const bit = (k: number) => (d[pocetak + 32 + (k >> 3)]! >> (k & 7)) & 1;
    let n = 0;
    for (let k = 0; k < mjesta; k++) n += bit(k);
    if (n !== zauzeto) return null;
    for (let k = 0; k < mjesta; k++) {
      if (!bit(k)) continue;
      const od = pocetak + prvi + k * korak;
      const z: Zapis = {};
      for (const [j, p] of polja.entries()) {
        const jePrazno = (d[od + prazna + (j >> 3)]! >> (j & 7)) & 1;
        const v = jePrazno ? null : vrijednost(p, d.subarray(od + p.pomak, od + p.pomak + p.bajtova));
        if (v === undefined) return null;
        z[p.naziv] = v;
      }
      rezultat.push(z);
    }
  }
  return rezultat;
}

function vrijednost(p: Polje, v: Buffer): Vrijednost | undefined {
  switch (p.tip) {
    case "Int8": return v.readInt8();
    case "Byte": return v.readUInt8();
    case "Int16": return v.readInt16LE();
    case "Int32": return v.readInt32LE();
    case "AutoInc": return v.readUInt32LE();
    case "Boolean": return v[0] !== 0;
    case "Double": {
      const x = v.readDoubleLE();
      return Math.abs(x) < 1e13 ? x : undefined;
    }
    case "Date": {
      const x = v.readInt32LE();
      if (x === 0) return null;
      return x > 0 && x < 1_000_000 ? new Date((x - 719_163) * 86_400_000).toISOString().slice(0, 10) : undefined;
    }
    case "ShortString": {
      const n = v[0]!;
      const t = v.subarray(1, 1 + n);
      return n > p.duljina || t.some((c) => c < 32 && c !== 9 && c !== 10 && c !== 13) ? undefined : cp1250.decode(t);
    }
    default: return null;
  }
}
