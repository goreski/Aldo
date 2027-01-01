import { type KeyboardEvent, type ReactNode, type RefObject, useId, useLayoutEffect, useRef, useState } from "react";
import { nadji } from "./oblik.ts";
import { tr } from "./jezik.ts";

export interface Mogucnost {
  id: string;
  naziv: string;
  opis?: string | null;
  ikona?: ReactNode;
}

const NAJVISE = 100;

export function useSmjesti(sidro: RefObject<HTMLElement | null>, okvir: RefObject<HTMLElement | null>, otvoreno: boolean, redova: number): void {
  useLayoutEffect(() => {
    if (!otvoreno) return;
    const smjesti = () => {
      const g = sidro.current!.getBoundingClientRect(), o = okvir.current!;
      const sirina = Math.min(Math.max(g.width, 260), innerWidth - 16);
      o.style.width = `${sirina}px`;
      o.style.left = `${Math.max(8, Math.min(g.left, innerWidth - sirina - 8))}px`;
      const dolje = innerHeight - g.bottom > o.offsetHeight + 12 || g.top < o.offsetHeight + 12;
      o.style.top = `${dolje ? g.bottom + 4 : g.top - o.offsetHeight - 4}px`;
    };
    smjesti();
    addEventListener("scroll", smjesti, true);
    addEventListener("resize", smjesti);
    return () => {
      removeEventListener("scroll", smjesti, true);
      removeEventListener("resize", smjesti);
    };
  }, [otvoreno, redova]);
}

export function Izbor({ naziv, mogucnosti, vrijednost, promijeni, prazno = tr("Odaberite"), upis = tr("Traži"), skriNaziv, uZaglavlju, obavezno }: {
  naziv: string; mogucnosti: Mogucnost[]; vrijednost: string; promijeni: (id: string) => void; prazno?: string; upis?: string; skriNaziv?: boolean; uZaglavlju?: boolean;
  obavezno?: boolean;
}) {
  const id = useId(), gumb = useRef<HTMLButtonElement>(null), okvir = useRef<HTMLDivElement>(null), popis = useRef<HTMLUListElement>(null), polje = useRef<HTMLInputElement>(null);
  const [otvoreno, otvori] = useState(false), [trazi, postaviTrazi] = useState(""), [na, postaviNa] = useState(0);
  const nadjeno = otvoreno ? nadji(mogucnosti, (m) => `${m.naziv} ${m.opis ?? ""}`, trazi) : [];
  const vidljivo = nadjeno.slice(0, NAJVISE);
  const odabrano = mogucnosti.find((m) => m.id === vrijednost);

  useSmjesti(gumb, okvir, otvoreno, vidljivo.length);
  useLayoutEffect(() => { if (otvoreno) polje.current?.focus(); }, [otvoreno]);
  useLayoutEffect(() => {
    popis.current?.querySelector(".na")?.scrollIntoView({ block: "nearest" });
  }, [na, otvoreno]);

  const uzmi = (m: Mogucnost | undefined) => {
    if (!m) return;
    promijeni(m.id);
    okvir.current!.hidePopover();
    gumb.current!.focus();
  };
  const pocni = (e: KeyboardEvent) => {
    if (otvoreno || uZaglavlju || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowDown" || (e.key === "Enter" && e.currentTarget !== gumb.current)) e.preventDefault(); else if (!/^[\p{L}\p{N}]$/u.test(e.key)) return;
    e.stopPropagation();
    okvir.current!.showPopover();
    polje.current!.focus();
  };
  const tipka = (e: KeyboardEvent) => {
    const pomak = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
    if (pomak) postaviNa(Math.max(0, Math.min(vidljivo.length - 1, na + pomak)));
    else if (e.key === "Enter") uzmi(vidljivo[na]);
    else if (e.key === "Tab") {
      if (vidljivo[na] && !e.shiftKey && !uZaglavlju) return uzmi(vidljivo[na]);
      okvir.current!.hidePopover();
      return gumb.current!.focus();
    }
    else return;
    e.preventDefault();
  };

  return (
    <div className="izbor">
      <span className={skriNaziv ? "skriveno" : "naslov"} id={`${id}n`}>{naziv}</span>
      {obavezno && <input className="provjera" required tabIndex={-1} autoComplete="off" aria-labelledby={`${id}n`} value={vrijednost} onChange={() => {}} onKeyDown={pocni} />}
      <button type="button" ref={gumb} className="pad" aria-haspopup="listbox" aria-expanded={otvoreno} aria-labelledby={`${id}n ${id}v`} popoverTarget={`${id}o`} onKeyDown={pocni}>
        <span id={`${id}v`} className={odabrano ? "" : "mut"}>{odabrano ? <>{odabrano.ikona}{odabrano.naziv}</> : prazno}</span>
      </button>
      <div ref={okvir} id={`${id}o`} popover="auto" className="lista" onToggle={(e) => {
        const o = e.newState === "open";
        otvori(o);
        if (o && polje.current!.value) return;
        postaviTrazi("");
        postaviNa(o ? Math.max(0, Math.min(NAJVISE - 1, mogucnosti.findIndex((m) => m.id === vrijednost))) : 0);
      }}>
        <input ref={polje} role="combobox" aria-expanded={otvoreno} aria-controls={`${id}l`} aria-activedescendant={vidljivo[na] ? `${id}-${na}` : undefined}
          aria-label={tr`${naziv}, traži`} placeholder={upis} value={trazi} onKeyDown={tipka} onChange={(e) => { postaviTrazi(e.target.value); postaviNa(0); }} />
        <ul ref={popis} role="listbox" id={`${id}l`} aria-labelledby={`${id}n`}>
          {vidljivo.map((m, i) => (
            <li key={m.id} id={`${id}-${i}`} role="option" aria-selected={m.id === vrijednost} className={i === na ? "na" : ""} onClick={() => uzmi(m)} onPointerMove={() => i !== na && postaviNa(i)}>{m.ikona}{m.naziv}{m.opis && <small>{m.opis}</small>}</li>
          ))}
        </ul>
        {otvoreno && !nadjeno.length && <p>{mogucnosti.length ? tr("Nema takvog zapisa.") : tr("Lista je prazna.")}</p>}
        {nadjeno.length > NAJVISE && <p>{tr`Prikazano je prvih ${NAJVISE} od ${nadjeno.length}. Upišite još koje slovo.`}</p>}
      </div>
    </div>
  );
}
