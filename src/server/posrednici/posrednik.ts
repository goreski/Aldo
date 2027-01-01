import type { Okolina } from "../../fiskal.ts";

export interface Posrednik {
  naziv: string;
  polja: PoljePristupa[];
  adrese: Record<Okolina, string>;

  provjeri(v: Veza): Promise<void>;
  posalji(v: Veza, xml: string, r: NasRacun): Promise<string>;
  nadji(v: Veza, r: NasRacun): Promise<string | null>;
  stanje(v: Veza, id: string): Promise<StanjeERacuna>;
  primljeni(v: Veza, od: string): Promise<{ id: string; oznaka: string }[]>;
  preuzmi(v: Veza, id: string): Promise<string>;
  prijaviNaplatu(v: Veza, id: string, n: { datum: string; iznos: number; nacin: "T" | "O" | "Z" }, r: NasRacun): Promise<void>;
  odbij(v: Veza, id: string, o: { datum: string; vrsta: VrstaOdbijanja; razlog: string }): Promise<void>;
}

export interface PoljePristupa {
  ime: string;
  naziv: string;
  tajno?: boolean;
  neobvezno?: boolean;
}

export interface NasRacun {
  oznaka: string;
  datum: string;
  kupac: string;
}

export type VrstaOdbijanja = "N" | "U" | "O";

export interface Veza {
  okolina: Okolina;
  oib: string;
  pristup: Record<string, string>;
}

export interface StanjeERacuna {
  stanje: "poslan" | "preuzet" | "prihvacen" | "odbijen" | "neuspjelo";
  opis?: string;
}

export class OdbioPosrednik extends Error {}

export const mreza = { dohvati: (url: string, o: RequestInit): Promise<Response> => fetch(url, o) };

export async function zahtjev(url: string, o: { metoda?: "GET" | "POST"; zaglavlja?: Record<string, string>; tijelo?: unknown } = {}): Promise<string> {
  const r = await mreza.dohvati(url, {
    method: o.metoda ?? "POST", redirect: "error", signal: AbortSignal.timeout(30_000),
    headers: { accept: "application/json, application/xml", ...(o.tijelo === undefined ? {} : { "content-type": "application/json" }), ...o.zaglavlja },
    body: o.tijelo === undefined ? undefined : JSON.stringify(o.tijelo),
  });
  const t = await r.text();
  if (r.ok) return t;
  const poruka = `${r.status} ${porukaIz(t)}`.trim();
  throw r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429 ? new OdbioPosrednik(poruka) : new Error(poruka);
}

export function porukaIz(t: string): string {
  const poruke: string[] = [];
  const trazi = (x: unknown, uPoruci: boolean): void => {
    if (typeof x === "string") { if (uPoruci) poruke.push(x); }
    else if (Array.isArray(x)) x.forEach((y) => trazi(y, uPoruci));
    else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) trazi(v, uPoruci || /^(messages?|errors?|title|details?|description|errorMessage|poruka)$/i.test(k));
  };
  try { trazi(JSON.parse(t), false); } catch { if (!/^\s*</.test(t)) poruke.push(t); }
  return [...new Set(poruke)].join("; ").slice(0, 900);
}
