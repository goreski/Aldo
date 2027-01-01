import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { Dopuna } from "../../src/dopune.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { EkranNastanka, GlavnaKnjiga as Knjiga, Konto, OtvorenaStavka, Partner, Prijedlog, Proknjizeno, Razdoblje, RedBilance, RedKartice, Stanje, Temeljnica } from "../../src/knjige.ts";
import type { PrijedlogTemeljnice } from "../../src/paket.ts";
import type { Postavke } from "../../src/racuni.ts";
import { ZADANA_ZAKLJUCKA, zadanaKonta } from "../../src/zadanaKonta.ts";
import { NACINI_ISPRAVKA, type NacinIspravka, skupinePartnera } from "../../src/saldakonti.ts";
import type { Tvrtka } from "../../src/ured.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Ispis } from "./Ispis.tsx";
import { Izvornik } from "./Dokumenti.tsx";
import { ImaDokument, OdabraneDatoteke, PrilozeniDokumenti, PriloziTemeljnice, spremiDatoteke } from "./Prilozi.tsx";
import { Greska, Iznos, OdDo, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { ponudiKonta, Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, kada, odgovara } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { useIspisuje } from "./uIspisu.ts";
import { tr, trPoruka } from "./jezik.ts";
import { usePamti, vratiSeNa, zamijeni } from "./povratak.ts";
import { PartnerObrazac } from "./Partneri.tsx";
import { nakonKlika } from "./redoslijed.ts";
import { poDatumu, Stupac, useRedoslijed } from "./Stupac.tsx";

export interface Kontekst {
  tvrtka: Tvrtka;
  api: string;
  konta: Konto[];
  stanje: Stanje;
  osvjezi: () => void;
  razdoblje: Razdoblje;
  promijeniRazdoblje: (r: Razdoblje) => void;
}
interface X { x: Kontekst }

export const uIzbor = (k: Konto[]) => k.map((x) => ({ id: x.broj, naziv: `${x.broj} ${x.naziv}` }));
export const uobicajena = <K extends string>(x: Kontekst, popis: Parameters<typeof zadanaKonta<K>>[1]) => (x.tvrtka.vrsta === "proracunski" ? {} as Partial<Record<K, string>> : zadanaKonta(x.konta, popis));
export const OUobicajenima = ({ x, nova }: X & { nova: boolean }) => !x.konta.length
  ? <p className="pitanje"><a href={`#/t/${x.tvrtka.id}/konta`}>{tr("Prvo unesite kontni plan")}</a></p>
  : nova && x.tvrtka.vrsta !== "proracunski" ? <p className="mut">{tr("Ponuđena su uobičajena konta. Promijenite ona koja kod vas nisu takva.")}</p> : null;
export const Razdoblja = ({ x }: X) => <OdDo r={x.razdoblje} promijeni={x.promijeniRazdoblje} prvi={x.stanje.prviDatum} />;

export function BrutoBilanca({ x }: X) {
  const p = usePodaci<RedBilance[]>(`${x.api}/bruto-bilanca${upit({ ...x.razdoblje })}`);
  const zbroj = (r: RedBilance[], k: "pocetni" | "duguje" | "potrazuje" | "saldo") => r.reduce((a, z) => a + z[k], 0);
  const poredak = useRedoslijed(({ konto, pocetni, duguje, potrazuje, saldo }: RedBilance) => ({ konto, pocetni, duguje, potrazuje, saldo }), "konto");
  return (
    <>
      <div className="bar"><h1>{tr("Bruto bilanca")}</h1><Ispis x={x} /></div>
      <Razdoblja x={x} />
      <Ucitano p={p}>{(r) => !r.length ? <Prazno x={x} /> : (
        <table className="stack">
          <thead><tr><Stupac r={poredak} po="konto">{tr("Konto")}</Stupac><Stupac r={poredak} po="pocetni" n>{tr("Početno stanje")}</Stupac><Stupac r={poredak} po="duguje" n>{tr("Duguje")}</Stupac><Stupac r={poredak} po="potrazuje" n>{tr("Potražuje")}</Stupac><Stupac r={poredak} po="saldo" n>{tr("Saldo")}</Stupac></tr></thead>
          <tbody>{poredak.slozi(r).map((z) => (
            <tr key={z.konto}>
              <td data-l={tr("Konto")}><a href={`#/t/${x.tvrtka.id}/kartica/${z.konto}`}>{z.konto} {z.naziv}</a></td>
              <Iznos oznaka={tr("Početno")} c={z.pocetni} /><Iznos oznaka={tr("Duguje")} c={z.duguje} /><Iznos oznaka={tr("Potražuje")} c={z.potrazuje} /><Iznos oznaka={tr("Saldo")} c={z.saldo} nula />
            </tr>))}
          </tbody>
          <tfoot><tr><td data-l="">{tr("Ukupno")}</td><Iznos oznaka={tr("Početno")} c={zbroj(r, "pocetni")} nula /><Iznos oznaka={tr("Duguje")} c={zbroj(r, "duguje")} nula /><Iznos oznaka={tr("Potražuje")} c={zbroj(r, "potrazuje")} nula /><Iznos oznaka={tr("Saldo")} c={zbroj(r, "saldo")} nula /></tr></tfoot>
        </table>
      )}</Ucitano>
    </>
  );
}

function Prazno({ x }: X) {
  if (x.stanje.prviDatum) return <p className="mut">{tr("U ovom razdoblju nema knjiženja.")}</p>;
  if (x.tvrtka.razina !== "knjizi") return <p className="mut">{tr("U ovoj tvrtki još nema knjiženja.")}</p>;
  return <p className="mut">{tr("Još nema knjiženja.")} {x.konta.length
    ? <a href={`#/t/${x.tvrtka.id}/nova`}>{tr("Unesite prvu temeljnicu")}</a>
    : <a href={`#/t/${x.tvrtka.id}/konta`}>{tr("Prvo unesite kontni plan")}</a>}</p>;
}

export function Kartica({ x, konto }: X & { konto: string }) {
  const p = usePodaci<{ pocetni: number; redovi: RedKartice[] }>(konto ? `${x.api}/kartica${upit({ ...x.razdoblje, konto })}` : null, konto);
  const naziv = x.konta.find((k) => k.broj === konto)?.naziv, poredak = useRedoslijed(poDatumu, "datum");
  return (
    <>
      <div className="bar"><h1>{tr("Kartica konta")}<span className="samo-ispis"> {konto} {naziv}</span></h1>{konto && <Ispis x={x} />}</div>
      <div className="siroko bez-ispisa"><Izbor naziv={tr("Konto")} mogucnosti={uIzbor(x.konta)} vrijednost={konto} promijeni={(k) => { location.hash = `#/t/${x.tvrtka.id}/kartica/${k}`; }} /></div>
      <Razdoblja x={x} />
      {!konto ? <p className="mut">{tr("Odaberite konto da vidite njegova knjiženja.")}</p> : (
        <Ucitano p={p}>{(k) => {
          const pocetno = <tr><td data-l={tr("Datum")}>{datum(x.razdoblje.od)}</td><td /><td data-l={tr("Opis")}>{tr("Početno stanje")}</td><td /><td /><Iznos oznaka={tr("Saldo")} c={k.pocetni} nula /></tr>;
          return (
          <table className="stack">
            <thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><th>{tr("Temeljnica")}</th><th>{tr("Opis")}</th><th className="n">{tr("Duguje")}</th><th className="n">{tr("Potražuje")}</th><th className="n">{tr("Saldo")}</th></tr></thead>
            <tbody>
              {!poredak.silazno && pocetno}
              {poredak.slozi(k.redovi).map((r, i) => (
                <tr key={i}>
                  <td data-l={tr("Datum")}>{datum(r.datum)}</td><BrojTemeljnice x={x} r={r} /><td data-l={tr("Opis")}>{r.opis}</td>
                  <Iznos oznaka={tr("Duguje")} c={r.duguje} /><Iznos oznaka={tr("Potražuje")} c={r.potrazuje} /><Iznos oznaka={tr("Saldo")} c={r.saldo} nula />
                </tr>))}
              {poredak.silazno && pocetno}
            </tbody>
          </table>);
        }}</Ucitano>
      )}
    </>
  );
}

const BrojTemeljnice = ({ x, r }: X & { r: Pick<RedKartice, "temeljnicaId" | "broj" | "datum"> }) => <td data-l={tr("Temeljnica")}><a href={`#/t/${x.tvrtka.id}/temeljnice/${r.temeljnicaId}`}>{r.broj}/{r.datum.slice(0, 4)}</a></td>;

const DIO_KNJIGE = 1000;

export function GlavnaKnjiga({ x }: X) {
  const [poKontima, prebaci] = usePamti("poKontima", false), [upisano, upisi] = usePamti("konto", ""), [unos, otvori] = useState(false), [verzija, osvjezi] = useState(0), [nove, zapamti] = usePamti<string[]>("nove", []), [red, poredaj] = usePamti("redoslijed", "-datum");
  const konto = /^\d{1,8}$/.test(upisano.trim()) ? upisano.trim() : "", smije = x.tvrtka.razina === "knjizi" && x.konta.length > 0;
  const proknjizeno = (t: Proknjizeno, datum: string) => {
    zapamti((n) => [...n, t.id]);
    upisi("");
    poredaj("-datum");
    const { od, do: kraj } = x.razdoblje;
    if (datum < od || datum > kraj) x.promijeniRazdoblje({ od: datum < od ? datum : od, do: datum > kraj ? datum : kraj });
    osvjezi((n) => n + 1);
  };
  const prikaz = { x, konto, verzija, nove }, unosGore = poKontima || red !== "datum";
  const popis = <Fragment key="popis">{poKontima ? <PoKontima key={konto} {...prikaz} /> : <PoDatumu key={konto} {...prikaz} red={red} poredaj={poredaj} />}</Fragment>;
  const obrazac = <Fragment key="unos">{smije && unos && <section className={`bez-ispisa unos-knjizenja ${unosGore ? "iznad" : ""}`}><UnosTemeljnice x={x} proknjizeno={proknjizeno} zatvori={() => otvori(false)} /></section>}</Fragment>;
  return (
    <>
      <div className="bar"><h1>{tr("Glavna knjiga")}<span className="samo-ispis"> {poKontima ? "po kontima" : "po datumu"}</span></h1>
        <div className="act bez-ispisa">
          <div className="trazi"><Upis skriNaziv naziv={tr("Konto počinje s")} placeholder={tr("Konto počinje s")} inputMode="numeric" ponuda={ponudiKonta(x.konta)} value={upisano} onChange={(e) => upisi(e.target.value)} /></div>
          {smije && !unos && <Radnja ikona="nova" className="go nova" naziv={tr("Novo knjiženje")} onClick={() => otvori(true)} />}
          <Ispis x={x} />
        </div></div>
      <div className="seg bez-ispisa prikazi" role="group" aria-label={tr("Prikaz")}>{[false, true].map((k) => <button key={String(k)} type="button" aria-pressed={poKontima === k} onClick={() => prebaci(k)}>{k ? tr("Po kontima") : tr("Po datumu")}</button>)}</div>
      <Razdoblja x={x} />
      {unosGore ? [obrazac, popis] : [popis, obrazac]}
    </>
  );
}
interface PrikazKnjige extends X { konto: string; verzija: number; nove: string[] }

function useKnjiga<T>(put: string, verzija: number) {
  const p = usePodaci<T>(put), prva = useRef(verzija);
  useEffect(() => { if (verzija !== prva.current) { prva.current = verzija; p.osvjezi(); } }, [verzija]);
  return p;
}

function PoDatumu({ x, konto, verzija, nove, red, poredaj }: PrikazKnjige & { red: string; poredaj: (r: string) => void }) {
  const [koliko, jos] = usePamti("poDatumu", DIO_KNJIGE / 2), nazivi = useMemo(() => new Map(x.konta.map((k) => [k.broj, k.naziv])), [x.konta]);
  const p = useKnjiga<{ brojTemeljnica: number; duguje: number; potrazuje: number; temeljnice: Temeljnica[] }>(`${x.api}/temeljnice${upit({ ...x.razdoblje, koliko, ...(konto && { konto }), ...(red === "datum" && { redoslijed: "uzlazno" }) })}`, verzija);
  const jeUzlazno = red === "datum", okreni = useIspisuje() && !jeUzlazno;
  return (
    <Ucitano p={p}>{({ brojTemeljnica: ukupno, duguje, potrazuje, temeljnice }) => !ukupno ? (konto ? <p className="mut">{tr("U ovom razdoblju nema knjiženja.")}</p> : <Prazno x={x} />) : (
      <>
        <table className="stack knjiga po-datumu">
          <thead><tr><Stupac r={{ red, klik: () => poredaj(jeUzlazno ? "-datum" : "datum") }} po="datum">{tr("Datum")}</Stupac><th>{tr("Temeljnica")}</th><th>{tr("Opis")}</th><th>{tr("Konto")}</th><th className="n">{tr("Duguje")}</th><th className="n">{tr("Potražuje")}</th></tr></thead>
          {(okreni ? temeljnice.toReversed() : temeljnice).map((t) => (
            <tbody key={t.id} id={`t-${t.id}`} className={nove.includes(t.id) ? "novo" : undefined}>
              {t.stavke.filter((s) => s.konto.startsWith(konto)).map((s, i) => (
                <tr key={i}>
                  {i ? <><td /><td /><td /></> : <><td data-l={tr("Datum")}>{datum(t.datum)}</td><BrojTemeljnice x={x} r={{ ...t, temeljnicaId: t.id }} />
                    <td data-l={tr("Opis")}>{t.opis}{!t.opis.includes(t.isprava) && `, ${t.isprava}`}{t.storniranaS && <small>{tr("Stornirana temeljnicom")} {t.storniranaS}</small>}{t.ispravci.length > 0 && <small>{tr("Iznosi su ispravljeni")}</small>}</td></>}
                  <td data-l={tr("Konto")}><a href={`#/t/${x.tvrtka.id}/kartica/${s.konto}`}>{s.konto} {nazivi.get(s.konto)}</a></td>
                  <Iznos oznaka={tr("Duguje")} c={s.duguje ?? 0} /><Iznos oznaka={tr("Potražuje")} c={s.potrazuje ?? 0} />
                </tr>))}
            </tbody>))}
          <tfoot><tr><td data-l="" colSpan={4}>{tr("Promet razdoblja")}</td><Iznos oznaka={tr("Duguje")} c={duguje} nula /><Iznos oznaka={tr("Potražuje")} c={potrazuje} nula /></tr></tfoot>
        </table>
        {ukupno > temeljnice.length && <div className="dno"><Radnja ikona="vise" className="blago bez-ispisa" naziv={tr("Prikaži još")} disabled={koliko >= 20_000} onClick={() => jos(Math.min(20_000, koliko * 3))} /><span className="mut">{jeUzlazno ? tr`Prikazano je prvih ${temeljnice.length} od ${ukupno} temeljnica. Ispisuje se ono što je prikazano.` : tr`Prikazano je zadnjih ${temeljnice.length} od ${ukupno} temeljnica. Ispisuje se ono što je prikazano.`}</span></div>}
      </>
    )}</Ucitano>
  );
}

function PoKontima({ x, konto, verzija }: PrikazKnjige) {
  const [koliko, jos] = usePamti("poKontimaKoliko", DIO_KNJIGE), zbroj = (k: Knjiga["konta"], s: "duguje" | "potrazuje") => k.reduce((a, y) => a + y[s], 0), poredak = useRedoslijed(poDatumu, "datum", "redoslijedKontima", "-datum"), silazno = !useIspisuje() && poredak.silazno;
  const p = useKnjiga<Knjiga>(`${x.api}/glavna-knjiga${upit({ ...x.razdoblje, koliko, ...(konto && { konto }) })}`, verzija);
  return (
    <Ucitano p={p}>{({ konta, sljedeci }) => !konta.length ? (konto ? <p className="mut">{tr("U ovom razdoblju nema knjiženja.")}</p> : <Prazno x={x} />) : (
      <>
        <table className="stack knjiga">
          <thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><th>{tr("Temeljnica")}</th><th>{tr("Opis")}</th><th className="n">{tr("Duguje")}</th><th className="n">{tr("Potražuje")}</th><th className="n">{tr("Saldo")}</th></tr></thead>
          {konta.map((k) => {
            const pocetno = k.pocetni !== 0 && <tr><td data-l={tr("Datum")}>{datum(x.razdoblje.od)}</td><td /><td data-l={tr("Opis")}>{tr("Početno stanje")}</td><td /><td /><Iznos oznaka={tr("Saldo")} c={k.pocetni} nula /></tr>;
            return (
            <tbody key={k.konto}>
              <tr className="konto"><td colSpan={6}><a href={`#/t/${x.tvrtka.id}/kartica/${k.konto}`}>{k.konto} {k.naziv}</a></td></tr>
              {!silazno && pocetno}
              {(silazno ? k.redovi.toReversed() : k.redovi).map((r, i) => (
                <tr key={i}><td data-l={tr("Datum")}>{datum(r.datum)}</td><BrojTemeljnice x={x} r={r} /><td data-l={tr("Opis")}>{r.opis}{!r.opis.includes(r.isprava) && <small>{r.isprava}</small>}</td>
                  <Iznos oznaka={tr("Duguje")} c={r.duguje} /><Iznos oznaka={tr("Potražuje")} c={r.potrazuje} /><Iznos oznaka={tr("Saldo")} c={r.saldo} nula /></tr>))}
              {silazno && pocetno}
              <tr className="zb"><td data-l="" colSpan={3}>{tr`Ukupno ${k.konto}`}</td><Iznos oznaka={tr("Duguje")} c={k.duguje} nula /><Iznos oznaka={tr("Potražuje")} c={k.potrazuje} nula /><Iznos oznaka={tr("Saldo")} c={k.saldo} nula /></tr>
            </tbody>);
          })}
          {!sljedeci && <tfoot><tr><td data-l="" colSpan={3}>{tr("Promet razdoblja")}</td><Iznos oznaka={tr("Duguje")} c={zbroj(konta, "duguje")} nula /><Iznos oznaka={tr("Potražuje")} c={zbroj(konta, "potrazuje")} nula /><td /></tr></tfoot>}
        </table>
        {sljedeci && <div className="dno"><Radnja ikona="vise" className="blago bez-ispisa" naziv={tr("Prikaži još")} onClick={() => jos(Math.min(20_000, koliko * 3))} disabled={koliko >= 20_000} /><span className="mut">{tr`Prikazano je do konta ${konta.at(-1)!.konto}. Ispisuje se ono što je prikazano.`}</span></div>}
      </>
    )}</Ucitano>
  );
}

const NASTALA: Record<EkranNastanka, { naziv: string; stornoOvdje: boolean }> = {
  izlazni: { naziv: tr("Račun kupcu"), stornoOvdje: false }, ulazni: { naziv: tr("Račun dobavljača"), stornoOvdje: true }, pdv: { naziv: tr("Prijava PDV-a"), stornoOvdje: false },
  izvodi: { naziv: tr("Izvod banke"), stornoOvdje: false }, blagajna: { naziv: tr("Blagajnički nalog"), stornoOvdje: false }, imovina: { naziv: tr("Dugotrajna imovina"), stornoOvdje: true },
  place: { naziv: tr("Obračun plaće"), stornoOvdje: true }, isplate: { naziv: tr("Isplata dobiti ili honorara"), stornoOvdje: true }, skladiste: { naziv: tr("Dokument skladišta"), stornoOvdje: false }, putni: { naziv: tr("Putni nalog"), stornoOvdje: true },
};
const NAJVISE_REDOVA = 300;
const ispravljiva = (x: Kontekst, t: Temeljnica) => x.tvrtka.razina === "knjizi" && !t.storno && !t.storniranaS && !t.nastala && t.stavke.length <= NAJVISE_REDOVA;
const putIspravka = (x: Kontekst, t: Temeljnica) => `#/t/${x.tvrtka.id}/nova/ispravak:${t.id}`;

export function EkranTemeljnice({ x, id }: X & { id: string }) {
  const p = usePodaci<Temeljnica>(`${x.api}/temeljnice/${id}`), nazivi = useMemo(() => new Map(x.konta.map((k) => [k.broj, k.naziv])), [x.konta]);
  return (
    <>
      <Ucitano p={p}>{(t) => (
        <>
          <div className="bar"><h1>{tr("Temeljnica")} {t.broj}/{t.godina}</h1><Ispis x={x} /></div>
          <p className="razmak">{t.opis}{!t.opis.includes(t.isprava) && `, ${t.isprava}`}{t.storniranaS && <span className="mut"> {tr("Stornirana temeljnicom")} {t.storniranaS}</span>}<br />
            {t.datumDokumenta && <>{tr("Datum dokumenta")}: {datum(t.datumDokumenta)}. </>}{tr("Datum knjiženja")}: {datum(t.datum)}.</p>
          <Detalj t={t} x={x} nazivi={nazivi} promjena={() => { p.osvjezi(); x.osvjezi(); }} />
        </>)}</Ucitano>
    </>
  );
}

const STRANICA = 50;

export function Temeljnice({ x }: X) {
  const [koliko, jos] = usePamti("koliko", STRANICA), [red, poredaj] = usePamti("redoslijed", "-datum"), jeUzlazno = red === "datum";
  const p = usePodaci<{ brojTemeljnica: number; temeljnice: Temeljnica[] }>(`${x.api}/temeljnice${upit({ ...x.razdoblje, koliko: Math.min(koliko, 200), preskoci: Math.max(0, koliko - 200), ...(jeUzlazno && { redoslijed: "uzlazno" }) })}`);
  const nazivi = useMemo(() => new Map(x.konta.map((k) => [k.broj, k.naziv])), [x.konta]);
  const [otvorena, otvori] = usePamti<string | null>("otvorena", null), smije = x.tvrtka.razina === "knjizi";
  return (
    <>
      <div className="bar"><h1>{tr("Temeljnice")}</h1>{x.tvrtka.razina === "knjizi" && <Veza ikona="nova" className="go" naziv={tr("Nova temeljnica")} href={`#/t/${x.tvrtka.id}/nova`} />}</div>
      <OdDo r={x.razdoblje} promijeni={(r) => { jos(STRANICA); x.promijeniRazdoblje(r); }} prvi={x.stanje.prviDatum} />
      <Ucitano p={p}>{({ brojTemeljnica: ukupno, temeljnice }) => !ukupno ? <Prazno x={x} /> : (
        <>
          <table className="stack temeljnice">
            <thead><tr><th>{tr("Broj")}</th><Stupac r={{ red, klik: (po) => { jos(STRANICA); poredaj(nakonKlika(red, po)); } }} po="datum">{tr("Datum knjiženja")}</Stupac><th>{tr("Datum dokumenta")}</th><th>{tr("Opis")}</th><th>{tr("Isprava")}</th><th className="n">{tr("Iznos")}</th>{smije && <th />}</tr></thead>
            <tbody>{temeljnice.map((t) => (
              <Fragment key={t.id}>
                <tr>
                  <td data-l={tr("Broj")}><button type="button" className="lnk" aria-expanded={otvorena === t.id} onClick={() => otvori(otvorena === t.id ? null : t.id)}>{t.broj}/{t.godina}</button></td>
                  <td data-l={tr("Datum knjiženja")}>{datum(t.datum)}</td>
                  <td data-l={tr("Datum dokumenta")}>{t.datumDokumenta && datum(t.datumDokumenta)}</td>
                  <td data-l={tr("Opis")}>{t.opis}{t.storniranaS && <small>{tr("Stornirana temeljnicom")} {t.storniranaS}</small>}{t.ispravci.length > 0 && <small>{tr("Iznosi su ispravljeni")}</small>}</td>
                  <td data-l={tr("Isprava")}>{t.isprava}<ImaDokument t={t} /></td>
                  <Iznos oznaka={tr("Iznos")} c={t.stavke.reduce((a, s) => a + s.duguje, 0)} nula />
                  {smije && <td className="radnje-retka">{ispravljiva(x, t) && <Radnja ikona="ispravi" naziv={tr("Ispravi")} className="uzrub" onClick={() => { location.hash = putIspravka(x, t); }} />}</td>}
                </tr>
                {otvorena === t.id && <tr className="detalj"><td colSpan={smije ? 7 : 6}><Detalj t={t} x={x} nazivi={nazivi} promjena={() => { p.osvjezi(); x.osvjezi(); }} /></td></tr>}
              </Fragment>))}
            </tbody>
          </table>
          <div className="dno">
            <span className="mut">{ukupno <= koliko && koliko <= 200 ? tr`Ukupno ${ukupno}` : tr`Prikazano ${Math.max(0, koliko - 200) + 1} do ${Math.min(koliko, ukupno)} od ${ukupno}`}</span>
            {koliko > 200 && <Radnja ikona="prije" naziv={jeUzlazno ? tr("Starije") : tr("Novije")} onClick={() => jos(koliko - 200 < STRANICA ? STRANICA : koliko - 200)} />}
            {ukupno > koliko && <Radnja ikona="poslije" naziv={jeUzlazno ? tr("Novije") : tr("Starije")} onClick={() => jos(koliko + (koliko < 200 ? STRANICA : 200))} />}
          </div>
        </>
      )}</Ucitano>
    </>
  );
}

export const Stavke = ({ x, stavke, nazivi }: { x?: Kontekst; stavke: { konto: string; duguje?: number; potrazuje?: number; razlog?: string | null; partnerId?: string; partner?: string; veza?: string }[]; nazivi: Map<string, string> }) => (
  <table className="stack">
    <thead><tr><th>{tr("Konto")}</th><th className="n">{tr("Duguje")}</th><th className="n">{tr("Potražuje")}</th></tr></thead>
    <tbody>{stavke.map((s, i) => (
      <tr key={i}><td data-l={tr("Konto")}>{s.konto} {nazivi.get(s.konto)}{s.partner && <small>{x ? <a href={`#/t/${x.tvrtka.id}/partneri/${s.partnerId}`}>{s.partner}</a> : s.partner}{s.veza && tr`, račun ${s.veza}`}</small>}{s.razlog && <small>{tr(s.razlog)}</small>}</td><Iznos oznaka={tr("Duguje")} c={s.duguje ?? 0} /><Iznos oznaka={tr("Potražuje")} c={s.potrazuje ?? 0} /></tr>))}
    </tbody>
  </table>
);

export const sutra = (d: string) => new Date(Date.parse(d) + 86_400_000).toISOString().slice(0, 10);

function Detalj({ t, x, nazivi, promjena }: X & { t: Temeljnica; nazivi: Map<string, string>; promjena: () => void }) {
  const [storno, otvori] = useState(false), s = useSlanje(), z = x.stanje.zakljucenoDo;
  const zakljucena = z !== null && t.datum <= z, mijenja = x.tvrtka.razina === "knjizi" && !t.storno && !t.storniranaS;
  return (
    <div className="stackv">
      <Stavke x={x} stavke={t.stavke} nazivi={nazivi} />
      <p className="mut">{tr`Knjiženo ${kada(t.kada)}.`} {t.predlozio === t.odobrio ? tr`Unos i odobrenje: ${t.odobrio}.` : tr`Prijedlog: ${t.predlozio}. Odobrenje: ${t.odobrio}.`}
        {t.dokumentId && <> {tr("Izvor:")} <Izvornik x={x} id={t.dokumentId} naziv={t.dokument!} />{t.izvor && `, ${t.izvor}`}.</>}</p>
      {t.ispravci.map((i, n) => (
        <section key={n} className="stackv">
          <p>{tr`Iznose ispravio korisnik ${i.ispravio}, ${kada(i.kada)}. Razlog: ${i.razlog}`}</p>
          <table className="stack">
            <thead><tr><th>{tr("Konto")}</th><th className="n">{tr("Duguje prije")}</th><th className="n">{tr("Potražuje prije")}</th><th className="n">{tr("Duguje poslije")}</th><th className="n">{tr("Potražuje poslije")}</th></tr></thead>
            <tbody>{i.stavke.map((s, j) => <tr key={j}><td data-l={tr("Konto")}>{s.konto} {nazivi.get(s.konto)}</td><Iznos oznaka={tr("Duguje prije")} c={s.prijeDuguje} /><Iznos oznaka={tr("Potražuje prije")} c={s.prijePotrazuje} /><Iznos oznaka={tr("Duguje poslije")} c={s.duguje} /><Iznos oznaka={tr("Potražuje poslije")} c={s.potrazuje} /></tr>)}</tbody>
          </table>
        </section>))}
      <PriloziTemeljnice x={x} t={t} promjena={promjena} />
      {mijenja && t.nastala && <p>{NASTALA[t.nastala.ekran].stornoOvdje ? tr("Za ispravak je stornirajte, a ispravno unesite ovdje:") : tr("Ispravlja se ondje gdje je nastala:")} <a href={`#/t/${x.tvrtka.id}/${t.nastala.ekran}${t.nastala.id ? `/${t.nastala.id}` : ""}`}>{NASTALA[t.nastala.ekran].naziv}</a></p>}
      {mijenja && !storno && <div className="act">
        {ispravljiva(x, t) && <Veza ikona="ispravi" naziv={tr("Ispravi")} href={putIspravka(x, t)} />}
        {(!t.nastala || NASTALA[t.nastala.ekran].stornoOvdje) && <Radnja ikona="storno" naziv={tr("Storniraj")} onClick={() => otvori(true)} />}</div>}
      {storno && (
        <form className="stackv" onSubmit={(e) => { const p = polja(e); s.salji(async () => { await posalji(`${x.api}/temeljnice/${t.id}/storno`, p); otvori(false); promjena(); }); }}>
          <p>{tr("Nova temeljnica s negativnim iznosima poništit će ovu. Obje ostaju zapisane.")}{zakljucena && tr(" Razdoblje ove temeljnice je zaključeno, pa storno ide u otvoreno.")}</p>
          <div className="two">
            <Polje naziv={tr("Datum storna")} name="datum" type="date" min={z ? sutra(z) : undefined} defaultValue={zakljucena ? danas() : t.datum} required />
            <Polje naziv={tr("Razlog")} name="razlog" autoFocus required />
          </div>
          <Greska>{s.greska}</Greska>
          <div className="act"><button className="go" disabled={s.zauzet}>{tr("Proknjiži storno")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} /></div>
        </form>
      )}
    </div>
  );
}

interface Red { konto: string; duguje: string; potrazuje: string; partnerId: string; veza: string; datumRacuna: string; dospijece: string; prijenos?: boolean; izvorno?: Temeljnica["stavke"][number] }
const prazanRed = (): Red => ({ konto: "", duguje: "", potrazuje: "", partnerId: "", veza: "", datumRacuna: "", dospijece: "" });
const jePrazan = (r: Red) => !r.konto && !r.duguje.trim() && !r.potrazuje.trim();

export function NovaTemeljnica({ x, dio }: X & { dio?: string }) {
  const [vrsta, id, rb] = (dio ?? "").split(":"), izvorna = usePodaci<Temeljnica>(vrsta === "prijenos" || vrsta === "ispravak" ? `${x.api}/temeljnice/${id}` : null);
  if (!x.konta.length) return <><h1 className="razmak">{tr("Nova temeljnica")}</h1><Prazno x={x} /></>;
  if (vrsta !== "prijenos" && vrsta !== "ispravak") return <UnosTemeljnice x={x} />;
  return <Ucitano p={izvorna}>{(t) => {
    if (vrsta === "ispravak") return ispravljiva(x, t) ? <UnosTemeljnice x={x} pocetno={zaIspravak(t, x.stanje.zakljucenoDo)} ispravlja={t} /> : <><h1 className="razmak">{tr("Temeljnica")} {t.broj}/{t.godina}</h1><p>{tr("Ova se temeljnica ne može ispraviti ovdje.")} <a href={`#/t/${x.tvrtka.id}/temeljnice/${t.id}`}>{tr("Pogledaj temeljnicu")}</a></p></>;
    const s = t.stavke[Number(rb) - 1];
    if (!s) return <Greska>{tr("Temeljnica ne postoji")}</Greska>;
    const c = s.duguje - s.potrazuje, iznos = ispisi(Math.abs(c)), z = x.stanje.zakljucenoDo, partnerId = s.partnerId ?? "";
    const pocetno: Pocetno = {
      zaglavlje: { datum: z && t.datum <= z ? sutra(z) : t.datum, datumDokumenta: t.datumDokumenta ?? t.datum, isprava: t.isprava, opis: `Prijenos na partnera, ${t.opis}`.slice(0, 500) },
      redovi: [{ ...prazanRed(), konto: s.konto, [c > 0 ? "duguje" : "potrazuje"]: iznos, partnerId, datumRacuna: t.datumDokumenta ?? t.datum }, { ...prazanRed(), konto: s.konto, [c > 0 ? "potrazuje" : "duguje"]: iznos, partnerId, prijenos: true }],
    };
    return <UnosTemeljnice x={x} pocetno={pocetno} proknjizeno={() => vratiSeNa(`#/t/${x.tvrtka.id}/otvorene`)} />;
  }}</Ucitano>;
}
function zaIspravak(t: Temeljnica, zakljucenoDo: string | null): Pocetno {
  const redovi = t.stavke.map((s): Red => {
    const c = s.duguje || -s.potrazuje, strana = s.duguje > 0 || s.potrazuje < 0 ? "duguje" : "potrazuje";
    return { ...prazanRed(), konto: s.konto, [strana]: ispisi(Math.abs(c)), partnerId: s.partnerId ?? "", veza: !s.veza || s.veza === `Bez računa, ${t.isprava}` ? "" : s.veza, datumRacuna: s.datumRacuna ?? "", dospijece: s.dospijece ?? "", prijenos: !!s.partnerId && !s.veza, izvorno: s };
  });
  return { zaglavlje: { datum: zakljucenoDo && t.datum <= zakljucenoDo ? danas() : t.datum, datumDokumenta: t.datumDokumenta ?? t.datum, isprava: t.isprava, opis: t.opis }, redovi: [...redovi, prazanRed()] };
}
function bezTemeljnice(otvorene: OtvorenaStavka[], t: Temeljnica): OtvorenaStavka[] {
  const o = otvorene.map((y) => ({ ...y }));
  for (const s of t.stavke) {
    if (!s.partnerId || !s.veza) continue;
    const c = s.duguje - s.potrazuje, ima = o.find((y) => y.konto === s.konto && y.partnerId === s.partnerId && y.veza === s.veza);
    if (ima) ima.saldo -= c;
    else o.push({ konto: s.konto, partnerId: s.partnerId, partner: s.partner ?? "", veza: s.veza, datumRacuna: s.datumRacuna ?? null, dospijece: s.dospijece ?? null, saldo: -c });
  }
  return o.filter((y) => y.saldo);
}

interface PocetnaStavka { konto?: string; duguje?: number; potrazuje?: number; partnerId?: string; partnerNaziv?: string; veza?: string; datumRacuna?: string; dospijece?: string }
export function DopunaTemeljnice({ x, d, gotovo }: X & { d: Dopuna; gotovo: () => Promise<void> }) {
  const p = d.podaci as { datum?: string; datumDokumenta?: string; isprava?: string; opis?: string; prilozi?: string[]; stavke?: PocetnaStavka[] }, c = (n?: number) => (n ? ispisi(n) : "");
  const nepoznati = [...new Set((p.stavke ?? []).flatMap((s) => (s.partnerNaziv && !s.partnerId ? [s.partnerNaziv] : [])))];
  const redovi = (p.stavke ?? []).map((s): Red => ({ ...prazanRed(), konto: s.konto ?? "", duguje: c(s.duguje), potrazuje: c(s.potrazuje), partnerId: s.partnerId ?? "", veza: s.veza ?? "", datumRacuna: s.datumRacuna ?? "", dospijece: s.dospijece ?? "" }));
  return <>{nepoznati.length > 0 && <p className="mut">{tr`Nije među partnerima: ${nepoznati.join(", ")}.`}</p>}
    <UnosTemeljnice x={x} pocetno={{ zaglavlje: { datum: p.datum ?? "", datumDokumenta: p.datumDokumenta ?? p.datum ?? "", isprava: p.isprava ?? "", opis: p.opis ?? "" }, redovi: [...redovi, prazanRed(), ...(redovi.length ? [] : [prazanRed()])] }} dokumentId={d.dokumentId ?? undefined} prilozeno={p.prilozi} dopuna proknjizeno={() => { void gotovo(); }} /></>;
}
export function IzmjenaPrijedloga({ x, put, minus, odustani, spremljeno }: X & { put: string; minus: boolean; odustani: () => void; spremljeno: () => void }) {
  return <Ucitano p={usePodaci<ZaIzmjenu>(put)}>{({ temeljnica: { stavke, datum, datumDokumenta = minus ? "" : datum, isprava, opis }, konta, partneri }) => {
    const c = (n?: number) => (n ? ispisi(n) : "");
    const redovi = stavke.map(({ partner, duguje, potrazuje, ...s }): Red => ({
      konto: s.konto, duguje: c(duguje), potrazuje: c(potrazuje), partnerId: partner ?? "", veza: s.veza ?? "", datumRacuna: s.datumRacuna ?? "", dospijece: s.dospijece ?? "",
      izvorno: { ...s, razlog: s.razlog ?? null, duguje: duguje ?? 0, potrazuje: potrazuje ?? 0, partnerId: partner },
    }));
    return <UnosTemeljnice x={{ ...x, konta: [...x.konta, ...konta] }} pocetno={{ zaglavlje: { datum, datumDokumenta, isprava, opis }, redovi: [...redovi, prazanRed()] }} prijedlog={{ put, minus, partneri, odustani, spremljeno }} />;
  }}</Ucitano>;
}
interface NoviPartneri { id: string; naziv: string; oib?: string }
interface ZaIzmjenu { temeljnica: PrijedlogTemeljnice; konta: Konto[]; partneri: NoviPartneri[] }
interface Pocetno { zaglavlje: { datum: string; datumDokumenta: string; isprava: string; opis: string }; redovi: Red[] }

function UnosTemeljnice({ x, pocetno, ispravlja, prijedlog, dokumentId, prilozeno, dopuna, proknjizeno, zatvori }: X & { pocetno?: Pocetno; ispravlja?: Temeljnica; prijedlog?: { put: string; minus: boolean; partneri: NoviPartneri[]; odustani: () => void; spremljeno: () => void }; dokumentId?: string; prilozeno?: string[]; dopuna?: boolean; proknjizeno?: (t: Proknjizeno, datum: string) => void; zatvori?: () => void }) {
  const [zaglavlje, postaviZaglavlje] = useState(pocetno?.zaglavlje ?? { datum: danas(), datumDokumenta: danas(), isprava: "", opis: "" });
  const [prati, postaviPrati] = useState(zaglavlje.datum === zaglavlje.datumDokumenta), najranije = x.stanje.zakljucenoDo ? sutra(x.stanje.zakljucenoDo) : undefined;
  const [redovi, postavi] = useState<Red[]>(pocetno?.redovi ?? [prazanRed(), prazanRed()]);
  const [razlog, postaviRazlog] = useState("Ispravak"), [datoteke, prilozi] = useState<File[]>([]), [zadnja, zapamti] = useState<Proknjizeno | null>(null), s = useSlanje(), okvir = useRef<HTMLFormElement>(null), isprava = () => okvir.current?.querySelector<HTMLInputElement>("[name=isprava]")?.focus({ preventScroll: true });
  const [nacin, postaviNacin] = useState<NacinIspravka>("storno"), nacini = usePodaci<{ zaprekaIznosa: string | null }>(ispravlja ? `${x.api}/temeljnice/${ispravlja.id}/ispravak` : null), samoIznosi = nacin === "iznosi";
  const odaberiNacin = (n: NacinIspravka) => {
    postaviNacin(n);
    if (n !== "iznosi" || !pocetno) return;
    postaviZaglavlje(pocetno.zaglavlje);
    postavi((stari) => pocetno.redovi.filter((r) => !jePrazan(r)).map((r) => { const s = stari.find((y) => y.izvorno === r.izvorno); return s ? { ...r, duguje: s.duguje, potrazuje: s.potrazuje } : r; }));
  };
  useEffect(() => { if (zatvori) { okvir.current?.scrollIntoView({ block: "center" }); isprava(); } }, []);

  const promijeni = (i: number, d: Partial<Red>) => postavi((stari) => {
    const n = stari.map((r, j) => (j === i ? { ...r, ...d } : r));
    return samoIznosi || jePrazan(n[n.length - 1]!) ? n : [...n, prazanRed()];
  });
  const cita = (t: string) => procitaj(t, 2, prijedlog?.minus);
  const puni = redovi.filter((r) => samoIznosi || !jePrazan(r));
  const skupine = skupinePartnera(usePodaci<Postavke | null>(x.tvrtka.nedostupni.includes("partneri") ? null : `${x.api}/postavke`).podaci);
  const uzPartnera = (r: Red) => skupine.includes(r.konto.slice(0, 2)), treba = redovi.some(uzPartnera);
  const partneri = usePodaci<Partner[]>(treba ? `${x.api}/partneri` : null), sveOtvorene = usePodaci<OtvorenaStavka[]>(treba ? `${x.api}/otvorene-stavke${upit({ naDan: "9999-12-31" })}` : null);
  const otvorene = useMemo(() => (ispravlja && sveOtvorene.podaci ? bezTemeljnice(sveOtvorene.podaci, ispravlja) : sveOtvorene.podaci), [sveOtvorene.podaci, ispravlja]);
  const izvorni = ({ izvorno: i, konto }: Red) => (i?.partnerId && i.konto === konto ? { partnerId: i.partnerId, veza: i.veza ?? null, datumRacuna: i.datumRacuna, dospijece: i.dospijece } : {});
  const saldakonti = (r: Red) => samoIznosi && r.izvorno ? { partnerId: r.izvorno.partnerId, veza: r.izvorno.veza, datumRacuna: r.izvorno.datumRacuna, dospijece: r.izvorno.dospijece } : !uzPartnera(r) ? izvorni(r) : !r.partnerId ? {} : r.prijenos ? { partnerId: r.partnerId, veza: null }
    : { partnerId: r.partnerId, veza: r.veza.trim() || undefined, ...(r.veza.trim() && !nadjiRacun(otvorene, r) && { datumRacuna: r.datumRacuna || zaglavlje.datumDokumenta || zaglavlje.datum, dospijece: r.dospijece || undefined }) };
  const iznosi = puni.map((r) => [cita(r.duguje), cita(r.potrazuje)] as const);
  const duguje = iznosi.reduce((a, [d]) => a + (d ?? 0), 0), potrazuje = iznosi.reduce((a, [, p]) => a + (p ?? 0), 0), razlika = duguje - potrazuje;
  const promijenjeno = JSON.stringify([zaglavlje, puni]) !== JSON.stringify([pocetno?.zaglavlje, pocetno?.redovi.filter((r) => !jePrazan(r))]);
  const smeta = iznosi.some(([d, p]) => d === null || p === null) ? tr("Iznos upišite kao 1.234,56.")
    : puni.some((r) => !r.konto) ? tr("Odaberite konto u svakom redu.")
    : iznosi.some(([d, p]) => !d === !p) ? tr("Svaki red mora imati iznos na jednoj strani, duguje ili potražuje.")
    : puni.length < 2 ? tr("Temeljnica mora imati barem dva reda.")
    : razlika ? tr`Duguje i potražuje razlikuju se za ${ispisi(Math.abs(razlika))}.` : (ispravlja || prijedlog) && !promijenjeno ? tr("Promijenite ono što je pogrešno.") : null;
  const potreban = (r: Red, i: number) => !jePrazan(r) || (puni.length < 2 && i < 2);
  const izravnaj = () => {
    const i = redovi.findIndex((r) => !r.duguje.trim() && !r.potrazuje.trim());
    promijeni(i, razlika > 0 ? { potrazuje: ispisi(razlika) } : { duguje: ispisi(-razlika) });
  };

  return (
    <form ref={okvir} onSubmit={(e) => {
      e.preventDefault();
      s.salji(async () => {
        if (smeta) throw new Error(smeta);
        if (prijedlog) {
          await posalji(prijedlog.put, { ...zaglavlje, datumDokumenta: zaglavlje.datumDokumenta || undefined, stavke: puni.map((r, i) => {
            const { partnerId: partner, veza, ...ostalo } = { partnerId: undefined, veza: undefined, ...saldakonti(r) };
            return { konto: r.konto, razlog: (r.izvorno?.konto === r.konto && r.izvorno.razlog) || undefined, duguje: iznosi[i]![0] || undefined, potrazuje: iznosi[i]![1] || undefined, partner, veza: veza ?? undefined, ...ostalo };
          }) });
          prijedlog.spremljeno();
          return;
        }
        const t = await posalji<Proknjizeno>(ispravlja ? `${x.api}/temeljnice/${ispravlja.id}/ispravak` : `${x.api}/temeljnice`, {
          ...zaglavlje, ...(ispravlja ? { razlog, nacin, ...(samoIznosi && { verzija: ispravlja.ispravci.length }) } : { dokumentId }), prilozi: [...(prilozeno ?? []), ...await spremiDatoteke(x, datoteke)], stavke: puni.map((r, i) => ({ konto: r.konto, razlog: (r.izvorno?.konto === r.konto && r.izvorno.razlog) || undefined, duguje: iznosi[i]![0] || undefined, potrazuje: iznosi[i]![1] || undefined, ...saldakonti(r) })),
        });
        if (ispravlja) { x.osvjezi(); zamijeni(`#/t/${x.tvrtka.id}/temeljnice/${t.id}`); return; }
        zapamti(t);
        prilozi([]);
        postaviZaglavlje({ ...zaglavlje, isprava: "", opis: "" });
        postavi([prazanRed(), prazanRed()]);
        x.osvjezi();
        sveOtvorene.osvjezi();
        proknjizeno?.(t, zaglavlje.datum);
        isprava();
      });
    }}>
      {zatvori ? <div className="bar"><h2>{tr("Novo knjiženje")}</h2><Radnja ikona="prekini" naziv={tr("Zatvori")} onClick={zatvori} /></div> : !dopuna && !prijedlog && <h1 className="razmak">{ispravlja ? tr`Ispravak temeljnice ${ispravlja.broj}/${ispravlja.godina}` : pocetno ? tr("Prijenos na partnera") : tr("Nova temeljnica")}</h1>}
      {ispravlja && <div className="razmak"><span className="naslov">{tr("Način ispravka")}</span>
        <div className="seg" role="group" aria-label={tr("Način ispravka")}>{(["iznosi", "storno"] as const).map((n) => <button key={n} type="button" aria-pressed={nacin === n} disabled={n === "iznosi" && nacini.podaci?.zaprekaIznosa !== null} onClick={() => odaberiNacin(n)}>{tr(NACINI_ISPRAVKA[n])}</button>)}</div>
        {nacini.podaci?.zaprekaIznosa && <p className="mut">{trPoruka(nacini.podaci.zaprekaIznosa)}{tr(", pa se ispravlja stornom.")}</p>}</div>}
      {samoIznosi && <p className="razmak">{tr("Mijenjaju se samo iznosi, a broj temeljnice ostaje isti. Stari iznosi, razlog i tko ih je ispravio ostaju zapisani uz temeljnicu.")}</p>}
      {ispravlja && !samoIznosi && <p className="razmak">{tr("Promijenite što je pogrešno. Aldo zatim stornira staru temeljnicu i proknjiži ovu, a obje ostaju zapisane.")}{x.stanje.zakljucenoDo && ispravlja.datum <= x.stanje.zakljucenoDo && tr(" Razdoblje stare temeljnice je zaključeno, pa i storno i ispravak idu na datum koji ovdje odaberete.")}</p>}
      {pocetno && !dopuna && !ispravlja && !prijedlog && <p className="razmak">{tr("Isti iznos na istom kontu prebacuje se na partnera i račun. Saldo konta ostaje jednak, a iznos ulazi u otvorene stavke.")}</p>}
      {zadnja && <p role="status" className="dobro">{tr`Proknjižena je temeljnica ${zadnja.broj}/${zadnja.godina}.`} {proknjizeno ? <button type="button" className="lnk" onClick={() => {
        const red = document.getElementById(`t-${zadnja.id}`);
        if (red) red.scrollIntoView({ block: "center" }); else location.hash = `#/t/${x.tvrtka.id}/temeljnice/${zadnja.id}`;
      }}>{tr("Pokaži u popisu")}</button> : <a href={`#/t/${x.tvrtka.id}/temeljnice`}>{tr("Pogledaj temeljnice")}</a>}</p>}
      <div className="tri zaglavlje-temeljnice">
        <Polje naziv={tr("Datum dokumenta")} type="date" value={zaglavlje.datumDokumenta} disabled={samoIznosi} onChange={({ target: { value: d } }) => postaviZaglavlje({ ...zaglavlje, datumDokumenta: d, ...(prati && d && (!najranije || d >= najranije) && { datum: d }) })} required={!prijedlog?.minus} />
        <Polje naziv={tr("Datum knjiženja")} type="date" value={zaglavlje.datum} min={najranije} disabled={samoIznosi} onChange={(e) => { postaviPrati(false); postaviZaglavlje({ ...zaglavlje, datum: e.target.value }); }} required />
        <Polje naziv={tr("Broj isprave")} name="isprava" value={zaglavlje.isprava} maxLength={100} disabled={samoIznosi} onChange={(e) => postaviZaglavlje({ ...zaglavlje, isprava: e.target.value })} required />
        <Upis naziv={tr("Opis")} izvor={`${x.api}/prijedlozi/opis-temeljnice`} value={zaglavlje.opis} maxLength={500} disabled={samoIznosi} onChange={(e) => postaviZaglavlje({ ...zaglavlje, opis: e.target.value })} required />
      </div>
      <table className="stack unos">
        <thead><tr><th>{tr("Konto")}</th><th className="n">{tr("Duguje")}</th><th className="n">{tr("Potražuje")}</th><th><span className="skriveno">{tr("Ukloni")}</span></th></tr></thead>
        <tbody>{redovi.map((r, i) => (
          <Fragment key={i}><tr>
            <td data-l={tr("Konto")}>{samoIznosi ? <>{r.konto} {x.konta.find((k) => k.broj === r.konto)?.naziv}{r.izvorno?.partner && <small>{r.izvorno.partner}{r.izvorno.veza && tr`, račun ${r.izvorno.veza}`}</small>}</> : <Izbor obavezno={potreban(r, i)} skriNaziv naziv={tr`Konto u ${i + 1}. redu`} mogucnosti={uIzbor(x.konta)} vrijednost={r.konto} promijeni={(konto) => promijeni(i, { konto })} />}</td>
            {(["duguje", "potrazuje"] as const).map((k) => (
              <td key={k} data-l={k === "duguje" ? tr("Duguje") : tr("Potražuje")}>
                <input inputMode="decimal" aria-label={tr`${k === "duguje" ? tr("Duguje") : tr("Potražuje")} u ${i + 1}. redu`} required={potreban(r, i) && !r.duguje.trim() && !r.potrazuje.trim()} aria-invalid={cita(r[k]) === null} value={r[k]}
                  onChange={(e) => promijeni(i, { [k]: e.target.value })} onBlur={() => { const c = cita(r[k]); if (c) promijeni(i, { [k]: ispisi(c) }); }} />
              </td>))}
            <td>{!samoIznosi && redovi.length > 2 && !jePrazan(r) && <button type="button" className="ukloni" aria-label={tr`Ukloni ${i + 1}. red`} onClick={() => postavi(redovi.length > 3 ? redovi.filter((_, j) => j !== i) : redovi.map((z, j) => (j === i ? prazanRed() : z)))}>×</button>}</td>
          </tr>
          {uzPartnera(r) && !r.prijenos && !samoIznosi && <tr className="detalj uz-konto"><td colSpan={4}><UzPartnera x={x} r={r} dan={zaglavlje.datumDokumenta || zaglavlje.datum} partneri={[...(prijedlog?.partneri ?? []), ...(partneri.podaci ?? [])]} otvorene={otvorene ?? []} promijeni={(d) => promijeni(i, d)} noviPartner={partneri.osvjezi} /></td></tr>}</Fragment>))}
        </tbody>
        <tfoot><tr><td data-l="">{tr("Ukupno")}</td><Iznos oznaka={tr("Duguje")} c={duguje} nula /><Iznos oznaka={tr("Potražuje")} c={potrazuje} nula /><td /></tr></tfoot>
      </table>
      {ispravlja && <div className="tri razmak-gore"><Upis naziv={tr("Razlog ispravka")} value={razlog} maxLength={300} onChange={(e) => postaviRazlog(e.target.value)} required /></div>}
      {prilozeno && <PrilozeniDokumenti x={x} id={prilozeno} />}
      {!prijedlog && <OdabraneDatoteke datoteke={datoteke} promijeni={prilozi} />}
      <div className="dno">
        <button className="go" disabled={s.zauzet}>{prijedlog ? tr("Spremi izmjenu") : samoIznosi ? tr("Spremi iznose") : ispravlja ? tr("Proknjiži ispravak") : tr("Proknjiži")}</button>
        {prijedlog && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={prijedlog.odustani} />}
        {razlika !== 0 && smeta && redovi.some((r) => !r.duguje.trim() && !r.potrazuje.trim()) && <button type="button" onClick={izravnaj}>{tr("Upiši razliku")}</button>}
        {puni.length > 0 && smeta && <span className="mut">{smeta}</span>}
      </div>
      <Greska>{s.greska}</Greska>
    </form>
  );
}

const nadjiRacun = (otvorene: OtvorenaStavka[] | undefined, r: Red) => otvorene?.find((o) => o.konto === r.konto && o.partnerId === r.partnerId && o.veza === r.veza.trim());

function UzPartnera({ x, r, dan, partneri, otvorene, promijeni, noviPartner }: X & { r: Red; dan: string; partneri: NoviPartneri[]; otvorene: OtvorenaStavka[]; promijeni: (d: Partial<Red>) => void; noviPartner: () => void }) {
  const [dodaje, otvori] = useState(false), racun = nadjiRacun(otvorene, r), njegove = otvorene.filter((o) => o.konto === r.konto && o.partnerId === r.partnerId);
  const otvoreno = racun?.saldo ?? 0, ostaje = otvoreno + (procitaj(r.duguje) ?? 0) - (procitaj(r.potrazuje) ?? 0), previse = !!racun && ostaje !== 0 && Math.sign(ostaje) !== Math.sign(otvoreno);
  const zatvori = (veza: string) => {
    const o = njegove.find((y) => y.veza === veza);
    promijeni({ veza, ...(o && !r.duguje.trim() && !r.potrazuje.trim() && { [o.saldo > 0 ? "potrazuje" : "duguje"]: ispisi(Math.abs(o.saldo)) }) });
  };
  return (
    <>
      <div className="dio">
        <Izbor naziv={tr("Partner")} vrijednost={r.partnerId} prazno={tr("Odaberite partnera")} mogucnosti={[...(r.partnerId ? [{ id: "", naziv: tr("Bez partnera") }] : []), ...partneri.map((p) => ({ id: p.id, naziv: p.naziv, opis: p.oib }))]} promijeni={(partnerId) => promijeni({ partnerId, veza: "" })} />
        <Radnja ikona="nova" naziv={tr("Novi partner")} aria-expanded={dodaje} onClick={() => otvori(!dodaje)} />
        {r.partnerId && <div className="veza"><Upis naziv={tr("Broj računa")} placeholder={njegove.length ? tr`Otvorenih: ${njegove.length}` : undefined} maxLength={200} value={r.veza} onChange={(e) => promijeni({ veza: e.target.value })} odabrano={(p) => zatvori(p.vrijednost)}
          ponuda={njegove.map((o) => ({ vrijednost: o.veza, opis: tr`otvoreno ${ispisi(Math.abs(o.saldo))}` }))} /></div>}
        {r.partnerId && r.veza.trim() && !racun && <>
          <Polje naziv={tr("Datum računa")} type="date" value={r.datumRacuna || dan} onChange={(e) => promijeni({ datumRacuna: e.target.value })} />
          <Polje naziv={tr("Dospijeće")} type="date" min={r.datumRacuna || dan} value={r.dospijece} onChange={(e) => promijeni({ dospijece: e.target.value })} /></>}
      </div>
      {!r.partnerId ? <p className="mut">{tr("Bez partnera se ovaj iznos ne vidi u otvorenim stavkama.")}</p>
        : previse ? <p className="istaknuto">{tr`Iznos je veći od otvorenog. Na računu je otvoreno ${ispisi(Math.abs(otvoreno))}.`}</p>
        : racun ? <p className="mut">{tr`Otvoreno je ${ispisi(Math.abs(otvoreno))}, a nakon knjiženja ostaje ${ispisi(Math.abs(ostaje))}.`}</p>
        : !r.veza.trim() && <p className="mut">{tr("Bez broja računa iznos se u otvorenim stavkama vodi kao „Bez računa”.")}</p>}
      {dodaje && <PartnerObrazac x={x} uObrascu zatvori={() => otvori(false)} spremljeno={(id) => { noviPartner(); promijeni({ partnerId: id, veza: "" }); otvori(false); }} />}
    </>
  );
}

export function Zakljucak({ x }: X) {
  const z = x.stanje.zakljucenoDo, smije = x.tvrtka.razina === "knjizi", g = new Date().getFullYear() - 1;
  const [u, postavi] = useState({ naDan: `${g}-12-31`, konta: x.tvrtka.vrsta === "proracunski" ? "3,6" : "4,7", dobit: "", gubitak: "", ...uobicajena(x, ZADANA_ZAKLJUCKA) });
  const [upitZa, pripremi] = useState<string | null>(null), s = useSlanje(), k = useSlanje();
  const p = usePodaci<Prijedlog | null>(upitZa, upitZa ?? "");
  const [zadnja, zapamti] = useState<Proknjizeno | null>(null), [doDatuma, postaviDo] = useState(`${g}-12-31`), [siguran, potvrdi] = useState(false);
  const nazivi = useMemo(() => new Map(x.konta.map((y) => [y.broj, y.naziv])), [x.konta]);
  const mijenjaj = (d: Partial<typeof u>) => { postavi({ ...u, ...d }); pripremi(null); };
  return (
    <>
      <h1 className="razmak">{tr("Zaključak")}</h1>
      <p className="razmak">{z ? tr`Knjige su zaključene do ${datum(z)}` : tr("Nijedno razdoblje još nije zaključeno.")}</p>
      {smije && <div className="two">
        <section className="stackv">
          <h2>{tr("1. Zaključna knjiženja")}</h2>
          <p className="mut">{tr("Svode prihode i rashode na nulu, a razliku prenose na dobit ili gubitak. Prvo dobivate prijedlog.")}</p>
          {x.tvrtka.vrsta === "proracunski" && <p className="mut">{tr("Ponovite za poslovanje (3,6), nefinancijsku imovinu (4,7) i financijsku imovinu (5,8), svaki put s računom viška i manjka te skupine.")}</p>}
          <form className="stackv" onSubmit={(e) => { e.preventDefault(); zapamti(null); pripremi(`${x.api}/zakljucna-knjizenja${upit({ ...u, konta: u.konta.replace(/\s/g, "") })}`); }}>
            <div className="two">
              <Polje naziv={tr("Zadnji dan poslovne godine")} type="date" value={u.naDan} onChange={(e) => mijenjaj({ naDan: e.target.value })} required />
              <Polje naziv={tr("Konta prihoda i rashoda počinju s")} value={u.konta} onChange={(e) => mijenjaj({ konta: e.target.value })} required />
            </div>
            <Izbor obavezno naziv={tr("Konto za dobit")} mogucnosti={uIzbor(x.konta)} vrijednost={u.dobit} promijeni={(dobit) => mijenjaj({ dobit })} />
            <Izbor obavezno naziv={tr("Konto za gubitak")} mogucnosti={uIzbor(x.konta)} vrijednost={u.gubitak} promijeni={(gubitak) => mijenjaj({ gubitak })} />
            <button>{tr("Pripremi prijedlog")}</button>
          </form>
          {zadnja && <p role="status" className="dobro">{tr`Proknjižena je temeljnica ${zadnja.broj}/${zadnja.godina}.`}</p>}
          {upitZa && <Ucitano p={p}>{(t) => !t ? <p className="mut">{tr("Na tim kontima nema salda, pa se nema što zaključiti.")}</p> : (
            <>
              <Stavke stavke={t.stavke} nazivi={nazivi} />
              <Greska>{s.greska}</Greska>
              <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { zapamti(await posalji<Proknjizeno>(`${x.api}/temeljnice`, t)); pripremi(null); x.osvjezi(); })}>{tr("Proknjiži")}</button>
            </>
          )}</Ucitano>}
        </section>
        <section className="stackv">
          <h2>{tr("2. Zaključavanje razdoblja")}</h2>
          <p className="mut">{tr("Nakon toga se do tog dana više ništa ne može proknjižiti. Ispravci idu stornom u otvoreno razdoblje.")}</p>
          <form className="stackv" onSubmit={(e) => { e.preventDefault(); k.salji(async () => { await posalji(`${x.api}/zakljucenja`, { doDatuma }); potvrdi(false); x.osvjezi(); }); }}>
            <Polje naziv={tr("Zaključaj sve do")} type="date" value={doDatuma} min={z ? sutra(z) : undefined} max={danas()} onChange={(e) => { postaviDo(e.target.value); potvrdi(false); }} required />
            <label className="kvacica"><input type="checkbox" checked={siguran} onChange={(e) => potvrdi(e.target.checked)} /> {tr("Razumijem da se ovo ne može poništiti")}</label>
            <Greska>{k.greska}</Greska>
            <button className="go" disabled={!siguran || k.zauzet}>{tr("Zaključaj")}</button>
          </form>
        </section>
      </div>}
    </>
  );
}
