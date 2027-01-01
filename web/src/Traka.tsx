import { useEffect, useRef } from "react";
import type { Tvrtka } from "../../src/ured.ts";
import type { Modul } from "../../src/moduli.ts";
import { type ImeIkone, Radnja } from "./dijelovi.tsx";
import { ekrani, Prikaz } from "./lijeno.tsx";
import { tr } from "./jezik.ts";

const { Kalkulator, Konta, PartneriAlat, UputeAlat } = ekrani(() => import("./Alati.tsx"));
const { Kalendar } = ekrani(() => import("./Kalendar.tsx"));

export type ImeAlata = "konta" | "partneri" | "kalendar" | "kalkulator" | "upute";
const ALATI: { id: ImeAlata; ikona: ImeIkone; naziv: string; treba?: "klijenta" | "knjige" }[] = [
  { id: "konta", ikona: "konta", naziv: tr("Kontni plan"), treba: "knjige" },
  { id: "partneri", ikona: "partneri", naziv: tr("Partneri"), treba: "knjige" },
  { id: "kalendar", ikona: "kalendar", naziv: tr("Kalendar"), treba: "klijenta" },
  { id: "kalkulator", ikona: "kalkulator", naziv: tr("Kalkulator") },
  { id: "upute", ikona: "upute", naziv: tr("Upute") },
];
const ponudeni = (t: Tvrtka | undefined) => ALATI.filter((a) => !a.treba || (t && (a.treba === "klijenta" || t.vrsta !== "pojedinac")));

export const Alati = ({ tvrtka, otvoren, otvori, className }: { tvrtka: Tvrtka | undefined; otvoren: ImeAlata | null; otvori: (a: ImeAlata | null) => void; className: string }) => (
  <div className={className} role="group" aria-label={tr("Alati")}>
    {ponudeni(tvrtka).map((a) => <Radnja key={a.id} ikona={a.ikona} naziv={a.naziv} data-alat={a.id} aria-expanded={otvoren === a.id} onClick={() => otvori(otvoren === a.id ? null : a.id)} />)}
  </div>);

export function Ploca({ tvrtka, alat, ekran, moduli, zatvori, promjena }: { tvrtka: Tvrtka | undefined; alat: ImeAlata; ekran: string; moduli: Modul[]; zatvori: () => void; promjena: () => void }) {
  const okvir = useRef<HTMLElement>(null), a = ponudeni(tvrtka).find((x) => x.id === alat), nema = !a;
  useEffect(() => { if (nema) zatvori(); }, [nema]);
  if (!a) return null;
  const kraj = () => { zatvori(); [...document.querySelectorAll<HTMLElement>(`[data-alat=${alat}]`)].find((x) => x.offsetParent)?.focus(); };
  return (
    <section ref={okvir} className="ploca bez-ispisa" aria-label={a.naziv} onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); kraj(); } }}>
      <div className="uredu"><h2>{a.naziv}</h2><Radnja ikona="prekini" naziv={tr("Zatvori")} className="krajnji" onClick={kraj} /></div>
      <Prikaz ekran={alat}>
        {alat === "kalkulator" ? <Kalkulator /> : alat === "upute" ? <UputeAlat ekran={ekran} moduli={moduli} />
          : alat === "kalendar" ? <Kalendar key={tvrtka!.id} tvrtka={tvrtka!} promjena={promjena} zatvori={zatvori} />
          : alat === "konta" ? <Konta key={tvrtka!.id} tvrtka={tvrtka!} /> : <PartneriAlat key={tvrtka!.id} tvrtka={tvrtka!} />}
      </Prikaz>
    </section>
  );
}
