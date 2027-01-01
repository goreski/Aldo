import { useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import { type GodinaPrimitaka, NACINI_PRIJAVE, type RedakPrimitka, VRSTE_PRIMITAKA, type VrstaPrimitka } from "../../src/primici.ts";
import type { PregledIzvodaPlatforme } from "../../src/server/radnjePlatformi.ts";
import { VRSTE_ULAGANJA } from "../../src/ulaganja.ts";
import { PROVJERITE, RAZLOZI } from "../../src/uvoz/platforme/platforma.ts";
import { posalji, uBase64, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { tr } from "./jezik.ts";
import { Drzava } from "./Sifre.tsx";
import { danas, datum, odgovara } from "./oblik.ts";
import { usePamti } from "./povratak.ts";
import { polja } from "./Prijava.tsx";
import { Stupac, useRedoslijed } from "./Stupac.tsx";
import { JoppdOsobe, komada, OVA } from "./Ulaganja.tsx";

interface X { x: Kontekst }
const ili = (t: string | undefined) => t?.trim() || undefined;
const EURO = 1_000_000;

export function Primici({ x }: X) {
  const [godina, odaberi] = usePamti("godina", OVA), p = usePodaci<GodinaPrimitaka>(`${x.api}/ulaganja/primici${upit({ godina })}`), [mijenja, otvori] = useState<string | null>(null), [trazi, postavi] = usePamti("trazi", ""), s = useSlanje();
  const smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}`;
  const poredak = useRedoslijed((y: RedakPrimitka) => ({ datum: y.datum, vrsta: tr(VRSTE_PRIMITAKA[y.vrsta].naziv), imovina: y.naziv ?? y.oznaka ?? "", bruto: y.bruto }), "-datum");
  const gotovo = () => { otvori(null); p.osvjezi(); x.osvjezi(); };
  return (
    <>
      <div className="bar"><h1>{tr("Dividende i kamate")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži oznaku ili naziv")} aria-label={tr("Traži primitak")} value={trazi} onChange={(e) => postavi(e.target.value)} /><Ispis x={x} />
        {smije && <Radnja ikona="nova" className="go nova" naziv={tr("Dodaj")} aria-expanded={mijenja === "novo"} onClick={() => otvori(mijenja === "novo" ? null : "novo")} />}</div></div>
      <div className="raz bez-ispisa"><div className="seg">{Array.from({ length: 5 }, (_, i) => OVA - i).map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => odaberi(g)}>{g}</button>)}</div></div>
      {mijenja === "novo" && <PrimitakObrazac x={x} gotovo={gotovo} zatvori={() => otvori(null)} />}
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{(d) => {
        const ceka = d.primici.filter((y) => !y.potvrdeno), m = d.primici.find((y) => y.id === mijenja), v = d.primici.filter((y) => odgovara(`${y.oznaka ?? ""} ${y.naziv ?? ""} ${tr(VRSTE_PRIMITAKA[y.vrsta].naziv)}`, trazi)).reverse();
        return (
          <>
            {m && <PrimitakObrazac key={m.id} x={x} p={m} gotovo={gotovo} zatvori={() => otvori(null)} />}
            {smije && ceka.length > 0 && <div className="pitanje razmak bar"><span>{tr`Čeka potvrdu: ${ceka.length}. Predložio korisnik ${ceka[0]!.predlozio}.`}</span><button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/ulaganja/primici/potvrdi`, { primici: ceka.map((y) => y.id) }); gotovo(); })}>{tr("Potvrdi sve")}</button></div>}
            {!d.primici.length ? <p className="mut">{tr`U ${d.godina}. nema dividendi ni kamata.`} {smije && <a href={`${put}/platforme`}>{tr("Učitajte izvod s platforme")}</a>}</p> : (
              <>
                {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((y) => <li key={y}>{tr(y)}</li>)}</ul>}
                <div className="brojke"><div><strong>{ispisi(d.dividende)}</strong>{tr("dividende")}</div><div><strong>{ispisi(d.kamate)}</strong>{tr("kamate")}</div><div><strong>{d.porez === null ? tr("Nepoznato") : ispisi(d.porez)}</strong>{tr("porez")}</div></div>
                {d.dani.length > 0 && <>
                  <h2>{tr("JOPPD")}</h2>
                  <p className="mut razmak">{tr("Na ovo vani nije plaćen porez. Za svaki dan primitka predaje se zaseban JOPPD i plaća porez u roku 30 dana, pa se ne može čekati kraj godine.")}</p>
                  <table className="stack"><thead><tr><th>{tr("Dan primitka")}</th><th className="n">{tr("Iznos")}</th><th className="n">{tr("Porez")}</th><th>{tr("Rok")}</th><th /></tr></thead>
                    <tbody>{d.dani.map((y) => <tr key={y.dan}><td data-l={tr("Dan primitka")}><a href={`${put}/dividende/joppd:${y.dan}`}>{datum(y.dan)}</a></td><Iznos oznaka={tr("Iznos")} c={y.bruto} nula />{y.porez === null ? <td className="n" data-l={tr("Porez")}>{tr("Nepoznato")}</td> : <Iznos oznaka={tr("Porez")} c={y.porez} nula />}
                      <td data-l={tr("Rok")}>{y.prijavljeno ? tr`Predano ${datum(y.prijavljeno)}` : y.rok < danas() ? <span className="istaknuto">{tr`${datum(y.rok)}, rok je prošao`}</span> : datum(y.rok)}</td><td className="n" data-l=""><a href={`${put}/dividende/joppd:${y.dan}`}>{y.prijavljeno ? tr("Otvori") : tr("Pripremi JOPPD")}</a></td></tr>)}</tbody></table></>}
                {d.inoDoh && <>
                  <h2 className="razmak-gore">{tr("INO-DOH")}</h2>
                  <p className="mut razmak">{tr`Na ovo je porez već plaćen vani, pa se uračunava. INO-IZJAVU podnesite do ${datum(d.inoDoh.rokIzjave)}, osam dana od prvog takvog primitka, a INO-DOH do ${datum(d.inoDoh.rok)}. Dodatni porez određuje Porezna uprava rješenjem. Treba joj potvrda o plaćenom porezu, a priznaje najviše stopu iz ugovora s tom državom.`}</p>
                  <table className="stack"><thead><tr><th>{tr("Datum")}</th><th>{tr("Primitak")}</th><th>{tr("Država")}</th><th className="n">{tr("Prije poreza")}</th><th className="n">{tr("Porez vani")}</th><th className="n">{tr("Uračunava se")}</th><th className="n">{tr("Ostaje platiti")}</th></tr></thead>
                    <tbody>{d.inoDoh.redci.map((y) => <tr key={y.id}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Primitak")}>{y.naziv}<small>{tr(VRSTE_PRIMITAKA[y.vrsta].naziv)}</small></td><td data-l={tr("Država")}>{y.drzava ?? <span className="istaknuto">{tr("Nedostaje")}</span>}</td><Iznos oznaka={tr("Prije poreza")} c={y.bruto} nula /><Iznos oznaka={tr("Porez vani")} c={y.porezVan} nula /><Iznos oznaka={tr("Uračunava se")} c={y.priznato} nula /><Iznos oznaka={tr("Ostaje platiti")} c={y.razlika} nula /></tr>)}</tbody>
                    <tfoot><tr><td colSpan={3}>{tr("Ukupno")}</td><Iznos oznaka={tr("Prije poreza")} c={d.inoDoh.bruto} nula /><Iznos oznaka={tr("Porez vani")} c={d.inoDoh.porezVan} nula /><Iznos oznaka={tr("Uračunava se")} c={d.inoDoh.priznato} nula /><Iznos oznaka={tr("Ostaje platiti")} c={d.inoDoh.razlika} nula /></tr></tfoot></table></>}
                <h2 className="razmak-gore">{tr("Primljeno")}</h2>
                {!v.length ? <p className="mut">{tr("Nema takvog primitka.")}</p> : (
                  <table className="stack dan-prvi"><thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="vrsta">{tr("Vrsta")}</Stupac><Stupac r={poredak} po="imovina">{tr("Imovina")}</Stupac><th className="n">{tr("Primljeno")}</th><th className="n">{tr("Porez vani")}</th><Stupac r={poredak} po="bruto" n>{tr("Prije poreza, EUR")}</Stupac><th>{tr("Prijava")}</th>{smije && <th />}</tr></thead>
                    <tbody>{poredak.slozi(v).map((y) => <tr key={y.id}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Vrsta")}>{tr(VRSTE_PRIMITAKA[y.vrsta].naziv)}{!y.potvrdeno && <small className="istaknuto">{tr("Čeka potvrdu")}</small>}</td><td data-l={tr("Imovina")}>{y.naziv ?? y.oznaka}{y.naziv && y.oznaka && <small>{y.oznaka}</small>}</td>
                      <td className="n" data-l={tr("Primljeno")}>{ispisi(y.primljeno)} {y.valuta}</td><td className="n" data-l={tr("Porez vani")}>{y.porezVan === null ? "?" : y.porezVan ? `${ispisi(y.porezVan)} ${y.valuta}` : ""}</td><Iznos oznaka={tr("Prije poreza, EUR")} c={y.bruto} nula />
                      <td data-l={tr("Prijava")}>{y.nacin === "nepoznato" ? <span className="istaknuto">{tr(NACINI_PRIJAVE[y.nacin])}</span> : tr(NACINI_PRIJAVE[y.nacin])}</td>{smije && <td className="n" data-l=""><Radnja ikona="postavke" naziv={tr("Izmijeni")} className="uzrub" onClick={() => { otvori(y.id); scrollTo(0, 0); }} /></td>}</tr>)}</tbody></table>)}
              </>)}
          </>);
      }}</Ucitano>
    </>
  );
}

function PrimitakObrazac({ x, p, gotovo, zatvori }: X & { p?: RedakPrimitka; gotovo: () => void; zatvori: () => void }) {
  const s = useSlanje(), [vrsta, odaberi] = useState<VrstaPrimitka>(p?.vrsta ?? "dividenda"), [valuta, upisiValutu] = useState(p?.valuta ?? "EUR"), [drzava, uDrzavu] = useState(p?.drzava ?? "");
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      s.salji(async () => {
        const b = (t: string | undefined, d: number, sto: string) => { const n = procitaj(t ?? "", d); if (n === null) throw new Error(tr`${sto} upišite kao 1.234,56.`); return n; };
        await posalji(`${x.api}/ulaganja/primici`, {
          id: p?.id, datum: f.datum, vrsta, oznaka: ili(f.oznaka), naziv: ili(f.naziv), drzava: drzava || undefined, valuta, primljeno: b(f.primljeno, 2, tr("Primljeno")), porezVan: ili(f.porezVan) ? b(f.porezVan, 2, tr("Porez plaćen vani")) : null,
          tecaj: valuta === "EUR" ? EURO : b(f.tecaj, 6, tr("Tečaj")), izuzeto: f.izuzeto === "on" || undefined, referenca: p?.referenca, napomena: ili(f.napomena),
        });
        gotovo();
      });
    }}>
      <div className="seg">{Object.entries(VRSTE_PRIMITAKA).map(([v, n]) => <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => odaberi(v as VrstaPrimitka)}>{tr(n.naziv)}</button>)}</div>
      <div className="cetiri"><Polje naziv={tr("Dan primitka")} name="datum" type="date" defaultValue={p?.datum ?? danas()} max={danas()} required /><Polje naziv={tr("Oznaka ili ISIN")} name="oznaka" defaultValue={p?.oznaka} maxLength={30} /><Drzava naziv={tr("Država izvora")} vrijednost={drzava} promijeni={uDrzavu} prazno={tr("Nije upisano")} /></div>
      <Polje naziv={tr("Naziv")} name="naziv" defaultValue={p?.naziv} maxLength={200} />
      <div className="cetiri"><Polje naziv={tr("Primljeno")} name="primljeno" className="desno" inputMode="decimal" defaultValue={p ? ispisi(p.primljeno) : ""} required /><Polje naziv={tr("Porez plaćen vani")} name="porezVan" className="desno" inputMode="decimal" defaultValue={p && p.porezVan !== null ? ispisi(p.porezVan) : ""} />
        <Polje naziv={tr("Valuta")} value={valuta} maxLength={3} pattern="[A-Z]{3}" title={tr("Tri slova, na primjer USD")} onChange={(e) => upisiValutu(e.target.value.toUpperCase())} required />
        {valuta !== "EUR" && <Polje naziv={tr`Koliko ${valuta} vrijedi 1 euro`} name="tecaj" className="desno" inputMode="decimal" defaultValue={p && p.valuta !== "EUR" ? ispisi(p.tecaj, 6) : ""} required />}</div>
      <p className="mut">{tr("Primljeno je ono što je sjelo na račun, nakon poreza koji je zadržan vani. Ako poreza nije bilo, upišite 0. Prazno znači da još ne znate.")}</p>
      <label className="kvacica"><input type="checkbox" name="izuzeto" defaultChecked={p?.izuzeto} /> {tr("Ne oporezuje se, na primjer kamata na obveznice")}</label>
      <Polje naziv={tr("Napomena")} name="napomena" defaultValue={p?.napomena} maxLength={500} />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{p && !p.potvrdeno ? tr("Spremi i potvrdi") : tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />
        {p && <button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/ulaganja/primici/${p.id}/obrisi`); gotovo(); })}>{tr("Obriši")}</button>}</div>
    </form>
  );
}

export function JoppdPrimitaka({ x, dan }: X & { dan: string }) {
  const s = useSlanje(), g = usePodaci<GodinaPrimitaka>(`${x.api}/ulaganja/primici${upit({ godina: dan.slice(0, 4) })}`), d = g.podaci?.dani.find((y) => y.dan === dan);
  return <JoppdOsobe x={x} naslov={tr`JOPPD za primitke ${datum(dan)}`} put={`${x.api}/ulaganja/primici/joppd`} upiti={{ dan }}>{() => (
    <>
      {d && !d.prijavljeno && <p className="razmak">{tr`Rok za predaju i uplatu je ${datum(d.rok)}. Datoteku učitajte u ePoreznu ili podatke prepišite u obrazac.`}</p>}
      {d && x.tvrtka.razina === "knjizi" && <div className="pitanje razmak bar"><span>{d.prijavljeno ? tr`Označeno kao predano ${datum(d.prijavljeno)}.` : tr("Kad ga predate u ePoreznoj, označite to ovdje. Aldo sam ništa ne predaje.")}</span>
        <button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/ulaganja/primici/joppd/predan`, { dan, predan: !d.prijavljeno }); g.osvjezi(); })}>{d.prijavljeno ? tr("Ukloni oznaku") : tr("Označi kao predano")}</button></div>}
      <Greska>{s.greska}</Greska>
    </>)}</JoppdOsobe>;
}

interface Datoteka { naziv: string; sadrzaj: string }
export function Platforme({ x }: X) {
  const popis = usePodaci<{ id: string; naziv: string; uputa: string }[]>(`${x.api}/ulaganja/platforme`), s = useSlanje(), [nad, postaviNad] = useState(false), [izvod, postavi] = useState<{ d: Datoteka; p: PregledIzvodaPlatforme } | null>(null), [poruka, javi] = useState("");
  const citaj = (f: File | undefined) => { if (f) s.salji(async () => {
    javi("");
    const d = { naziv: f.name, sadrzaj: uBase64(new Uint8Array(await f.arrayBuffer())) };
    postavi({ d, p: await posalji<PregledIzvodaPlatforme>(`${x.api}/ulaganja/platforme/pregled`, { datoteka: d }) });
  }); };
  return (
    <>
      <h1 className="razmak">{tr("Izvodi platformi")}</h1>
      {izvod ? <Pregled key={izvod.d.naziv + izvod.d.sadrzaj.length} x={x} {...izvod} zatvori={() => postavi(null)} gotovo={(p) => { postavi(null); javi(p); x.osvjezi(); }} /> : (
        <>
          {poruka && <p role="status" className="dobro razmak">{poruka} <a href={`#/t/${x.tvrtka.id}/dobici`}>{tr("Kapitalni dobici")}</a>, <a href={`#/t/${x.tvrtka.id}/dividende`}>{tr("Dividende i kamate")}</a></p>}
          {x.tvrtka.razina === "knjizi" && <div className={nad ? "pusti nad" : "pusti"} onDragOver={(e) => { e.preventDefault(); postaviNad(true); }} onDragLeave={() => postaviNad(false)} onDrop={(e) => { e.preventDefault(); postaviNad(false); citaj(e.dataTransfer.files[0]); }}>
            <label>{s.zauzet ? tr("Čitam izvod i tražim tečajeve") : tr("Povucite ovamo izvod s platforme (.csv ili .xlsx) ili ga odaberite. Aldo sam prepoznaje platformu, a prije spremanja pokazuje što je pročitao.")}<br />
              <input type="file" accept=".csv,.xlsx" disabled={s.zauzet} onChange={(e) => { citaj(e.target.files?.[0]); e.target.value = ""; }} /></label></div>}
          <Greska>{s.greska}</Greska>
          <Ucitano p={popis}>{(d) => <><h2 className="razmak-gore">{tr("Koji izvod preuzeti")}</h2><dl className="popis-uputa">{d.map((y) => <div key={y.id} className="razmak"><dt><strong>{y.naziv}</strong></dt><dd>{tr(y.uputa)}</dd></div>)}</dl></>}</Ucitano>
          <p className="mut">{tr("Uzmite izvod od otvaranja računa, jer nabavna cijena ovisi o svim ranijim kupnjama. Isti izvod smijete učitati više puta, ono što je već upisano preskače se. Ako imate drugu platformu, dajte izvod Claudeu.")}</p>
        </>)}
    </>
  );
}

function Pregled({ x, d, p, zatvori, gotovo }: X & { d: Datoteka; p: PregledIzvodaPlatforme; zatvori: () => void; gotovo: (poruka: string) => void }) {
  const s = useSlanje(), novi = p.poslovi.filter((y) => y.stanje !== "upisano"), primici = p.primici.filter((y) => y.stanje !== "upisano"), svi = [...novi, ...primici], upisano = p.poslovi.length + p.primici.length - svi.length;
  const [bez, postaviBez] = useState(() => new Set(svi.filter((y) => y.stanje === "mozda").map((y) => y.referenca))), mozda = svi.filter((y) => y.stanje === "mozda").length;
  const prebaci = (r: string) => { const n = new Set(bez); if (!n.delete(r)) n.add(r); postaviBez(n); }, uvozi = svi.length - bez.size, provjeri = [...new Set(novi.flatMap((y) => y.provjeri ?? []))];
  const kvacica = (y: { referenca: string; datum: string; stanje: string }, sto: string) => <td data-l=""><input type="checkbox" aria-label={tr`Upiši ${sto}, ${datum(y.datum)}`} checked={!bez.has(y.referenca)} onChange={() => prebaci(y.referenca)} /></td>;
  const upisi = (e: React.FormEvent<HTMLFormElement>) => {
    const f = polja(e);
    s.salji(async () => {
      const tecajevi = p.bezTecaja.flatMap((t) => {
        const u = f[`${t.valuta}|${t.datum}`];
        if (!ili(u)) return [];
        const tecaj = procitaj(u!, 6);
        if (!tecaj) throw new Error(tr`${tr("Tečaj")} upišite kao 1.234,56.`);
        return [{ ...t, tecaj }];
      });
      const i = await posalji<{ poslova: number; primitaka: number }>(`${x.api}/ulaganja/platforme/uvoz`, { datoteka: d, tecajevi, bez: [...bez] });
      gotovo(tr`Upisano poslova: ${i.poslova}, dividendi i kamata: ${i.primitaka}.`);
    });
  };
  return (
    <form className="stackv" onSubmit={upisi}>
      <h2>{p.naziv}{p.od && p.do && <small className="mut"> {datum(p.od)} – {datum(p.do)}</small>}</h2>
      <p>{tr`Novo: poslova ${novi.length}, dividendi i kamata ${primici.length}.`}{upisano > 0 && <> {tr`Već upisano: ${upisano}.`}</>}{p.bezUcinka > 0 && <> {tr`Uplata, isplata i premještanja koji ne utječu na porez: ${p.bezUcinka}.`}</>}</p>
      {(mozda > 0 || provjeri.length > 0) && <ul className="pitanje upozorenja">
        {mozda > 0 && <li>{tr`Isti dan i isti iznos već postoje u popisu: ${mozda}. Nisu označeni, da se posao ne upiše dvaput.`}</li>}
        {provjeri.map((k) => <li key={k}>{tr(PROVJERITE[k])}: {[...new Set(novi.filter((y) => y.provjeri === k).map((y) => y.oznaka))].join(", ")}</li>)}</ul>}
      {p.rucno.length > 0 && <details open><summary>{tr`Ovo upišite sami: ${p.rucno.length}`}</summary>
        <table className="stack"><thead><tr><th>{tr("Redak")}</th><th>{tr("Iz izvoda")}</th><th>{tr("Zašto")}</th></tr></thead><tbody>{p.rucno.map((y) => <tr key={y.redak}><td data-l={tr("Redak")}>{y.redak}</td><td data-l={tr("Iz izvoda")}>{y.opis}</td><td data-l={tr("Zašto")}>{tr(RAZLOZI[y.razlog])}</td></tr>)}</tbody></table></details>}
      {p.bezTecaja.length > 0 && <fieldset><legend>{tr("Tečajevi koje treba upisati")}</legend>
        <p className="mut razmak">{tr`Izvor tečaja (${p.izvorTecaja}) sada ih nije dao. Pokušajte kasnije ili upišite koliko valute vrijedi 1 euro na taj dan.`}</p>
        <div className="cetiri">{p.bezTecaja.map((t) => <Polje key={t.valuta + t.datum} naziv={`${t.valuta}, ${datum(t.datum)}`} name={`${t.valuta}|${t.datum}`} className="desno" inputMode="decimal" />)}</div></fieldset>}
      {novi.length > 0 && <details open={novi.length <= 30}><summary>{tr`Kupnje i prodaje: ${novi.length}`}</summary>
        <table className="stack"><thead><tr><th /><th>{tr("Datum")}</th><th>{tr("Vrsta")}</th><th>{tr("Imovina")}</th><th className="n">{tr("Komada")}</th><th className="n">{tr("Iznos")}</th><th className="n">{tr("Naknade")}</th><th className="n">{tr("Tečaj")}</th></tr></thead>
          <tbody>{novi.map((y) => <tr key={y.referenca}>{kvacica(y, y.oznaka)}<td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Vrsta")}>{tr(VRSTE_ULAGANJA[y.vrsta])}{y.stanje === "mozda" && <small className="istaknuto">{tr("Možda već upisano")}</small>}</td><td data-l={tr("Imovina")}>{y.oznaka}{y.naziv && <small>{y.naziv}</small>}</td><td className="n" data-l={tr("Komada")}>{komada(y.komada)}</td>
            <td className="n" data-l={tr("Iznos")}>{y.uOznaka ? tr`za ${komada(y.uKomada!)} ${y.uOznaka}` : y.iznos ? `${ispisi(y.iznos)} ${y.valuta}` : ""}</td><Iznos oznaka={tr("Naknade")} c={y.trosak} /><td className="n" data-l={tr("Tečaj")}>{y.valuta === "EUR" ? "" : y.tecaj ? ispisi(y.tecaj, 6) : "?"}</td></tr>)}</tbody></table></details>}
      {primici.length > 0 && <details open={primici.length <= 30}><summary>{tr`Dividende i kamate: ${primici.length}`}</summary>
        <table className="stack"><thead><tr><th /><th>{tr("Datum")}</th><th>{tr("Vrsta")}</th><th>{tr("Imovina")}</th><th className="n">{tr("Primljeno")}</th><th className="n">{tr("Porez vani")}</th><th className="n">{tr("Tečaj")}</th></tr></thead>
          <tbody>{primici.map((y) => <tr key={y.referenca}>{kvacica(y, tr(VRSTE_PRIMITAKA[y.vrsta].naziv))}<td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Vrsta")}>{tr(VRSTE_PRIMITAKA[y.vrsta].naziv)}{y.stanje === "mozda" && <small className="istaknuto">{tr("Možda već upisano")}</small>}</td><td data-l={tr("Imovina")}>{y.naziv ?? y.oznaka}</td>
            <td className="n" data-l={tr("Primljeno")}>{ispisi(y.primljeno)} {y.valuta}</td><td className="n" data-l={tr("Porez vani")}>{y.porezVan === null ? "?" : y.porezVan ? ispisi(y.porezVan) : ""}</td><td className="n" data-l={tr("Tečaj")}>{y.valuta === "EUR" ? "" : y.tecaj ? ispisi(y.tecaj, 6) : "?"}</td></tr>)}</tbody></table>
        {primici.some((y) => y.porezVan === null) && <p className="mut">{tr("Upitnik znači da izvod ne govori koliko je poreza zadržano vani. Upišite ga poslije na ekranu Dividende i kamate, prema godišnjem poreznom izvješću platforme.")}</p>}</details>}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet || !uvozi}>{tr`Upiši označeno (${uvozi})`}</button><Radnja ikona="prekini" naziv={tr("Odustani")} disabled={s.zauzet} onClick={zatvori} /></div>
    </form>
  );
}
