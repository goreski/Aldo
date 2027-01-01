export type Sklonjeno = Record<string, number>;
export interface Dogadaj { kljuc: string; koliko: number }

export function uskladi(s: Sklonjeno, sada: Dogadaj[]): Sklonjeno {
  return Object.fromEntries(Object.entries(s).flatMap(([k, n]) => { const d = sada.find((x) => x.kljuc === k); return d ? [[k, Math.min(n, d.koliko)]] : []; }));
}
export const vidljivi = <D extends Dogadaj>(s: Sklonjeno, sada: D[]): D[] => sada.filter((d) => d.koliko > (s[d.kljuc] ?? 0));
