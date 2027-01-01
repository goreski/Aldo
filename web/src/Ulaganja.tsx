import { type ReactNode, useState } from "react";
import type { Dopuna } from "../../src/dopune.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Joppd } from "../../src/joppd.ts";
import { type GodinaUlaganja, NAJMANJI_DOBITAK, type OsobniPodaci, RAZLOZI_IZUZECA, type Ulaganje, VRSTE_ULAGANJA, type VrstaUlaganja } from "../../src/ulaganja.ts";
import { posalji, preuzmi, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { danas, datum, odgovara } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { PoljaUlice, type UlicaBroj } from "./Adresa.tsx";
import { Upis } from "./Upis.tsx";
import { tr } from "./jezik.ts";
import { Opcina, useSifre, ZnacenjeOznaka } from "./Sifre.tsx";
import { usePamti } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
const BEZ_IZNOSA = new Set<VrstaUlaganja>(["podjela", "dobiveno"]);
export const komada = (k: number) => ispisi(k, 8, 0);
const ili = (t: string | undefined) => t?.trim() || undefined;
export const OVA = Number(danas().slice(0, 4));

export function KapitalniDobici({ x }: X) {
  const [godina, odaberi] = usePamti("godina", OVA), p = usePodaci<GodinaUlaganja>(`${x.api}/ulaganja/godina${upit({ godina })}`), sva = usePodaci<Ulaganje[]>(`${x.api}/ulaganja`);
  const prva = Number(sva.podaci?.[0]?.datum.slice(0, 4) ?? OVA), godine = Array.from({ length: OVA - prva + 1 }, (_, i) => OVA - i), put = `#/t/${x.tvrtka.id}`;
  const poredak = useRedoslijed((y: GodinaUlaganja["prodaje"][number]) => ({ datum: y.datum, imovina: y.oznaka, prihod: y.prihod, nabavna: y.nabavna, dobitak: y.dobitak }), "datum");
  return (
    <>
      <div className="bar"><h1>{tr("Kapitalni dobici")}</h1><div className="act bez-ispisa"><Ispis x={x} />{godina < OVA && <a className="gumb go" href={`${put}/dobici/joppd:${godina}`}>{tr`JOPPD za ${godina}.`}</a>}</div></div>
      <Ucitano p={sva}>{(u) => !u.length ? <p className="mut">{tr("Još nema kupnji ni prodaja.")} {x.tvrtka.razina === "knjizi" && <a href={`${put}/poslovi`}>{tr("Dodajte prvu")}</a>}</p> : (
        <>
          <div className="raz bez-ispisa"><div className="seg">{godine.map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => odaberi(g)}>{g}</button>)}</div></div>
          <Ucitano p={p}>{(d) => (
            <>
              <p className="samo-ispis">{tr`Godina ${d.godina}.`}</p>
              {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((y) => <li key={y}>{tr(y)}</li>)}</ul>}
              <div className="brojke"><div><strong>{ispisi(d.dobici)}</strong>{tr("oporezivi dobici")}</div><div><strong>{ispisi(d.priznatiGubici)}</strong>{tr("priznati gubici")}</div><div><strong>{d.porez === null ? tr("Nepoznato") : ispisi(d.porez)}</strong>{tr("porez")}</div><div><strong>{ispisi(d.neoporezivo)}</strong>{tr("neoporezivi dobici")}</div></div>
              {d.gubici > d.priznatiGubici && <p className="mut razmak">{tr`Gubitak od ${ispisi(d.gubici - d.priznatiGubici)} ne može se prenijeti u drugu godinu.`}</p>}
              <h2>{tr("Prodano")}</h2>
              {!d.prodaje.length ? <p className="mut">U {d.godina}{tr(". nema prodaja.")}</p> : (
                <table className="stack"><thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="imovina">{tr("Imovina")}</Stupac><th>{tr("Nabavljeno")}</th><th className="n">{tr("Komada")}</th><Stupac r={poredak} po="prihod" n>{tr("Prihod")}</Stupac><Stupac r={poredak} po="nabavna" n>{tr("Nabavna")}</Stupac><Stupac r={poredak} po="dobitak" n>{tr("Dobitak")}</Stupac></tr></thead>
                  <tbody>{poredak.slozi(d.prodaje).map((y, i) => <tr key={i}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Imovina")}>{y.oznaka}{y.neoporezivo && <small>{tr(RAZLOZI_IZUZECA[y.neoporezivo])}{tr(", bez poreza")}</small>}</td><td data-l={tr("Nabavljeno")}>{datum(y.stecenoDana)}</td><td className="n" data-l={tr("Komada")}>{komada(y.komada)}</td>
                    <Iznos oznaka={tr("Prihod")} c={y.prihod} nula /><Iznos oznaka={tr("Nabavna")} c={y.nabavna} nula /><Iznos oznaka={tr("Dobitak")} c={y.dobitak} nula /></tr>)}</tbody></table>)}
              <h2 className="razmak-gore">{d.godina === OVA ? tr("Imate") : tr`Stanje na kraju ${d.godina}.`}</h2>
              {!d.polozaji.length ? <p className="mut">{tr("Nema imovine.")}</p> : (
                <table className="stack"><thead><tr><th>{tr("Imovina")}</th><th className="n">{tr("Komada")}</th><th className="n">{tr("Nabavna, EUR")}</th><th className="n">{tr("Još oporezivo")}</th><th>{tr("Dio bez poreza nakon")}</th></tr></thead>
                  <tbody>{d.polozaji.map((y) => <tr key={y.oznaka}><td data-l={tr("Imovina")}>{y.oznaka}{y.naziv && <small>{y.naziv}</small>}</td><td className="n" data-l={tr("Komada")}>{komada(y.komada)}</td><Iznos oznaka={tr("Nabavna")} c={y.nabavna} nula /><td className="n" data-l={tr("Oporezivo")}>{y.oporezivoKomada ? komada(y.oporezivoKomada) : ""}</td><td data-l={tr("Bez poreza nakon")}>{y.slobodnoOd ? datum(y.slobodnoOd) : tr("Sve je bez poreza")}</td></tr>)}</tbody></table>)}
            </>)}</Ucitano>
        </>)}</Ucitano>
    </>
  );
}

export function Poslovi({ x }: X) {
  const p = usePodaci<Ulaganje[]>(`${x.api}/ulaganja`), [mijenja, otvori] = useState<string | null>(null), [trazi, postavi] = usePamti("trazi", ""), s = useSlanje(), smije = x.tvrtka.razina === "knjizi";
  const poredak = useRedoslijed((y: Ulaganje) => ({ datum: y.datum, vrsta: tr(VRSTE_ULAGANJA[y.vrsta]), imovina: y.oznaka }), "-datum");
  const gotovo = () => { otvori(null); p.osvjezi(); };
  const potvrdi = (y: Ulaganje[]) => s.salji(async () => { await posalji(`${x.api}/ulaganja/potvrdi`, { ulaganja: y.map((z) => z.id) }); gotovo(); });
  return (
    <>
      <div className="bar"><h1>{tr("Kupnje i prodaje")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži oznaku ili naziv")} aria-label={tr("Traži posao")} value={trazi} onChange={(e) => postavi(e.target.value)} /><Ispis x={x} />
        {smije && <Radnja ikona="nova" className="go nova" naziv={tr("Dodaj")} aria-expanded={mijenja === "novo"} onClick={() => otvori(mijenja === "novo" ? null : "novo")} />}</div></div>
      {mijenja === "novo" && <PosaoObrazac x={x} sva={p.podaci ?? []} gotovo={gotovo} zatvori={() => otvori(null)} />}
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{(sva) => {
        const ceka = sva.filter((y) => !y.potvrdeno), v = sva.filter((y) => odgovara(`${y.oznaka} ${y.uOznaka ?? ""} ${y.simbol ?? ""} ${y.naziv ?? ""} ${tr(VRSTE_ULAGANJA[y.vrsta])}`, trazi)).reverse(), m = sva.find((y) => y.id === mijenja);
        return (
          <>
            {smije && ceka.length > 0 && <div className="pitanje razmak bar"><span>{tr`Čeka potvrdu: ${ceka.length}. Predložio korisnik ${ceka[0]!.predlozio}.`}</span><button type="button" disabled={s.zauzet} onClick={() => potvrdi(ceka)}>{tr("Potvrdi sve")}</button></div>}
            {m && <PosaoObrazac key={m.id} x={x} u={m} sva={sva} gotovo={gotovo} zatvori={() => otvori(null)} />}
            {!v.length ? <p className="mut">{sva.length ? tr("Nema takvog posla.") : <>{tr("Upišite sve od prve kupnje, jer se prodaje redom ono što je prvo nabavljeno.")} {smije && <a href={`#/t/${x.tvrtka.id}/platforme`}>{tr("Učitajte izvod s platforme")}</a>}</>}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="vrsta">{tr("Vrsta")}</Stupac><Stupac r={poredak} po="imovina">{tr("Imovina")}</Stupac><th className="n">{tr("Komada")}</th><th className="n">{tr("Iznos")}</th><th className="n">{tr("Naknade")}</th><th className="n">{tr("Tečaj")}</th>{smije && <th />}</tr></thead>
                <tbody>{poredak.slozi(v).map((y) => <tr key={y.id}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Vrsta")}>{tr(VRSTE_ULAGANJA[y.vrsta])}{!y.potvrdeno && <small className="istaknuto">{tr("Čeka potvrdu")}</small>}</td><td data-l={tr("Imovina")}>{y.oznaka}{y.naziv && <small>{y.naziv}</small>}</td><td className="n" data-l={tr("Komada")}>{komada(y.komada)}</td>
                  <td className="n" data-l={tr("Iznos")}>{y.vrsta === "zamjena" ? tr`za ${komada(y.uKomada!)} ${y.uOznaka!}` : BEZ_IZNOSA.has(y.vrsta) && !y.iznos ? "" : `${ispisi(y.iznos)} ${y.valuta}`}</td><Iznos oznaka={tr("Naknade")} c={y.trosak} /><td className="n" data-l={tr("Tečaj")}>{y.valuta !== "EUR" && ispisi(y.tecaj, 6)}</td>
                  {smije && <td className="n" data-l=""><Radnja ikona="postavke" naziv={tr("Izmijeni")} className="uzrub" onClick={() => { otvori(y.id); scrollTo(0, 0); }} /></td>}</tr>)}</tbody></table>)}
          </>);
      }}</Ucitano>
    </>
  );
}

export function DopunaUlaganja({ x, d, gotovo }: X & { d: Dopuna; gotovo: () => Promise<void> }) {
  const p = usePodaci<Ulaganje[]>(`${x.api}/ulaganja`);
  return <Ucitano p={p}>{(sva) => <PosaoObrazac x={x} pocetno={d.podaci as Partial<Ulaganje>} sva={sva} gotovo={gotovo} />}</Ucitano>;
}

function PosaoObrazac({ x, u: upisano, pocetno, sva, gotovo, zatvori }: X & { u?: Ulaganje; pocetno?: Partial<Ulaganje>; sva: Ulaganje[]; gotovo: () => void | Promise<void>; zatvori?: () => void }) {
  const u: Partial<Ulaganje> | undefined = upisano ?? pocetno;
  const s = useSlanje(), [kripto, jeKripto] = useState(!!u?.kripto), [vrsta, odaberi] = useState<VrstaUlaganja>(u?.vrsta ?? "kupnja"), [valuta, upisiValutu] = useState(u?.valuta ?? "EUR"), [oznaka, upisiOznaku] = useState(u?.oznaka ?? ""), [naziv, upisiNaziv] = useState(u?.naziv ?? "");
  const nabava = vrsta === "kupnja" || vrsta === "dobiveno", sIznosom = vrsta !== "podjela" && vrsta !== "zamjena";
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      s.salji(async () => {
        const bez = vrsta === "podjela" || vrsta === "zamjena", eur = bez || valuta === "EUR";
        const b = (t: string | undefined, d: number, sto: string) => { const n = procitaj(t ?? "", d, vrsta === "podjela"); if (n === null) throw new Error(tr`${sto} upišite kao 1.234,56.`); return n; };
        await posalji(`${x.api}/ulaganja`, {
          id: upisano?.id, datum: f.datum, vrsta, oznaka, naziv: ili(naziv), komada: b(f.komada, 8, tr("Broj komada")), valuta: bez ? "EUR" : valuta, iznos: bez ? 0 : b(f.iznos, 2, tr("Iznos")), trosak: bez ? 0 : b(f.trosak, 2, tr("Naknade")), tecaj: eur ? 1_000_000 : b(f.tecaj, 6, tr("Tečaj")),
          stecenoDana: nabava ? ili(f.stecenoDana) : undefined, kripto: kripto || vrsta === "zamjena" || undefined, uOznaka: vrsta === "zamjena" ? ili(f.uOznaka) : undefined, uKomada: vrsta === "zamjena" ? b(f.uKomada, 8, tr("Dobiveno komada")) : undefined, simbol: u?.simbol, vrijeme: u?.datum === f.datum ? u?.vrijeme : undefined, izuzeto: f.izuzeto === "on" || undefined, referenca: u?.referenca, napomena: ili(f.napomena),
        });
        await gotovo();
      });
    }}>
      <div className="seg">{Object.entries(VRSTE_ULAGANJA).map(([v, n]) => <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => odaberi(v as VrstaUlaganja)}>{tr(n)}</button>)}</div>
      <div className="cetiri"><Polje naziv={tr("Datum")} name="datum" type="date" defaultValue={u?.datum ?? (pocetno ? "" : danas())} max={danas()} required />
        <Upis naziv={tr("Oznaka ili ISIN")} ponuda={sva.map((y) => ({ vrijednost: y.oznaka, opis: y.naziv }))} value={oznaka} maxLength={30} autoFocus onChange={(e) => { const o = e.target.value.toUpperCase(); upisiOznaku(o); const z = sva.find((y) => y.oznaka === o); if (z) { upisiNaziv(z.naziv ?? ""); if (!u) upisiValutu(z.valuta); } }} required /></div>
      <Polje naziv={tr("Naziv")} value={naziv} maxLength={200} onChange={(e) => upisiNaziv(e.target.value)} />
      <div className="cetiri"><Polje naziv={vrsta === "podjela" ? tr("Dobiveno komada") : vrsta === "zamjena" ? tr("Dano komada") : tr("Komada")} name="komada" className="desno" inputMode="decimal" defaultValue={u?.komada ? komada(u.komada) : ""} required />
        {vrsta === "zamjena" && <><Polje naziv={tr("Za što")} name="uOznaka" defaultValue={u?.uOznaka} maxLength={30} required /><Polje naziv={tr("Dobiveno komada")} name="uKomada" className="desno" inputMode="decimal" defaultValue={u?.uKomada ? komada(u.uKomada) : ""} required /></>}
        {sIznosom && <><Polje naziv={vrsta === "dobiveno" ? tr("Nabavna cijena") : tr("Ukupno bez naknada")} name="iznos" className="desno" inputMode="decimal" defaultValue={u?.iznos === undefined ? "" : ispisi(u.iznos)} required={vrsta !== "dobiveno"} /><Polje naziv={tr("Naknade")} name="trosak" className="desno" inputMode="decimal" defaultValue={u?.trosak ? ispisi(u.trosak) : ""} />
          <Polje naziv={tr("Valuta")} value={valuta} maxLength={3} pattern="[A-Z]{3}" title={tr("Tri slova, na primjer USD")} onChange={(e) => upisiValutu(e.target.value.toUpperCase())} required /></>}</div>
      {vrsta === "zamjena" && <p className="mut">{tr("Zamjena jedne kriptoimovine za drugu nije prodaja. Nova preuzima nabavnu cijenu i dan nabave, a porez se računa tek kad je zamijenite za novac.")}</p>}
      {vrsta === "dobiveno" && <p className="mut">{tr("Nagrada za staking, poklon platforme i slično. Ako cijenu ostavite praznom, pri prodaji se kao dobitak računa cijeli iznos.")}</p>}
      {vrsta === "podjela" && <p className="mut">{tr("Kod spajanja dionica upišite koliko ih je manje, s minusom.")}</p>}
      <label className="kvacica"><input type="checkbox" checked={kripto || vrsta === "zamjena"} disabled={vrsta === "zamjena"} onChange={(e) => jeKripto(e.target.checked)} /> {tr("Kriptoimovina")}</label>
      {sIznosom && valuta !== "EUR" && <><div className="cetiri"><Polje naziv={tr`Koliko ${valuta} vrijedi 1 euro`} name="tecaj" className="desno" inputMode="decimal" defaultValue={u?.tecaj && u.valuta !== "EUR" ? ispisi(u.tecaj, 6) : ""} required /></div><p className="mut">{tr("Srednji tečaj HNB-a na dan trgovanja.")}</p></>}
      <details open={!!(u?.stecenoDana || u?.izuzeto || u?.napomena)}><summary>{tr("Dar, nasljedstvo ili izuzeće")}</summary><div className="stackv razmak-gore">
        {nabava && <><Polje naziv={tr("Dan kad je imovinu nabavio darovatelj ili ostavitelj")} name="stecenoDana" type="date" defaultValue={u?.stecenoDana} /><p className="mut">{tr("Tada upišite i iznos koji je platila ta osoba.")}</p></>}
        <label className="kvacica"><input type="checkbox" name="izuzeto" defaultChecked={u?.izuzeto} /> {tr("Ne oporezuje se, na primjer državna obveznica RH")}</label>
        <Polje naziv={tr("Napomena")} name="napomena" defaultValue={u?.napomena} maxLength={500} /></div></details>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{u && !u.potvrdeno ? tr("Spremi i potvrdi") : tr("Spremi")}</button>{zatvori && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />}
        {upisano && <Radnja ikona="prekini" naziv={tr("Obriši")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/ulaganja/${upisano.id}/obrisi`); gotovo(); })} />}</div>
    </form>
  );
}

export function JoppdKapitalnih({ x, godina }: X & { godina: number }) {
  return <JoppdOsobe x={x} naslov={tr`JOPPD za ${godina}.`} put={`${x.api}/ulaganja/joppd`} upiti={{ godina }}>{(j) => (
    <>
      <p className="razmak">{j.novi ? tr`Rok za predaju i uplatu je zadnji dan veljače ${godina + 1}. Datoteku XML učitajte u ePoreznu ili podatke prepišite u obrazac.` : tr`Rok za predaju i uplatu je zadnji dan veljače ${godina + 1}. Datoteku XML ili TXT učitajte u ePoreznu ili podatke prepišite u obrazac.`}</p>
      {j.ukupno.porez > 0 && j.redovi[0]!.dohodak <= NAJMANJI_DOBITAK && <p className="pitanje razmak">{tr`Dobitak je do ${ispisi(NAJMANJI_DOBITAK)} eura. Ako ste trgovali preko domaćeg posrednika i dobili njegovu obavijest, JOPPD ne morate predati.`}</p>}
    </>)}</JoppdOsobe>;
}

export function JoppdOsobe({ x, naslov, put: izvor, upiti, children }: X & { naslov: string; put: string; upiti: Record<string, string | number>; children: (j: Joppd) => ReactNode }) {
  const p = usePodaci<Joppd>(`${izvor}${upit(upiti)}`), o = usePodaci<OsobniPodaci | null>(`${x.api}/osoba`), s = useSlanje();
  return (
    <>
      <div className="bar"><h1>{naslov}</h1><div className="act bez-ispisa">{p.podaci && <Ispis x={x} obrasci={[{ naziv: tr("Obrazac JOPPD"), put: `${izvor}/obrazac${upit(upiti)}`, xml: x.tvrtka.razina === "knjizi" ? [{ naziv: tr("XML za ePoreznu"), put: `${izvor}/datoteka${upit({ ...upiti, zapis: "xml" })}` }] : [] }]} />}{p.podaci && !p.podaci.novi && !p.podaci.redovi.some((r) => r.stjecatelj.startsWith("11") && r.porez) && x.tvrtka.razina === "knjizi" && <Radnja ikona="preuzmi" naziv={tr("TXT zapis za ePoreznu")} className="krajnji" disabled={s.zauzet} onClick={() => s.salji(() => preuzmi(`${izvor}/datoteka${upit(upiti)}`))} />}</div></div>
      <Greska>{s.greska}</Greska>
      {o.podaci === null ? <p className="pitanje">{tr("Prvo upišite")} <a href={`#/klijenti/${x.tvrtka.id}`}>{tr("osobne podatke")}</a>.</p> : <Ucitano p={p}>{(j) => {
        const polja: [string, string, (r: Joppd["redovi"][number]) => string][] = [
          ["2.", "Šifra općine prebivališta", (r) => r.opcina], ["4.", "OIB", (r) => r.oib], ["5.", "Ime i prezime", (r) => r.imePrezime], ["6.1.", "Oznaka stjecatelja", (r) => r.stjecatelj], ["6.2.", "Oznaka primitka", (r) => r.primitak], ["10.1. i 10.2.", "Razdoblje", (r) => `${datum(r.od)} do ${datum(r.do)}`],
          ["11.", "Iznos primitka", (r) => ispisi(r.bruto)], ["13.1.", "Izdatak", (r) => ispisi(r.izvanPlace?.izdatak ?? 0)], ["13.3.", "Dohodak", (r) => ispisi(r.dohodak)], ["13.5.", "Porezna osnovica", (r) => ispisi(r.osnovicaPoreza)], ["14.1.", "Porez", (r) => ispisi(r.porez)],
          ["15.1.", "Oznaka neoporezivog primitka", (r) => r.sifraNeoporezivog.padStart(2, "0")], ["15.2.", "Neoporezivi primitak", (r) => ispisi(r.neoporezivi)], ["16.1.", "Način isplate", (r) => String(r.nacinIsplate)], ["16.2.", "Iznos za isplatu", (r) => ispisi(r.isplaceno)],
        ];
        return (
          <>
            {children(j)}
            <h2>{tr("Stranica A")}</h2>
            <ul className="redovi razmak">{[["I. Oznaka izvješća", j.oznaka], ["II. Vrsta izvješća", String(j.vrsta)], ["III.5. Oznaka podnositelja", "4"], ["IV.1. Broj osoba", "1"], ["IV.2. Broj redaka", String(j.redovi.length)], ["V.2. Porez na dohodak od kapitala", ispisi(j.ukupno.porez - kamate(j))], ...(kamate(j) ? [["V.6. Porez na dohodak od kamata", ispisi(kamate(j))]] : []), ["VII. Neoporezivi primici", ispisi(j.ukupno.neoporezivi)]].map(([n, v]) => <li key={n}><span className="mut">{n}</span><span>{v}</span></li>)}</ul>
            <h2>{tr("Stranica B")}</h2>
            <table className="stack"><thead><tr><th>{tr("Polje")}</th><th>{tr("Naziv")}</th>{j.redovi.map((r) => <th key={r.rb} className="n">{r.rb}{tr(". redak")}</th>)}</tr></thead>
              <tbody>{polja.map(([br, n, f]) => <tr key={br}><td data-l={tr("Polje")}>{br}</td><td data-l={tr("Naziv")}>{n}</td>{j.redovi.map((r) => <td key={r.rb} className="n" data-l={tr`${r.rb}. redak`}>{f(r)}</td>)}</tr>)}</tbody></table>
            <ZnacenjeOznaka x={x} redovi={j.redovi} />
            {j.ukupno.porez > 0 && <><h2 className="razmak-gore">{tr("Uplata poreza")}</h2><ul className="redovi">{[[tr("Iznos"), tr`${ispisi(j.ukupno.porez)} EUR`], [tr("Primatelj"), tr("Račun poreza na dohodak općine ili grada prebivališta")], [tr("Model i poziv na broj"), tr`HR68 1910-${j.redovi[0]!.oib}-${j.oznaka}`]].map(([n, v]) => <li key={n}><span className="mut">{n}</span><span>{v}</span></li>)}</ul></>}
          </>);
      }}</Ucitano>}
    </>
  );
}

const kamate = (j: Joppd) => j.redovi.reduce((a, r) => a + (r.stjecatelj.startsWith("11") ? r.porez : 0), 0);

export function Osoba({ x, administrator }: X & { administrator: boolean }) {
  const p = usePodaci<OsobniPodaci | null>(`${x.api}/osoba`);
  return <Ucitano p={p}>{(o) => <OsobaObrazac x={x} o={o} administrator={administrator} promjena={() => { p.osvjezi(); x.osvjezi(); }} />}</Ucitano>;
}

function OsobaObrazac({ x, o, administrator, promjena }: X & { o: OsobniPodaci | null; administrator: boolean; promjena: () => void }) {
  const s = useSlanje(), opcine = useSifre(x, "opcine"), [spremljeno, zapamti] = useState(false), [ime, ...prezime] = x.tvrtka.naziv.split(" ");
  const [adresa, uAdresu] = useState<UlicaBroj>({ ulica: o?.ulica ?? "", kucniBroj: o?.kucniBroj ?? "", mjesto: o?.mjesto ?? "" }), [opcina, uOpcinu] = useState(o?.opcina ?? "");
  const razlika = o && x.tvrtka.razina === "knjizi" && (`${o.ime} ${o.prezime}` !== x.tvrtka.naziv || (x.tvrtka.oib && o.oib !== x.tvrtka.oib)) && [x.tvrtka.naziv, x.tvrtka.oib].filter(Boolean).join(", ");
  const spremi = (put: string, podaci: object) => s.salji(async () => { await posalji(put, podaci); zapamti(true); promjena(); });
  return (
    <form className="obrazac" onChange={() => zapamti(false)} onSubmit={(e) => { void spremi(`${x.api}/osoba`, polja(e)); }}>
      {razlika && <p className="pitanje">{tr`Na popisu klijenata piše: ${razlika}. Kad spremite, i ondje će pisati ime i OIB odavde.`}</p>}
      <div className="two"><Polje naziv={tr("Ime")} name="ime" defaultValue={o?.ime ?? ime} maxLength={50} required /><Polje naziv={tr("Prezime")} name="prezime" defaultValue={o?.prezime ?? prezime.join(" ")} maxLength={50} required /></div>
      <div className="two"><Polje naziv={tr("OIB")} name="oib" defaultValue={o?.oib ?? x.tvrtka.oib ?? ""} inputMode="numeric" pattern="\d{11}" title={tr("OIB ima 11 znamenki")} required /><Opcina naziv={tr("Općina ili grad prebivališta")} name="opcina" opcine={opcine} pocetna={opcina} prebivaliste obavezno promijeni={(_, id) => { zapamti(false); uOpcinu(id); }} /></div>
      <div className="cetiri"><PoljaUlice x={x} v={adresa} promijeni={(a) => { zapamti(false); uAdresu((s) => ({ ...s, ...a })); }} uOpcinu={uOpcinu} /></div>
      <Polje naziv={tr("E-adresa")} name="email" type="email" defaultValue={o?.email} maxLength={50} required />
      <p className="mut">{tr("Ime i OIB vrijede i na popisu klijenata. Svi podaci idu na JOPPD i obrasce za godišnji porez, a prema općini se računa stopa poreza.")}</p>
      <Greska>{s.greska}</Greska>{spremljeno && <p role="status" className="dobro">{tr("Podaci su spremljeni.")}</p>}
      <div className="act">
        {x.tvrtka.razina === "knjizi" && <button className="go" disabled={s.zauzet}>{tr("Spremi")}</button>}
        {!o && administrator && <button type="button" disabled={s.zauzet} onClick={(e) => {
          const f = new FormData(e.currentTarget.form!);
          void spremi(`/tvrtke/${x.tvrtka.id}`, { naziv: `${f.get("ime")} ${f.get("prezime")}`.trim(), oib: f.get("oib") || undefined, iskljuceni: x.tvrtka.iskljuceni });
        }}>{tr("Spremi samo ime i OIB")}</button>}
      </div>
    </form>
  );
}
