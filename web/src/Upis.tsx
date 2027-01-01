import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from "react";
import type { Ponuda } from "../../src/prijedlozi.ts";
import type { Konto } from "../../src/knjige.ts";
import { usePodaci } from "./api.ts";
import { useSmjesti } from "./Izbor.tsx";
import { nadji } from "./oblik.ts";
import { tr } from "./jezik.ts";

const NAJVISE = 50;
const tekst = (p: Ponuda) => `${p.vrijednost} ${p.opis ?? ""}`;

export const ponudiKonta = (k: Konto[]): Ponuda[] => k.map((x) => ({ vrijednost: x.broj, opis: x.naziv }));

export function Upis<P extends Ponuda>({ naziv, skriNaziv, rastegni, izvor, uzivo, prazno = "", ponuda = [], odabrano, onChange, ...x }: {
  naziv: string; skriNaziv?: boolean; rastegni?: boolean;
  izvor?: string;
  uzivo?: { put: (upisano: string) => string | null; ponuda: (zapis: never) => P };
  prazno?: string;
  ponuda?: P[];
  odabrano?: (p: P | Ponuda) => void;
} & Omit<React.ComponentProps<"input">, "list">) {
  const id = useId(), polje = useRef<HTMLInputElement>(null), okvir = useRef<HTMLDivElement>(null), popis = useRef<HTMLUListElement>(null), uzima = useRef(false);
  const [unutra, udji] = useState(false), [otvoreno, otvori] = useState(false), [trazi, postaviTrazi] = useState(""), [na, postaviNa] = useState(-1);
  const raniji = usePodaci<Ponuda[]>(unutra && izvor ? izvor : null).podaci;
  const sve = () => { const m = new Map<string, P | Ponuda>(); for (const p of [...ponuda, ...(raniji ?? [])]) if (!m.has(p.vrijednost)) m.set(p.vrijednost, p); return [...m.values()]; };
  const pojam = trazi.trim() || prazno.trim(), pronadjeno = usePodaci<never[]>((unutra && otvoreno && pojam && uzivo?.put(pojam)) || null).podaci;
  const prije = izvor && uzivo && pojam ? nadji(raniji ?? [], tekst, pojam) : [];
  const nadjeno: (P | Ponuda)[] = otvoreno && uzivo ? [...prije, ...(pronadjeno ?? []).map(uzivo.ponuda).filter((p) => !prije.some((y) => y.vrijednost === p.vrijednost))] : otvoreno ? nadji(sve(), tekst, trazi).filter((p) => p.vrijednost !== trazi).slice(0, NAJVISE) : [], vidi = nadjeno.length > 0;

  useLayoutEffect(() => { if (vidi) okvir.current?.showPopover(); else okvir.current?.hidePopover(); }, [vidi]);
  useSmjesti(polje, okvir, vidi, nadjeno.length);
  useLayoutEffect(() => { popis.current?.querySelector(".na")?.scrollIntoView({ block: "nearest" }); }, [na, vidi]);

  const pokazi = (t: string) => { postaviTrazi(t); postaviNa(-1); otvori(true); };
  const uzmi = (p: P | Ponuda) => {
    uzima.current = true;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(polje.current, p.vrijednost);
    polje.current!.dispatchEvent(new Event("input", { bubbles: true }));
    uzima.current = false;
    otvori(false);
    odabrano?.(p);
  };
  const tipka = (e: KeyboardEvent) => {
    const pomak = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (pomak && vidi) postaviNa(Math.max(-1, Math.min(nadjeno.length - 1, na + pomak)));
    else if (e.key === "ArrowDown") { pokazi(""); postaviNa(0); }
    else if (e.key === "Enter" && nadjeno[na]) uzmi(nadjeno[na]);
    else if (e.key === "Tab" && !e.shiftKey && nadjeno[na]) return uzmi(nadjeno[na]);
    else if (e.key === "Escape" && vidi) otvori(false);
    else return;
    e.preventDefault();
  };

  const unos = <input {...x} ref={polje} role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={vidi} aria-controls={`${id}l`} aria-activedescendant={vidi && na >= 0 ? `${id}-${na}` : undefined} aria-label={skriNaziv ? naziv : undefined}
    onFocus={() => { udji(true); if (prazno.trim() && !polje.current!.value) pokazi(""); }} onBlur={() => { udji(false); otvori(false); }} onKeyDown={tipka} onChange={(e) => { onChange?.(e); if (!uzima.current) { if (e.target.value.trim()) pokazi(e.target.value); else otvori(false); } }} />;
  return (
    <>
      {skriNaziv ? unos : <label className={rastegni ? "rastegni" : undefined}><span className="naslov">{naziv}</span>{unos}</label>}
      <div ref={okvir} popover="manual" className="lista ponuda">
        <ul ref={popis} role="listbox" id={`${id}l`} aria-label={tr`${naziv}, prijedlozi`} onPointerDown={(e) => e.preventDefault()}>
          {nadjeno.map((p, i) => <li key={`${p.vrijednost}|${p.opis}`} id={`${id}-${i}`} role="option" aria-selected={i === na} className={i === na ? "na" : ""} onClick={() => uzmi(p)}>{p.vrijednost}{p.opis && <small>{p.opis}</small>}</li>)}
        </ul>
      </div>
    </>
  );
}
