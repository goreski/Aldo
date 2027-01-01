import { useState } from "react";
import { tr } from "./jezik.ts";

export interface StanjeProbe { trajno: boolean; lozinka: string }

export function Proba({ p }: { p: StanjeProbe }) {
  const [pita, pitaj] = useState(false);
  return (
    <p className="proba bez-ispisa">
      <b>{tr("Ovo je proba.")}</b> {p.trajno ? tr("Podaci ostaju samo u ovom pregledniku.") : tr("Podaci nestaju kad zatvorite stranicu.")} {tr("Ne upisujte stvarne podatke.")} {tr`Kad Aldo zatraži lozinku, upišite: ${p.lozinka}.`}{" "}
      {pita ? <><button type="button" className="lnk" onClick={() => window.dispatchEvent(new Event("aldo-ispocetka"))}>{tr("Obriši sve što sam upisao")}</button> <button type="button" className="lnk" onClick={() => pitaj(false)}>{tr("Odustani")}</button></>
        : <button type="button" className="lnk" onClick={() => pitaj(true)}>{tr("Počni ispočetka")}</button>}
    </p>
  );
}
