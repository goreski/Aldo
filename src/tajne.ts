import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Prekrsaj } from "./knjige.ts";

const OZNAKA = "aldo-s1:", KLJUC = "aldo-kljuc-1:";
export const KLJUC_KOPIJE = "kljuc-iz-kopije";
export const putKljuca = (podaci: string) => process.env.ALDO_KLJUC || `${resolve(podaci)}.kljuc`;

export const jeZakljucano = (t: string) => t.startsWith(OZNAKA);

export function procitajKljuc(put: string): Buffer | null {
  if (!existsSync(put)) return null;
  const t = readFileSync(put, "utf8").trim(), k = Buffer.from(t.slice(KLJUC.length), "base64");
  if (!t.startsWith(KLJUC) || k.length !== 32) throw new Prekrsaj("KN004", "Datoteka s ključem za šifriranje nije ispravna");
  return k;
}
export const zapisKljuca = (k: Buffer) => `${KLJUC}${k.toString("base64")}\n`;

export function zakljucaj(k: Buffer, tekst: string, mjesto: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", k, iv).setAAD(Buffer.from(mjesto));
  const tijelo = Buffer.concat([c.update(tekst, "utf8"), c.final()]);
  return OZNAKA + Buffer.concat([iv, c.getAuthTag(), tijelo]).toString("base64");
}

export function otkljucaj(k: Buffer, zakljucano: string, mjesto: string): string | null {
  const b = Buffer.from(zakljucano.slice(OZNAKA.length), "base64");
  if (b.length < 28) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", k, b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(mjesto)).setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch { return null; }
}

export class Kljuc {
  readonly put: string;
  #k: Buffer | null = null;

  constructor(podaci: string) { this.put = putKljuca(podaci); }

  postojeci(): Buffer | null {
    try { return (this.#k ??= procitajKljuc(this.put)); } catch { return null; }
  }

  zaPisanje(): Buffer {
    const k = (this.#k ??= procitajKljuc(this.put));
    if (k) return k;
    const novi = randomBytes(32);
    mkdirSync(dirname(this.put), { recursive: true });
    writeFileSync(this.put, zapisKljuca(novi), { flag: "wx", mode: 0o600, flush: true });
    return (this.#k = novi);
  }

  otkljucaj(zakljucano: string, mjesto: string): string {
    const k = this.postojeci(), t = k && otkljucaj(k, zakljucano, mjesto);
    if (t === null) throw new Prekrsaj("KN004", "Spremljeni ključ ili lozinka ne mogu se pročitati, jer nedostaje datoteka s ključem za šifriranje. Vratite tu datoteku ili podatke upišite ponovno");
    return t;
  }
}
