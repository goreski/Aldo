import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const KORAK = 30_000, SLOVA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function uBase32(b: Uint8Array): string {
  let bitovi = "";
  for (const x of b) bitovi += x.toString(2).padStart(8, "0");
  return (bitovi.match(/.{1,5}/g) ?? []).map((p) => SLOVA[parseInt(p.padEnd(5, "0"), 2)]).join("");
}
function izBase32(t: string): Buffer {
  const bitovi = [...t].map((z) => SLOVA.indexOf(z).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bitovi.match(/.{8}/g) ?? []).map((p) => parseInt(p, 2)));
}

export const novaTajna = () => uBase32(randomBytes(20));
export const vremenskiKorak = (sada: number) => Math.floor(sada / KORAK);

export function kodZa(tajna: string, korak: number): string {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(korak));
  const h = createHmac("sha1", izBase32(tajna)).update(b).digest(), i = h.at(-1)! & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, "0");
}

export function korakKoda(tajna: string, kod: string, sada = Date.now()): number | null {
  const upisan = kod.replace(/\s/g, ""), k = vremenskiKorak(sada);
  if (!/^\d{6}$/.test(upisan)) return null;
  return [k, k - 1, k + 1].find((x) => timingSafeEqual(Buffer.from(kodZa(tajna, x)), Buffer.from(upisan))) ?? null;
}

export const zaAplikaciju = (tajna: string, korisnickoIme: string) => `otpauth://totp/Aldo:${encodeURIComponent(korisnickoIme)}?secret=${tajna}&issuer=Aldo`;

const ZNAKOVI = "abcdefghjkmnpqrstuvwxyz23456789";
export const rezervniKodovi = () => Array.from({ length: 10 }, () => Array.from({ length: 10 }, (_, i) => (i === 5 ? "-" : "") + ZNAKOVI[randomInt(ZNAKOVI.length)]).join(""));
export const cistRezervni = (kod: string) => kod.toLowerCase().replace(/[\s-]/g, "");
