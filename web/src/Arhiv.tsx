import { useState } from "react";
import { PODSJETI_PRIJE, STANJA_ARHIVA, type StanjeArhiva, VRSTE_ARHIVA, type VrstaArhiva, type ZapisArhiva } from "../../src/arhiv.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Dokument } from "../../src/knjige.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Izvornik } from "./Dokumenti.tsx";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { datum, odgovara } from "./oblik.ts";
import { usePamti } from "./povratak.ts";
import { polja } from "./Prijava.tsx";
import { OdabirDatoteka, Spremljeni, spremiDatoteke } from "./Prilozi.tsx";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
type Zapis = ZapisArhiva & { stanje: StanjeArhiva };
const ili = (t: string | undefined) => t?.trim() || undefined;

export function Arhiv({ x, id }: X & { id?: string }) {
  const p = usePodaci<Zapis[]>(`${x.api}/arhiv`), [mijenja, otvori] = useState<string | null>(id ?? null), [trazi, postavi] = usePamti("trazi", ""), [vrsta, filtriraj] = usePamti("vrsta", ""), smije = x.tvrtka.razina === "knjizi";
  const poredak = useRedoslijed((z: Zapis) => ({ naziv: z.naziv, vrsta: tr(VRSTE_ARHIVA[z.vrsta]), istek: z.vrijediDo, iznos: z.iznos }), "", "redoslijed", "istek");
  const gotovo = () => { otvori(null); p.osvjezi(); };
  return (
    <>
      <div className="bar"><h1>{tr("Osobni arhiv")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži u arhivu")} aria-label={tr("Traži u arhivu")} value={trazi} onChange={(e) => postavi(e.target.value)} /><Ispis x={x} />
        {smije && <Radnja ikona="nova" className="go nova" naziv={tr("Dodaj u arhiv")} aria-expanded={mijenja === "novo"} onClick={() => otvori(mijenja === "novo" ? null : "novo")} />}</div></div>
      {mijenja === "novo" && <ObrazacArhiva x={x} gotovo={gotovo} zatvori={() => otvori(null)} />}
      <Ucitano p={p}>{(sve) => {
        const z = smije ? sve.find((y) => y.id === mijenja) : undefined, vrste = [...new Set(sve.map((y) => y.vrsta))], v = sve.filter((y) => (!vrsta || y.vrsta === vrsta) && odgovara(`${y.naziv} ${y.strana ?? ""} ${y.broj ?? ""} ${y.napomena ?? ""} ${tr(VRSTE_ARHIVA[y.vrsta])}`, trazi));
        return (
          <>
            {z && <ObrazacArhiva key={z.id} x={x} z={z} gotovo={gotovo} zatvori={() => otvori(null)} />}
            {vrste.length > 1 && <div className="raz bez-ispisa"><div className="seg">{["", ...vrste].map((y) => <button key={y} type="button" aria-pressed={vrsta === y} onClick={() => filtriraj(y)}>{y ? tr(VRSTE_ARHIVA[y as VrstaArhiva]) : tr("Sve")}</button>)}</div></div>}
            {!v.length ? <p className="mut">{sve.length ? tr("Nema takvog zapisa.") : tr("Ovdje čuvajte ugovore, jamstva, police i porezna rješenja. Aldo podsjeti prije nego što nešto istekne. Dokumente može prenijeti i Claude.")}</p> : (
              <table className="stack arhiv"><thead><tr><Stupac r={poredak} po="naziv">{tr("Naziv")}</Stupac><Stupac r={poredak} po="vrsta">{tr("Vrsta")}</Stupac><Stupac r={poredak} po="istek">{tr("Vrijedi do")}</Stupac><Stupac r={poredak} po="iznos" n>{tr("Iznos")}</Stupac><th>{tr("Izvornik")}</th>{smije && <th />}</tr></thead>
                <tbody>{poredak.slozi(v).map((y) => (
                  <tr key={y.id}><td data-l={tr("Naziv")}>{y.naziv}<small>{[y.strana, y.broj, y.napomena].filter(Boolean).join(" · ")}</small></td><td data-l={tr("Vrsta")}>{tr(VRSTE_ARHIVA[y.vrsta])}{y.datum && <small>{datum(y.datum)}</small>}</td>
                    <td data-l={tr("Vrijedi do")}>{y.vrijediDo && datum(y.vrijediDo)}<small className={y.stanje === "uskoro" || y.stanje === "isteklo" ? "istaknuto" : undefined}>{tr(STANJA_ARHIVA[y.stanje])}</small></td><Iznos oznaka={tr("Iznos")} c={y.iznos ?? 0} />
                    <td data-l={tr("Izvornik")}>{y.dokumenti.map((d) => <div key={d.id}><Izvornik x={x} id={d.id} naziv={d.naziv} /></div>)}</td>
                    {smije && <td className="n" data-l=""><Radnja ikona="postavke" naziv={tr("Izmijeni")} className="uzrub" onClick={() => { otvori(y.id); scrollTo(0, 0); }} /></td>}</tr>))}</tbody></table>)}
          </>);
      }}</Ucitano>
    </>
  );
}

function ObrazacArhiva({ x, z, gotovo, zatvori }: X & { z?: Zapis; gotovo: () => void; zatvori: () => void }) {
  const s = useSlanje(), [vrsta, odaberi] = useState<string>(z?.vrsta ?? "ugovor"), [vrijediDo, istek] = useState(z?.vrijediDo ?? ""), [dokumenti, prilozi] = useState<{ id: string; naziv: string }[]>(z?.dokumenti ?? []), [bira, biraj] = useState(false), [brise, pitaj] = useState(false);
  const svi = usePodaci<Dokument[]>(bira ? `${x.api}/dokumenti` : null), dodaj = (d: { id: string; naziv: string }[]) => prilozi((p) => [...p, ...d.filter((y) => !p.some((v) => v.id === y.id))]);
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      void s.salji(async () => {
        const iznos = f.iznos?.trim() ? procitaj(f.iznos, 2) : undefined;
        if (iznos === null) throw new Error(tr`${tr("Iznos")} upišite kao 1.234,56.`);
        await posalji(`${x.api}/arhiv`, { id: z?.id, vrsta, naziv: f.naziv, strana: ili(f.strana), broj: ili(f.broj), datum: ili(f.datum), vrijediDo: vrijediDo || undefined, podsjetiPrije: vrijediDo ? Number(f.podsjetiPrije) : undefined, iznos, napomena: ili(f.napomena), dokumenti: dokumenti.map((d) => d.id) });
        gotovo();
      });
    }}>
      <div className="two"><Izbor obavezno naziv={tr("Vrsta")} vrijednost={vrsta} promijeni={odaberi} mogucnosti={Object.entries(VRSTE_ARHIVA).map(([id, n]) => ({ id, naziv: tr(n) }))} /><Polje naziv={tr("Naziv")} name="naziv" defaultValue={z?.naziv} maxLength={200} placeholder={tr("Na primjer kasko za automobil")} autoFocus required /></div>
      <div className="two"><Polje naziv={tr("Druga strana ili izdavatelj")} name="strana" defaultValue={z?.strana} maxLength={200} /><Polje naziv={tr("Broj dokumenta")} name="broj" defaultValue={z?.broj} maxLength={100} /></div>
      <div className="cetiri"><Polje naziv={tr("Datum dokumenta")} name="datum" type="date" defaultValue={z?.datum} /><Polje naziv={tr("Vrijedi do")} type="date" value={vrijediDo} onChange={(e) => istek(e.target.value)} />
        {vrijediDo && <Polje naziv={tr("Podsjeti prije, dana")} name="podsjetiPrije" type="number" min={0} max={365} defaultValue={z?.podsjetiPrije ?? PODSJETI_PRIJE} required />}<Polje naziv={tr("Iznos")} name="iznos" className="desno" inputMode="decimal" defaultValue={z?.iznos === undefined ? "" : ispisi(z.iznos)} /></div>
      <p className="mut">{tr("Kod ugovora koji se sam produljuje upišite zadnji dan za otkaz.")}</p>
      <Polje naziv={tr("Napomena")} name="napomena" defaultValue={z?.napomena} maxLength={1000} />
      <div className="odabrane">
        <OdabirDatoteka disabled={s.zauzet} odabrano={(d) => void s.salji(async () => { const id = await spremiDatoteke(x, d); dodaj(id.map((y, i) => ({ id: y, naziv: d[i]!.name }))); })} />
        <Radnja ikona="dokumenti" naziv={tr("Odaberi spremljeni dokument")} aria-expanded={bira} onClick={() => biraj(!bira)} />
        {dokumenti.length ? <ul className="prilozi">{dokumenti.map((d) => <li key={d.id}>{d.naziv}<button type="button" aria-label={tr`Makni ${d.naziv}`} onClick={() => prilozi(dokumenti.filter((y) => y !== d))}>×</button></li>)}</ul> : <span className="mut">{tr("Priložite PDF ili fotografiju izvornika.")}</span>}
      </div>
      {bira && <Spremljeni x={x} osim={dokumenti.map((d) => d.id)} odaberi={(id) => { const d = svi.podaci?.find((y) => y.id === id); if (d) dodaj([{ id, naziv: d.naziv }]); biraj(false); }} />}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />
        {z && (brise ? <><span>{tr("Izvornik ostaje među dokumentima.")}</span><button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/arhiv/${z.id}/obrisi`); gotovo(); })}>{tr("Obriši zapis")}</button></> : <button type="button" className="lnk" onClick={() => pitaj(true)}>{tr("Obriši")}</button>)}</div>
    </form>
  );
}
