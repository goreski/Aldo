import type { Jezik } from "../../src/ured.ts";

type Rjecnik = Record<string, string>;
let rjecnik: Rjecnik | null = null, uzorci: [RegExp, string][] = [];
export let kalendar = "hr-HR";

export async function ucitajJezik(j: Jezik): Promise<void> {
  document.documentElement.lang = j;
  if (j === "hr") return;
  postaviRjecnik((await import("./en.ts")).en);
  kalendar = "en-GB";
}
export function postaviRjecnik(r: Rjecnik): void {
  rjecnik = r;
  uzorci = Object.keys(r).filter((k) => /\{0\}/.test(k) && /\p{L}{3}/u.test(k)).sort((a, b) => b.length - a.length)
    .map((k) => [new RegExp(`^${k.split(/\{\d+\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`, "su"), r[k]!]);
}

const umetni = (t: string, v: readonly unknown[]) => t.replace(/\{(\d+)\}/g, (_, i) => String(v[Number(i)] ?? ""));

export function tr(k: string | TemplateStringsArray, ...v: (string | number | null | undefined | false)[]): string {
  if (typeof k !== "string") {
    const kljuc = k.reduce((a, x, i) => `${a}{${i - 1}}${x}`);
    return umetni(rjecnik?.[kljuc] ?? kljuc, v.map((x) => (x === false ? "" : x)));
  }
  if (!rjecnik || !k) return k;
  const gotov = rjecnik[k];
  if (gotov !== undefined) return gotov;
  for (const [u, p] of uzorci) {
    const m = u.exec(k);
    if (m) return umetni(p, m.slice(1).map((x) => rjecnik![x] ?? x));
  }
  return k;
}
export const izvorno: typeof tr = (k, ...v) => (typeof k === "string" ? k : umetni(k.reduce((a, x, i) => `${a}{${i - 1}}${x}`), v));

export function trPoruka(p: string): string {
  const cijela = tr(p);
  if (!rjecnik || cijela !== p) return cijela;
  return p.split(". ").map((x) => {
    const m = /^([\w.]+: )(.+)$/s.exec(x);
    return m ? m[1] + tr(m[2]!) : tr(x);
  }).join(". ");
}

export function mnozina(n: number, jedna: string, dvije: string, pet: string): string {
  const par = rjecnik?.[`${jedna}|${dvije}|${pet}`]?.split("|");
  if (par) return `${n} ${n === 1 ? par[0] : par[1]}`;
  return `${n} ${n % 10 === 1 && n % 100 !== 11 ? jedna : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? dvije : pet}`;
}
