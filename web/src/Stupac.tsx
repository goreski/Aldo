import type { ReactNode } from "react";
import { tr } from "./jezik.ts";
import { usePamti } from "./povratak.ts";
import { nakonKlika, slozi, smjer, type Vrijednost } from "./redoslijed.ts";

interface Red<K extends string> { red: string; klik: (stupac: K) => void }

export function Stupac<K extends string>({ r, po, n, children }: { r: Red<K>; po: K; n?: boolean; children: ReactNode }) {
  const kako = smjer(r.red, po);
  return (
    <th className={n ? "n" : undefined} aria-sort={kako}>
      <button type="button" className={`slozi ${kako ?? ""}`} title={kako === "ascending" ? tr("Složi silazno") : tr("Složi uzlazno")} onClick={() => r.klik(po)}>{children}
        <svg viewBox="0 0 10 12" aria-hidden="true"><path d="M5 11V1M1.5 4.5 5 1l3.5 3.5" /></svg></button>
    </th>);
}

export function useRedoslijed<T, K extends string>(stupci: (z: T) => Record<K, Vrijednost>, pocetni: NoInfer<K | `-${K}` | ""> = "", ime = "redoslijed", zadani: NoInfer<K | `-${K}` | ""> = pocetni) {
  const [red, postavi] = usePamti<string>(ime, zadani);
  return { red, silazno: red.startsWith("-"), klik: (stupac: K) => postavi(nakonKlika(red, stupac)), slozi: <R extends T>(zapisi: R[]) => slozi(zapisi, red, pocetni, stupci) };
}

export const poDatumu = (r: { datum: string }) => ({ datum: r.datum });
