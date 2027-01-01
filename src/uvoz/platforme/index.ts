import type { Primitak } from "../../primici.ts";
import type { Ulaganje } from "../../ulaganja.ts";
import { type Celija, Necitljivo, procitajTablicu } from "../tablica.ts";
import { kraken } from "./kraken.ts";
import type { Platforma, PosaoIzvoda, PrimitakIzvoda, Procitano, Redak } from "./platforma.ts";
import { revolut } from "./revolut.ts";
import { traderepublic } from "./traderepublic.ts";
import { trading212 } from "./trading212.ts";

export const PLATFORME: Record<string, Platforma> = { trading212, traderepublic, revolut, kraken };

const celija = (c: Celija | undefined) => (c === null || c === undefined ? "" : typeof c === "number" ? (Number.isInteger(c) ? String(c) : c.toFixed(10)) : c.trim());

export async function procitajIzvodPlatforme(naziv: string, sadrzaj: Uint8Array): Promise<Procitano & { platforma: string }> {
  for (const list of await procitajTablicu(naziv, sadrzaj)) {
    for (let i = 0; i < Math.min(10, list.redovi.length); i++) {
      const stupci = list.redovi[i]!.map((c) => celija(c).toLowerCase().replace(/^\uFEFF/, "")), nadena = Object.entries(PLATFORME).find(([, p]) => p.prepoznaj(stupci));
      if (!nadena) continue;
      const mjesto = new Map(stupci.map((s, j) => [s, j]));
      const redci = list.redovi.slice(i + 1).map((r, j): Redak => ({ broj: i + j + 2, uzmi: (...s) => { for (const x of s) { const m = mjesto.get(x), v = m === undefined ? "" : celija(r[m]); if (v) return v; } return ""; } })).filter((_, j) => list.redovi[i + 1 + j]!.some((c) => celija(c)));
      return { platforma: nadena[0], ...nadena[1].procitaj(redci) };
    }
  }
  throw new Necitljivo(`Aldo ne prepoznaje ovaj izvod. Podržani su: ${Object.values(PLATFORME).map((p) => p.naziv).join(", ")}`);
}

export type StanjeRetka = "novo" | "upisano" | "mozda";

export function uskladiSaKnjigama(p: Procitano, ulaganja: Ulaganje[], primici: Primitak[]): { poslovi: (PosaoIzvoda & { stanje: StanjeRetka })[]; primici: (PrimitakIzvoda & { stanje: StanjeRetka })[] } {
  const oznake = new Set(ulaganja.filter((u) => !u.kripto).map((u) => u.oznaka)), poSimbolu = new Map(ulaganja.filter((u) => u.simbol && !u.kripto).map((u) => [u.simbol!, u.oznaka])), kripto = new Set(ulaganja.filter((u) => u.kripto).flatMap((u) => [u.oznaka, u.uOznaka]));
  const nadi = (oznaka: string, simbol?: string) => (oznake.has(oznaka) ? oznaka : simbol && oznake.has(simbol) ? simbol : poSimbolu.get(oznaka) ?? (kripto.has(oznaka) ? `${oznaka}.D` : oznaka));
  const reference = new Set([...ulaganja, ...primici].map((x) => x.referenca)), isto = (...x: unknown[]) => x.join("|");
  const imaPoslove = new Set(ulaganja.map((u) => isto(u.datum, u.vrsta, u.oznaka, u.komada))), imaPrimitke = new Set(primici.map((x) => isto(x.datum, x.vrsta, x.oznaka, x.primljeno)));
  const stanje = (referenca: string, slican: boolean): StanjeRetka => (reference.has(referenca) ? "upisano" : slican ? "mozda" : "novo");
  return {
    poslovi: p.poslovi.map((u) => { const oznaka = u.kripto ? u.oznaka : nadi(u.oznaka, u.simbol); return { ...u, oznaka, stanje: stanje(u.referenca, imaPoslove.has(isto(u.datum, u.vrsta, oznaka, u.komada))) }; }),
    primici: p.primici.map((x) => { const oznaka = x.oznaka && x.vrsta === "dividenda" ? nadi(x.oznaka) : x.oznaka; return { ...x, oznaka, stanje: stanje(x.referenca, imaPrimitke.has(isto(x.datum, x.vrsta, oznaka, x.primljeno))) }; }),
  };
}
