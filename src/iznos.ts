import type { Centi } from "./knjige.ts";

const oblici = new Map<number, Intl.NumberFormat>();

export function ispisi(c: Centi, decimala = 2, najmanje = Math.min(2, decimala)): string {
  const kljuc = decimala * 10 + najmanje;
  let o = oblici.get(kljuc);
  if (!o) oblici.set(kljuc, (o = new Intl.NumberFormat("hr-HR", { minimumFractionDigits: najmanje, maximumFractionDigits: decimala })));
  return o.format(c / 10 ** decimala);
}

export function procitaj(t: string, decimala = 2, minus = false): number | null {
  t = t.trim().replace(/^[−–]/, "-");
  if (!t) return 0;
  const m = /^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?$/.exec(t);
  if (!m || (m[1] && !minus) || (m[3] ?? "").length > decimala) return null;
  const c = Number(m[2]!.replaceAll(".", "") + (m[3] ?? "").padEnd(decimala, "0"));
  return Number.isSafeInteger(c) ? (m[1] && c ? -c : c) : null;
}

export function omjer(a: number, b: number, c: number): number {
  const n = BigInt(a) * BigInt(b), d = BigInt(c), p = n < 0n ? -n : n;
  const r = Number((2n * p + d) / (2n * d));
  return n < 0n && r ? -r : r;
}

export function procitajEur(t: string): number | null {
  const m = /^(\d{1,13})(?:\.(\d{1,2})0*)?$/.exec(t.trim());
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
