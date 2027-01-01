import { useCallback, useEffect, useState } from "react";
import { trPoruka } from "./jezik.ts";

export class Greska extends Error {
  readonly status: number;
  constructor(poruka: string, status: number) {
    super(trPoruka(poruka));
    this.status = status;
  }
}

let odjavljen = () => {};
export const naOdjavu = (f: () => void) => { odjavljen = f; };

async function zovi<T>(put: string, o: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/v1${put}`, o);
  } catch (e) {
    if (o.signal?.aborted) throw e;
    throw new Greska("Server se ne javlja. Provjerite radi li Aldo.", 0);
  }
  const t = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && put !== "/prijava") odjavljen();
    throw new Greska(t?.poruka ?? "Server je vratio grešku", r.status);
  }
  return t;
}

export const dohvati = <T>(put: string, signal?: AbortSignal) => zovi<T>(put, { signal });
const slusaci = new Set<() => void>();
export const naSlanje = (f: () => void) => { slusaci.add(f); return () => void slusaci.delete(f); };
export const posalji = async <T = null>(put: string, tijelo: object = {}) => {
  const o = await zovi<T>(put, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(tijelo) });
  if (put.startsWith("/tvrtke/")) for (const f of slusaci) f();
  return o;
};
export async function tok<T>(put: string, tijelo: object, signal: AbortSignal, primi: (x: T) => void): Promise<void> {
  const r = await fetch(`/api/v1${put}`, { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify(tijelo) }).catch((e) => { throw signal.aborted ? e : new Greska("Server se ne javlja. Provjerite radi li Aldo.", 0); });
  if (!r.ok) {
    if (r.status === 401) odjavljen();
    throw new Greska((await r.json().catch(() => null))?.poruka ?? "Server je vratio grešku", r.status);
  }
  const citac = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  for (let ostatak = ""; ;) {
    const { done, value } = await citac.read();
    if (done) return;
    const redovi = (ostatak + value).split("\n");
    ostatak = redovi.pop()!;
    for (const red of redovi) if (red) primi(JSON.parse(red));
  }
}
export const posaljiDatoteku = <T>(put: string, d: File) =>
  zovi<T>(`${put}?naziv=${encodeURIComponent(d.name)}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: d });
export const posaljiDio = (put: string, d: File) => zovi<null>(put, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: d });
export const vratiKopiju = (kod: string, d: File, lozinka: string) =>
  zovi<{ neispravni: string[] }>("/postavljanje/kopija", { method: "POST", headers: { "content-type": "application/octet-stream", "x-aldo-kod": encodeURIComponent(kod), "x-aldo-lozinka": encodeURIComponent(lozinka) }, body: d });
export const uBase64 = (b: Uint8Array) => { let t = ""; for (let i = 0; i < b.length; i += 32_768) t += String.fromCharCode(...b.subarray(i, i + 32_768)); return btoa(t); };
export async function preuzmi(put: string): Promise<void> {
  const d = await dohvati<{ naziv: string; sadrzaj: string }>(put);
  spremi(d.naziv, d.sadrzaj, `${d.naziv.endsWith(".xml") ? "application/xml" : "text/plain"};charset=utf-8`);
}
export function spremi(naziv: string, sadrzaj: string | Uint8Array<ArrayBuffer>, type: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([sadrzaj], { type }));
  a.download = naziv;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export const upit = (x: Record<string, string | number>) => `?${new URLSearchParams(Object.entries(x).map(([k, v]) => [k, String(v)]))}`;

export interface Podaci<T> {
  podaci: T | undefined;
  greska: string | undefined;
  osvjezi: () => void;
}

export function usePodaci<T>(put: string | null, stvar = ""): Podaci<T> {
  const [s, postavi] = useState<{ stvar: string; podaci?: T; greska?: string }>({ stvar });
  const [n, jos] = useState(0);
  useEffect(() => {
    if (!put) return;
    const a = new AbortController();
    dohvati<T>(put, a.signal).then(
      (podaci) => postavi({ stvar, podaci }),
      (e) => { if (!a.signal.aborted) postavi({ stvar, greska: (e as Error).message }); });
    return () => a.abort();
  }, [put, stvar, n]);
  const isto = put !== null && s.stvar === stvar;
  return { podaci: isto ? s.podaci : undefined, greska: isto ? s.greska : undefined, osvjezi: useCallback(() => jos((x) => x + 1), []) };
}

export function useSlanje() {
  const [stanje, postavi] = useState<{ zauzet: boolean; greska?: string }>({ zauzet: false });
  const salji = async (posao: () => Promise<unknown>) => {
    if (stanje.zauzet) return;
    postavi({ zauzet: true });
    try {
      await posao();
      postavi({ zauzet: false });
    } catch (e) {
      postavi({ zauzet: false, greska: (e as Error).message });
    }
  };
  return { ...stanje, salji };
}
