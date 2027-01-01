import { Fragment, useEffect, useRef } from "react";
import { Radnja } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";
import { SLOVA, slovoEkrana } from "./slova.ts";

export interface Odrediste {
  ekran: string;
  naziv: string;
  put: string;
}
const CEKA = 1500;
const MAC = /Mac/.test(navigator.userAgent);
const upisuje = (e: Element | null) => !!e?.closest("input:not([type=checkbox]), textarea, select, [contenteditable], [role=combobox], [role=listbox]");
const trazi = () => document.querySelector<HTMLInputElement>("main input[type=search]")?.focus();

export function Precaci({ odredista }: { odredista: Odrediste[] }) {
  const popis = useRef<HTMLDialogElement>(null), krenuo = useRef(0), sada = useRef(odredista);
  sada.current = odredista;
  const otvori = () => { popis.current?.showModal(); popis.current?.focus(); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || e.isComposing) return;
      if (upisuje(e.target as Element)) {
        if (e.key === "Escape" && (e.target as Element).matches("input:not(.lista input)")) (e.target as HTMLElement).blur();
        return;
      }
      const tipka = e.key.toLowerCase(), ceka = Date.now() - krenuo.current < CEKA;
      if (ceka) {
        krenuo.current = 0;
        const o = sada.current.find((x) => x.ekran === SLOVA[tipka]);
        if (!o) return;
        e.preventDefault();
        popis.current?.close();
        const uZaglavlju = o.ekran === "klijenti" && document.querySelector<HTMLElement>(".kl .pad");
        if (uZaglavlju) return uZaglavlju.click();
        location.hash = o.put;
        if (o.ekran === "klijenti") setTimeout(trazi, 50);
      } else if (tipka === "g") krenuo.current = Date.now();
      else if (tipka === "?") { e.preventDefault(); popis.current?.open ? popis.current.close() : otvori(); }
      else if (tipka === "/" && !popis.current?.open) { e.preventDefault(); trazi(); }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  return (
    <>
      <Radnja ikona="tipke" naziv={tr("Prečaci na tipkovnici, ?")} className="tipke" onClick={otvori} />
      <dialog ref={popis} className="precaci" tabIndex={-1} aria-label={tr("Prečaci na tipkovnici")} onClick={(e) => { if (e.target === e.currentTarget) popis.current?.close(); }}>
        <div>
          <div className="bar"><h2>{tr("Prečaci na tipkovnici")}</h2><Radnja ikona="prekini" naziv={tr("Zatvori")} onClick={() => popis.current?.close()} /></div>
          <p className="mut">{tr("Pritisnite G, pustite, pa pritisnite slovo.")}</p>
          <dl>
            {odredista.map((o) => <Fragment key={o.ekran}><dt><kbd>G</kbd> <kbd>{slovoEkrana(o.ekran)}</kbd></dt><dd>{o.naziv}</dd></Fragment>)}
            <dt>{MAC ? <><kbd>⌘</kbd> <kbd>[</kbd></> : <><kbd>Alt</kbd> <kbd>←</kbd></>}</dt><dd>{tr("Natrag")}</dd>
            <dt><kbd>/</kbd></dt><dd>{tr("Traži na ekranu")}</dd>
            <dt><kbd>Esc</kbd></dt><dd>{tr("Izađi iz polja za upis")}</dd>
            <dt><kbd>?</kbd></dt><dd>{tr("Ovaj popis")}</dd>
          </dl>
        </div>
      </dialog>
    </>
  );
}
