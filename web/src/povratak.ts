import { useEffect, useState } from "react";
import { Mjesta } from "./mjesta.ts";

export const mjesta = new Mjesta();

const oznaka = () => (history.state as { mjesto?: number } | null)?.mjesto;
const adresa = () => location.hash || "#/";
const oznaci = () => history.replaceState({ ...(history.state as object | null), mjesto: mjesta.trenutno }, "");

history.scrollRestoration = "manual";
mjesta.stigni(oznaka(), adresa());
oznaci();
let zadnja = adresa();
addEventListener("popstate", () => { if (oznaka() === undefined && adresa() === zadnja) oznaci(); });

function vratiPomak(y: number): void {
  const prati = new ResizeObserver(() => { if (Math.abs(scrollY - y) > 1) scrollTo(0, y); }), kraj = new AbortController();
  const stani = () => { prati.disconnect(); kraj.abort(); };
  for (const d of ["wheel", "touchstart", "pointerdown", "keydown", "hashchange"]) addEventListener(d, stani, { signal: kraj.signal, passive: true });
  setTimeout(stani, 3000);
  requestAnimationFrame(() => { if (!kraj.signal.aborted) prati.observe(document.body); });
}

export function stigni(): void {
  const pomak = mjesta.stigni(oznaka(), adresa(), scrollY);
  oznaci();
  zadnja = adresa();
  scrollTo(0, 0);
  if (pomak > 0) setTimeout(() => vratiPomak(pomak));
}

export function zamijeni(put: string): void {
  mjesta.zamijeni();
  location.replace(put.startsWith("#") ? put : `#${put}`);
}
export function vratiSeNa(put: string): void {
  const p = put.startsWith("#") ? put : `#${put}`;
  if (mjesta.prije?.put === p) history.back(); else zamijeni(p);
}

export function usePamti<T>(ime: string, pocetno: T): [T, (v: T | ((prije: T) => T)) => void] {
  const uzmi = (inace: T) => (mjesta.stanje.has(ime) ? (mjesta.stanje.get(ime) as T) : inace), n = mjesta.trenutno;
  const [s, postavi] = useState(() => ({ n, v: uzmi(pocetno) }));
  const v = s.n === n ? s.v : uzmi(s.v);
  if (s.n !== n) postavi({ n, v });
  useEffect(() => { if (mjesta.trenutno === n) mjesta.stanje.set(ime, v); }, [ime, n, v]);
  return [v, (nova) => postavi((p) => ({ n: p.n, v: typeof nova === "function" ? (nova as (prije: T) => T)(p.v) : nova }))];
}
