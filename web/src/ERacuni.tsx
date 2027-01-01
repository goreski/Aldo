import { useState } from "react";
import { type NaplataERacuna, type Okolina, OKOLINE, type PrimljeniERacun, STANJA_ERACUNA, VRSTE_ODBIJANJA } from "../../src/fiskal.ts";
import { ispisi } from "../../src/iznos.ts";
import type { Racun } from "../../src/knjige.ts";
import { posalji, preuzmi, upit, usePodaci, useSlanje } from "./api.ts";
import { Izvornik } from "./Dokumenti.tsx";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Izbor } from "./Izbor.tsx";
import { mnozina, tr } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";
import { polja } from "./Prijava.tsx";

interface X { x: Kontekst }
interface Moguci { vrsta: string; naziv: string; polja: { ime: string; naziv: string; tajno?: boolean; neobvezno?: boolean }[] }
export interface Posrednici { odabran: { vrsta: string; okolina: Okolina } | null; moguci: Moguci[] }
export const usePosrednik = (x: Kontekst, treba = true) => usePodaci<Posrednici>(treba ? `${x.api}/posrednik` : null);
export const nazivPosrednika = (p: Posrednici) => p.moguci.find((m) => m.vrsta === p.odabran?.vrsta)?.naziv ?? "";

export function StanjeERacuna({ x, r, osvjezi }: X & { r: Racun; osvjezi: () => void }) {
  const s = useSlanje(), e = r.eracun!, ceka = e.stanje === "ceka", problem = ceka || e.stanje === "odbijen" || e.stanje === "neuspjelo" || !!e.opis;
  return (
    <div className={`bez-ispisa ${problem || e.okolina === "test" ? "pitanje" : "mut"}`}>
      <p>{ceka ? (e.trajna ? tr("Posrednik nije prihvatio eRačun. Ispravite uzrok pa ga pošaljite ponovno.") : tr("Račun je izdan, ali još nije poslan kupcu. Aldo ga šalje svakih deset minuta.")) : tr`eRačun: ${tr(STANJA_ERACUNA[e.stanje])}.`}
        {e.okolina === "test" && <> {tr("Otišao je u testnu okolinu, pa pravno ne vrijedi.")}</>}</p>
      {e.opis && <p className="mut">{tr(e.opis)}</p>}
      <Greska>{s.greska}</Greska>
      <div className="act">
        {ceka && x.tvrtka.razina === "knjizi" && <button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/racuni/izlazni/${r.id}/eracun`); osvjezi(); })}>{s.zauzet ? tr("Šaljem") : tr("Pošalji sada")}</button>}
        <Radnja ikona="preuzmi" naziv={tr("Preuzmi eRačun")} onClick={() => s.salji(() => preuzmi(`${x.api}/racuni/izlazni/${r.id}/eracun`))} />
      </div>
    </div>
  );
}

export function NaplateZaPrijavu({ x }: X) {
  const kraj = `${danas().slice(0, 8)}01`, doDatuma = new Date(Date.parse(kraj) - 86_400_000).toISOString().slice(0, 10);
  const p = usePodaci<NaplataERacuna[]>(`${x.api}/racuni/izlazni/naplate${upit({ doDatuma })}`), s = useSlanje(), [gotovo, zapamti] = useState(""), [vidi, otvori] = useState(false);
  const n = p.podaci ?? [];
  if (!n.length) return gotovo ? <p role="status" className="dobro">{gotovo}</p> : null;
  return (
    <div className="pitanje razmak bez-ispisa">
      <p>{tr`Do 20. treba prijaviti naplatu eRačuna zaključno s ${datum(doDatuma)}: ${mnozina(n.length, "naplata", "naplate", "naplata")}, ${ispisi(n.reduce((a, y) => a + y.iznos, 0))} EUR.`} <button type="button" className="lnk" aria-expanded={vidi} onClick={() => otvori(!vidi)}>{vidi ? tr("Sakrij") : tr("Pokaži")}</button></p>
      {vidi && <ul className="redovi">{n.map((y) => <li key={y.racunId + y.datum}><span>{y.oznaka}, {y.partner}</span><span>{datum(y.datum)}, {ispisi(y.iznos)}</span></li>)}</ul>}
      <Greska>{s.greska}</Greska>
      {x.tvrtka.razina === "knjizi" && <div className="act"><button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => {
        try {
          const i = await posalji<{ prijavljeno: number; preskoceno: number }>(`${x.api}/racuni/izlazni/naplate`, { doDatuma });
          zapamti(tr`Prijavljeno je ${i.prijavljeno}.` + (i.preskoceno ? ` ${tr`Preko prijašnjeg posrednika poslano je ${i.preskoceno}, pa te naplate prijavite kod njega.`}` : ""));
        } finally { p.osvjezi(); }
      })}>{s.zauzet ? tr("Šaljem") : tr("Prijavi naplatu")}</button></div>}
    </div>
  );
}

export function PrimljeniERacuni({ x }: X) {
  const o = usePosrednik(x), p = usePodaci<PrimljeniERacun[]>(o.podaci?.odabran ? `${x.api}/eracuni` : null), s = useSlanje(), [gotovo, zapamti] = useState(""), [odbija, otvori] = useState<string | null>(null), [vrsta, odaberi] = useState<string>("N");
  if (!o.podaci?.odabran) return null;
  return (
    <section className="razmak bez-ispisa">
      <div className="bar"><h2>{tr("Primljeni eRačuni")}</h2>{x.tvrtka.razina !== "cita" && <Radnja ikona="preuzmi" naziv={tr("Preuzmi nove")} disabled={s.zauzet} onClick={() => s.salji(async () => {
        const { novih } = await posalji<{ novih: number }>(`${x.api}/eracuni/preuzmi`);
        zapamti(novih ? tr`Novih: ${novih}. Čekaju među dokumentima.` : tr("Nema novih."));
        p.osvjezi();
      })} />}</div>
      <p role="status" className="mut">{s.zauzet ? tr("Pitam posrednika") : gotovo}</p>
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{(e) => <ul className="redovi">{e.slice(0, 20).map((y) => (
        <li key={y.vanjskiId}>
          <span><Izvornik x={x} id={y.dokumentId} naziv={y.dokument} /><span className="mut">, {datum(y.kada.slice(0, 10))}</span>{y.odbijen && <span className="istaknuto">, {tr("odbijen")}: {y.odbijen}</span>}</span>
          {!y.odbijen && x.tvrtka.razina === "knjizi" && (odbija !== y.dokumentId ? <Radnja ikona="prekini" naziv={tr("Odbij račun")} className="krajnji" onClick={() => otvori(y.dokumentId)} /> : (
            <form className="obrazac" onSubmit={(d) => {
              const f = polja(d);
              s.salji(async () => { await posalji(`${x.api}/eracuni/odbij`, { dokumentId: y.dokumentId, vrsta, razlog: f.razlog }); otvori(null); p.osvjezi(); });
            }}>
              <p>{tr("Odbijanje ide dobavljaču i Poreznoj upravi i ne može se poništiti.")}</p>
              <Izbor naziv={tr("Vrsta razloga")} vrijednost={vrsta} promijeni={odaberi} mogucnosti={Object.entries(VRSTE_ODBIJANJA).map(([id, n]) => ({ id, naziv: tr(n) }))} />
              <Polje naziv={tr("Razlog")} name="razlog" maxLength={1000} autoFocus required />
              <div className="act"><button className="go" disabled={s.zauzet}>{tr("Odbij račun")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(null)} /></div>
            </form>))}
        </li>))}</ul>}</Ucitano>
    </section>
  );
}

export function PosrednikTvrtke({ x, administrator }: X & { administrator: boolean }) {
  const p = usePosrednik(x), [mijenja, otvori] = useState(false), [uklanja, potvrdi] = useState(false), s = useSlanje();
  const [vrsta, odaberi] = useState(""), [birana, promijeni] = useState<Okolina | null>(null);
  const gotovo = () => { otvori(false); potvrdi(false); p.osvjezi(); };
  return (
    <section className="gore">
      <div className="bar"><h2>{tr("eRačuni")}</h2>{administrator && <Radnja ikona="postavke" naziv={tr("Posrednik")} aria-expanded={mijenja} onClick={() => { otvori(!mijenja); potvrdi(false); }} />}</div>
      <Ucitano p={p}>{(sve) => {
        const odabrana = vrsta || sve.odabran?.vrsta || sve.moguci[0]!.vrsta, m = sve.moguci.find((y) => y.vrsta === odabrana)!, okolina = birana ?? sve.odabran?.okolina ?? "produkcija";
        return <>
          <p className={sve.odabran ? "" : "mut"}>{sve.odabran ? `${nazivPosrednika(sve)}. ${tr(OKOLINE[sve.odabran.okolina])}.` : tr("Posrednik nije odabran, pa Aldo račune tvrtkama ne šalje kao eRačune.")}</p>
          {mijenja && <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => { await posalji(`${x.api}/posrednik`, { vrsta: odabrana, okolina, pristup: Object.fromEntries(m.polja.map(({ ime }) => [ime, f[ime] ?? ""])) }); gotovo(); }); }}>
            <p className="mut">{tr("Ugovor s posrednikom sklapate sami, a on vam daje podatke za pristup. Ostaju na računalu na kojem Aldo radi.")}</p>
            <div className="two">
              <Izbor naziv={tr("Posrednik")} vrijednost={odabrana} promijeni={odaberi} mogucnosti={sve.moguci.map((y) => ({ id: y.vrsta, naziv: y.naziv }))} />
              <Izbor naziv={tr("Okolina")} vrijednost={okolina} promijeni={(v) => promijeni(v as Okolina)} mogucnosti={Object.entries(OKOLINE).map(([id, n]) => ({ id, naziv: tr(n) }))} />
              {m.polja.map((y) => <Polje key={odabrana + y.ime} naziv={tr(y.naziv)} name={y.ime} type={y.tajno ? "password" : "text"} autoComplete="off" required={!y.neobvezno} maxLength={500} />)}
            </div>
            {okolina === "test" && <p className="pitanje">{tr("Računi iz testne okoline pravno ne vrijede, ali se knjiže i troše brojeve, pa za probu napravite zasebnog klijenta.")}</p>}
            <Greska>{s.greska}</Greska>
            <div className="act"><button className="go" disabled={s.zauzet}>{s.zauzet ? tr("Provjeravam prijavu") : tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} />
              {sve.odabran && (uklanja ? <button type="button" className="lnk" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/posrednik/ukloni`); gotovo(); })}>{tr("Potvrdi, novi se računi neće slati")}</button>
                : <Radnja ikona="prekini" naziv={tr("Ukloni posrednika")} onClick={() => potvrdi(true)} />)}</div>
          </form>}
        </>;
      }}</Ucitano>
    </section>
  );
}
