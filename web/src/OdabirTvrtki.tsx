import { useState } from "react";
import type { Tvrtka } from "../../src/ured.ts";
import { ImeKlijenta } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";
import { odgovara } from "./oblik.ts";

export const uOdabirKlijenta = (t: Pick<Tvrtka, "id" | "naziv" | "vrsta" | "oib" | "testna">) => ({ id: t.id, naziv: t.naziv, opis: t.testna ? tr("Testna tvrtka") : t.oib, ikona: <ImeKlijenta naziv="" vrsta={t.vrsta} /> });

export function OdabirTvrtki({ naslov, tvrtke, odabrane, odaberi }: { naslov: string; tvrtke: Pick<Tvrtka, "id" | "naziv" | "vrsta">[]; odabrane: Set<string>; odaberi: (s: Set<string>) => void }) {
  const [trazi, postavi] = useState("");
  return (
    <fieldset>
      <legend className="naslov">{naslov} {odabrane.size}</legend>
      {tvrtke.length > 10 && <input className="trazi" type="search" placeholder={tr("Traži tvrtku")} aria-label={tr("Traži tvrtku")} value={trazi} onChange={(e) => postavi(e.target.value)} />}
      <div className="odabir">{tvrtke.filter((t) => odgovara(t.naziv, trazi)).map((t) => (
        <label key={t.id} className="kvacica"><input type="checkbox" checked={odabrane.has(t.id)} onChange={() => { const n = new Set(odabrane); if (!n.delete(t.id)) n.add(t.id); odaberi(n); }} /> <span><ImeKlijenta {...t} /></span></label>))}
      </div>
    </fieldset>
  );
}
