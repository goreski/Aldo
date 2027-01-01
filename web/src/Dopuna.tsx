import { useEffect, useRef } from "react";
import { type Dopuna, DOPUNE } from "../../src/dopune.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Radnja, Ucitano } from "./dijelovi.tsx";
import { Izvornik } from "./Dokumenti.tsx";
import { DopunaTemeljnice, type Kontekst } from "./Financijsko.tsx";
import { DopunaSredstva } from "./Imovina.tsx";
import { tr } from "./jezik.ts";
import { DopunaOdsutnosti } from "./Kadrovska.tsx";
import { stoNedostaje } from "./nedostaje.ts";
import { DopunaOsobe } from "./Osobe.tsx";
import { vratiSeNa } from "./povratak.ts";
import { slozi } from "./Red.tsx";
import { dalje as otvoriSljedeci } from "./slijed.ts";
import { DopunaObracuna, UnosNaloga } from "./Putni.tsx";
import { NoviRacun } from "./Racuni.tsx";
import { NoviRobniDokument } from "./Roba.tsx";
import { DopunaNajma } from "./Najam.tsx";
import { DopunaUlaganja } from "./Ulaganja.tsx";

export function EkranDopune({ x, id, promjena }: { x: Kontekst; id: string; promjena: () => void }) {
  const put = `${x.api}/dopune/${id}`, p = usePodaci<Dopuna>(put), s = useSlanje(), popis = `#/t/${x.tvrtka.id}/provjera`, smije = x.tvrtka.razina === "knjizi";
  const zatvori = (ishod: string) => { promjena(); return otvoriSljedeci(x.api, popis, (n) => slozi(x, n), ishod, () => vratiSeNa(popis)); };
  const zavrsi = async (tijelo?: object) => {
    const { dalje } = await posalji<{ dalje: boolean }>(`${put}/zavrsi`, tijelo);
    x.osvjezi();
    if (dalje) p.osvjezi(); else await zatvori(tr("Spremljeno"));
  };
  return <Ucitano p={p}>{(d) => (
    <>
      <div className="bar"><h1>{tr(DOPUNE[d.vrsta].naziv)}</h1>{smije && <div className="act"><Radnja ikona="prekini" naziv={tr("Odbaci prijedlog")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${put}/obrisi`); await zatvori(tr("Odbačeno")); })} /></div>}</div>
      <p className="pitanje razmak"><strong>{tr("Nedostaje:")}</strong> {stoNedostaje(d.nedostaje)}.{d.pitanje && <> {tr("Agent pita:")} {d.pitanje}</>}</p>
      <p className="mut razmak">{tr`Pripremio ${d.predlozio}.`} {tr("Dopunite što nedostaje, provjerite ostalo i spremite. Neka polja Aldo je već predložio.")}{d.dokumentId && <> {tr("Izvor:")} <Izvornik x={x} id={d.dokumentId} naziv={d.dokument!} />.</>}</p>
      <Greska>{s.greska}</Greska>
      {smije ? <Praznine key={d.vrsta}><Unos x={x} d={d} zavrsi={zavrsi} /></Praznine> : <p className="mut">{tr("U ovoj tvrtki imate pravo samo na pregled.")}</p>}
    </>)}</Ucitano>;
}

function Unos({ x, d, zavrsi }: { x: Kontekst; d: Dopuna; zavrsi: (tijelo?: object) => Promise<void> }) {
  const p = { x, d, gotovo: () => zavrsi() }, dokumentId = d.dokumentId ?? undefined;
  switch (d.vrsta) {
    case "osoba": case "radnik": return <DopunaOsobe {...p} />;
    case "sredstvo": return <DopunaSredstva {...p} />;
    case "odsutnost": return <DopunaOdsutnosti {...p} />;
    case "ulaganje": return <DopunaUlaganja {...p} />;
    case "nekretnina": case "najam": case "najamnina": case "gost": return <DopunaNajma {...p} />;
    case "putni": return <UnosNaloga x={x} pocetno={d.podaci} spremljeno={(nalogId) => zavrsi({ nalogId })} />;
    case "obracun": return <DopunaObracuna {...p} />;
    case "roba": return <NoviRobniDokument x={x} dio={d.id} pocetno={d.podaci} gotovo={p.gotovo} />;
    case "ulazni": case "izlazni": return <NoviRacun x={x} smjer={d.vrsta} dio={d.id.replaceAll(":", "")} pocetno={d.podaci} dokumentId={dokumentId} gotovo={p.gotovo} />;
    case "temeljnica": return <DopunaTemeljnice {...p} />;
  }
}

function Praznine({ children }: { children: React.ReactNode }) {
  const okvir = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prvo = () => okvir.current?.querySelector<HTMLInputElement>("input:invalid:not([type=hidden])");
    const cekaj = new MutationObserver(() => { if (okvir.current?.querySelector("form")) { cekaj.disconnect(); prvo()?.focus(); } });
    cekaj.observe(okvir.current!, { childList: true, subtree: true });
    return () => cekaj.disconnect();
  }, []);
  return <div ref={okvir} className="praznine">{children}</div>;
}
