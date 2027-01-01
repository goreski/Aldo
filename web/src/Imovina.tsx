import { useState } from "react";
import {
  izlaz, type Nabava, type ObracunSredstva, PRAG, RAZLOZI, type RazlogIzlaza, type RedAmortizacije, type RedObracuna, type RedRegistra, SKUPINE, type Skupina, type Sredstvo,
} from "../../src/imovina.ts";
import type { Dopuna } from "../../src/dopune.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Stavka } from "../../src/knjige.ts";
import { ZADANA_IMOVINE, ZADANA_IZLAZA, zadanaAmortizacija } from "../../src/zadanaKonta.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst, Stavke, sutra, uIzbor, uobicajena } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, odgovara } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { tr } from "./jezik.ts";
import { usePamti, vratiSeNa } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
interface Popis { sredstva: RedRegistra[]; upozorenja: string[] }
const mjesec = (m: string) => `${Number(m.slice(5))}/${m.slice(0, 4)}`;
const posto = (stopa: number) => `${ispisi(stopa, 2, 0)} %`;
const ili = (t: string | undefined) => t?.trim() || undefined;
const stanjeSredstva = (s: Sredstvo) => (!s.potvrdeno ? tr("Čeka potvrdu") : izlaz(s) ? tr(RAZLOZI[izlaz(s)!.razlog!]) : !s.datumUporabe ? tr("Nije u uporabi") : null);

export function Imovina({ x }: X) {
  const [dan, postaviDan] = usePamti("dan", danas()), [trazi, postavi] = usePamti("trazi", ""), [novo, otvori] = useState<"prazno" | Nabava | null>(null), s = useSlanje();
  const p = usePodaci<Popis>(`${x.api}/imovina${upit({ naDan: dan })}`), nabave = usePodaci<Nabava[]>(`${x.api}/imovina/nabave`), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}/imovina`;
  const poredak = useRedoslijed((y: Popis["sredstva"][number]) => ({ broj: y.inventarniBroj, naziv: y.naziv, uporaba: y.datumUporabe, stopa: y.godisnjaStopa, nabavna: y.nabavna, ispravak: y.ispravak, sadasnja: y.sadasnja }), "broj");
  const osvjezi = () => { otvori(null); p.osvjezi(); nabave.osvjezi(); };
  return (
    <>
      <div className="bar"><h1>{tr("Dugotrajna imovina")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži naziv ili broj")} aria-label={tr("Traži sredstvo")} value={trazi} onChange={(e) => postavi(e.target.value)} />
        {smije && <Radnja ikona="nova" className="go nova" naziv={tr("Novo sredstvo")} aria-expanded={novo === "prazno"} onClick={() => otvori(novo ? null : "prazno")} />}<Ispis x={x} />
        <a className="gumb" href={`${put}/amortizacija`}>{tr("Amortizacija")}</a></div></div>
      <Ucitano p={p}>{({ sredstva, upozorenja }) => {
        const ceka = sredstva.filter((y) => !y.potvrdeno), u = sredstva.filter((y) => y.potvrdeno && !y.isknjizeno && odgovara(`${y.inventarniBroj} ${y.naziv} ${y.mjesto ?? ""}`, trazi)), bivsa = sredstva.filter((y) => y.isknjizeno && odgovara(`${y.inventarniBroj} ${y.naziv}`, trazi));
        const zbroj = (k: "nabavna" | "ispravak" | "sadasnja") => u.reduce((a, y) => a + y[k], 0);
        return (
          <>
            {novo && <SredstvoObrazac key={novo === "prazno" ? "" : novo.racunId + novo.stavkaRacuna} x={x} sva={sredstva} nabava={novo === "prazno" ? undefined : novo} zatvori={() => otvori(null)} gotovo={osvjezi} />}
            {!novo && smije && (nabave.podaci?.length ?? 0) > 0 && (
              <section className="razmak bez-ispisa"><h2>{tr("Kupljeno, a nije u popisu")}</h2><ul className="redovi">{nabave.podaci!.map((n) => (
                <li key={n.racunId + n.stavkaRacuna}><span>{n.opis}<span className="mut">, {n.partner}{tr`, račun ${n.oznaka} od`} {datum(n.datum)}</span></span><span className="act">{ispisi(n.iznos)}<Radnja ikona="nova" naziv={tr("Dodaj u popis")} className="krajnji" onClick={() => otvori(n)} /></span></li>))}</ul></section>)}
            {ceka.length > 0 && (
              <section className="razmak bez-ispisa"><div className="bar"><h2>{tr("Čeka potvrdu")}</h2>{smije && <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/imovina/potvrdi`, { sredstva: ceka.map((y) => y.id) }); osvjezi(); })}>{tr("Potvrdi sve")}</button>}</div>
                <ul className="redovi">{ceka.map((y) => <li key={y.id}><span><a href={`${put}/${y.id}`}>{y.inventarniBroj} {y.naziv}</a><span className="mut">, {posto(y.godisnjaStopa)}{tr(", predložio korisnik")} {y.predlozio}</span></span><span>{ispisi(y.nabavna)}</span></li>)}</ul></section>)}
            <Greska>{s.greska}</Greska>
            <div className="raz"><div className="brojke bez-razmaka"><div><strong>{ispisi(zbroj("nabavna"))}</strong>{tr("nabavna vrijednost")}</div><div><strong>{ispisi(zbroj("ispravak"))}</strong>{tr("otpisano")}</div><div><strong>{ispisi(zbroj("sadasnja"))}</strong>{tr("sadašnja vrijednost")}</div></div>
              <Polje naziv={tr("Na dan")} type="date" value={dan} onChange={(e) => e.target.value && postaviDan(e.target.value)} /></div>
            <p className="samo-ispis">{tr("Na dan")} {datum(dan)}</p>
            {upozorenja.length > 0 && <ul className="pitanje upozorenja">{upozorenja.map((y) => <li key={y}>{tr(y)}</li>)}</ul>}
            {!u.length ? <p className="mut">{sredstva.length ? tr("Nema takvog sredstva.") : tr("Popis imovine je prazan.")}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="broj">{tr("Broj")}</Stupac><Stupac r={poredak} po="naziv">{tr("Naziv")}</Stupac><Stupac r={poredak} po="uporaba">{tr("U uporabi od")}</Stupac><Stupac r={poredak} po="stopa" n>{tr("Stopa")}</Stupac><Stupac r={poredak} po="nabavna" n>{tr("Nabavna")}</Stupac><Stupac r={poredak} po="ispravak" n>{tr("Otpisano")}</Stupac><Stupac r={poredak} po="sadasnja" n>{tr("Sadašnja")}</Stupac></tr></thead>
                <tbody>{poredak.slozi(u).map((y) => <tr key={y.id}><td data-l={tr("Broj")}>{y.inventarniBroj}</td><td data-l={tr("Naziv")}><a href={`${put}/${y.id}`}>{y.naziv}</a>{y.mjesto && <small>{y.mjesto}</small>}</td><td data-l={tr("U uporabi")}>{y.datumUporabe ? datum(y.datumUporabe) : <span className="mut">{tr("Nije u uporabi")}</span>}</td>
                  <td className="n" data-l={tr("Stopa")}>{y.godisnjaStopa ? posto(y.godisnjaStopa) : ""}</td><Iznos oznaka={tr("Nabavna")} c={y.nabavna} nula /><Iznos oznaka={tr("Otpisano")} c={y.ispravak} /><Iznos oznaka={tr("Sadašnja")} c={y.sadasnja} nula /></tr>)}</tbody>
                <tfoot><tr><td data-l="" colSpan={4}>{tr("Ukupno")}</td><Iznos oznaka={tr("Nabavna")} c={zbroj("nabavna")} nula /><Iznos oznaka={tr("Otpisano")} c={zbroj("ispravak")} nula /><Iznos oznaka={tr("Sadašnja")} c={zbroj("sadasnja")} nula /></tr></tfoot></table>)}
            {bivsa.length > 0 && <section className="razmak-gore"><h2>{tr("Isknjiženo")}</h2><ul className="redovi">{bivsa.map((y) => <li key={y.id}><span><a href={`${put}/${y.id}`}>{y.inventarniBroj} {y.naziv}</a><span className="mut">, {stanjeSredstva(y)?.toLowerCase()} {datum(y.isknjizeno!)}</span></span><span className="mut">{ispisi(y.nabavna)}</span></li>)}</ul></section>}
          </>
        );
      }}</Ucitano>
    </>
  );
}

function SredstvoObrazac({ x, sva, s: staro, pocetno: p, nabava, zatvori, gotovo }: X & { sva: Sredstvo[]; s?: Sredstvo; pocetno?: Partial<Sredstvo>; nabava?: Nabava; zatvori?: () => void; gotovo: () => void | Promise<void> }) {
  const s = useSlanje(), pocetna = (staro ?? p)?.skupina ?? "oprema", zakljucano = !!staro?.knjizenja.length;
  const uzor = (sk: Skupina, konto?: string) => [...sva].reverse().find((y) => (konto ? y.konto === konto : y.skupina === sk));
  const uzKonto = (konto: string) => ({ kontoIspravka: "", kontoAmortizacije: "", ...(x.tvrtka.vrsta !== "proracunski" && zadanaAmortizacija(x.konta, konto)) });
  const konta = (y: Sredstvo | undefined, sk: Skupina, zadan?: string) => {
    if (y) return { konto: y.konto, kontoIspravka: y.kontoIspravka ?? "", kontoAmortizacije: y.kontoAmortizacije ?? "" };
    const konto = zadan ?? uobicajena(x, ZADANA_IMOVINE)[sk] ?? "";
    return { konto, ...uzKonto(konto) };
  };
  const [skupina, odaberiSkupinu] = useState<Skupina>(pocetna), [stopa, upisiStopu] = useState(ispisi((staro ?? p)?.godisnjaStopa ?? SKUPINE[pocetna].stopa, 2, 0)), [nabavna, upisiNabavnu] = useState(() => { const v = (staro ?? p)?.nabavna ?? nabava?.iznos; return v === undefined ? "" : ispisi(v); });
  const [k, promijeni] = useState(() => { const k = konta(staro ?? uzor(pocetna, p?.konto ?? nabava?.konto), pocetna, p?.konto ?? nabava?.konto); return { ...k, kontoIspravka: p?.kontoIspravka ?? k.kontoIspravka, kontoAmortizacije: p?.kontoAmortizacije ?? k.kontoAmortizacije }; }), n = SKUPINE[skupina], c = procitaj(nabavna), st = procitaj(stopa);
  const broj = (staro ?? p)?.inventarniBroj ?? String(Math.max(0, ...sva.map((y) => Number(/^\d+$/.exec(y.inventarniBroj)?.[0] ?? 0))) + 1).padStart(4, "0");
  const izborKonta = (id: keyof typeof k, naziv: string) => <Izbor obavezno naziv={naziv} vrijednost={k[id]} mogucnosti={uIzbor(x.konta)} promijeni={(v) => promijeni({ ...k, [id]: v, ...(id === "konto" && !staro && uzKonto(v)) })} />;
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      s.salji(async () => {
        if (!c || st === null) throw new Error(tr("Brojeve upišite kao 1.234,56."));
        const ranije = zakljucano ? staro!.ranijeOtpisano ?? 0 : procitaj(f.ranijeOtpisano ?? "");
        if (ranije === null) throw new Error(tr("Ranije otpisani iznos upišite kao 1.234,56."));
        await posalji(`${x.api}/imovina/sredstva`, {
          id: staro?.id, inventarniBroj: f.inventarniBroj, naziv: f.naziv, skupina, godisnjaStopa: st, nabavna: c, mjesto: ili(f.mjesto), napomena: ili(f.napomena),
          datumNabave: zakljucano ? staro!.datumNabave : f.datumNabave, datumUporabe: zakljucano ? staro!.datumUporabe : ili(f.datumUporabe), ranijeOtpisano: ranije || undefined, ranijeDo: zakljucano ? staro!.ranijeDo : ili(f.ranijeDo),
          konto: k.konto, kontoIspravka: ili(k.kontoIspravka), kontoAmortizacije: ili(k.kontoAmortizacije), racunId: (staro ?? p)?.racunId ?? nabava?.racunId, stavkaRacuna: (staro ?? p)?.stavkaRacuna ?? nabava?.stavkaRacuna,
        });
        await gotovo();
      });
    }}>
      {nabava && <p className="mut">{tr("Račun")} {nabava.oznaka}, {nabava.partner}{!nabava.partner.endsWith(".") && "."} {tr("Ako je kupljeno više komada, upišite vrijednost jednoga, a ostatak će se ponuditi za sljedeći.")}</p>}
      <div className="cetiri"><Polje naziv={tr("Inventarni broj")} name="inventarniBroj" defaultValue={broj} maxLength={30} required /><Upis naziv={tr("Mjesto")} izvor={`${x.api}/prijedlozi/mjesto-imovine`} name="mjesto" defaultValue={(staro ?? p)?.mjesto} maxLength={200} /></div>
      <Upis naziv={tr("Naziv")} izvor={`${x.api}/prijedlozi/naziv-imovine`} name="naziv" defaultValue={(staro ?? p)?.naziv ?? nabava?.opis} maxLength={300} autoFocus required />
      <div className="dio"><Izbor naziv={tr("Porezna skupina")} vrijednost={skupina} mogucnosti={Object.entries(SKUPINE).map(([id, y]) => ({ id, naziv: tr(y.naziv) }))} promijeni={(v) => {
        const nova = v as Skupina, y = uzor(nova);
        odaberiSkupinu(nova);
        upisiStopu(ispisi(SKUPINE[nova].stopa, 2, 0));
        if (!staro && !nabava) promijeni(konta(y, nova));
      }} /><Polje naziv={tr("Godišnja stopa, %")} className="desno" inputMode="decimal" value={stopa} required aria-invalid={st === null || st > 10_000} onChange={(e) => upisiStopu(e.target.value)} /></div>
      {st !== null && st > 2 * n.stopa && <p className="istaknuto">{tr`Porezno se priznaje najviše ${posto(2 * n.stopa)}. Razlika uvećava osnovicu poreza na dobit.`}</p>}
      {zakljucano ? <p className="mut">{tr("Vrijednost, datumi i konta ne mijenjaju se nakon prvog obračuna. Nova stopa vrijedi za mjesece koji još nisu obračunati.")}</p> : <>
        <div className="cetiri"><Polje naziv={tr("Nabavna vrijednost")} className="desno" inputMode="decimal" value={nabavna} aria-invalid={c === null} onChange={(e) => upisiNabavnu(e.target.value)} required />
          <Polje naziv={tr("Datum nabave")} name="datumNabave" type="date" defaultValue={(staro ?? p)?.datumNabave ?? nabava?.datum ?? (p ? "" : danas())} required /><Polje naziv={tr("U uporabi od")} name="datumUporabe" type="date" defaultValue={(staro ?? p)?.datumUporabe ?? nabava?.datum ?? (p ? "" : danas())} /></div>
        {!!c && c <= PRAG && <p className="mut">{tr`Predmet do ${ispisi(PRAG)} eura ne mora se voditi kao dugotrajna imovina. Može se odmah knjižiti u trošak.`}</p>}
        <div className="dio">{izborKonta("konto", tr("Konto imovine"))}{!!st && izborKonta("kontoIspravka", tr("Ispravak vrijednosti"))}</div></>}
      {!!st && izborKonta("kontoAmortizacije", tr("Trošak amortizacije"))}
      {!zakljucano && !nabava && <details><summary>{tr("Već se amortizira u drugom programu")}</summary><div className="cetiri razmak-gore"><Polje naziv={tr("Dosad otpisano")} name="ranijeOtpisano" className="desno" inputMode="decimal" defaultValue={(staro ?? p)?.ranijeOtpisano ? ispisi((staro ?? p)!.ranijeOtpisano!) : ""} /><Polje naziv={tr("Zadnji obračunati mjesec")} name="ranijeDo" type="month" defaultValue={(staro ?? p)?.ranijeDo} /></div></details>}
      <Polje naziv={tr("Napomena")} name="napomena" defaultValue={(staro ?? p)?.napomena} maxLength={1000} />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{staro ? staro.potvrdeno ? tr("Spremi") : tr("Spremi i potvrdi") : tr("Dodaj sredstvo")}</button>{zatvori && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />}</div>
    </form>
  );
}

export function DopunaSredstva({ x, d, gotovo }: X & { d: Dopuna; gotovo: () => Promise<void> }) {
  const p = usePodaci<Popis>(`${x.api}/imovina${upit({ naDan: "9999-12-31" })}`);
  return <Ucitano p={p}>{({ sredstva }) => <SredstvoObrazac x={x} sva={sredstva} pocetno={d.podaci as Partial<Sredstvo>} gotovo={gotovo} />}</Ucitano>;
}

export function EkranSredstva({ x, id }: X & { id: string }) {
  const p = usePodaci<Popis>(`${x.api}/imovina${upit({ naDan: "9999-12-31" })}`), s = useSlanje(), [radi, otvori] = useState<"izmjena" | "izlaz" | null>(null), smije = x.tvrtka.razina === "knjizi", put = `/t/${x.tvrtka.id}/imovina`;
  const gotovo = () => { otvori(null); p.osvjezi(); x.osvjezi(); };
  const naziv = new Map(x.konta.map((k) => [k.broj, k.naziv]));
  return <Ucitano p={p}>{({ sredstva }) => {
    const y = sredstva.find((z) => z.id === id);
    if (!y) return <p className="mut">{tr("Sredstvo ne postoji.")}</p>;
    const podaci: [string, string | undefined][] = [
      [tr("Porezna skupina"), tr(SKUPINE[y.skupina].naziv)], [tr("Godišnja stopa"), y.godisnjaStopa ? posto(y.godisnjaStopa) : tr("Ne amortizira se")], [tr("Nabavljeno"), datum(y.datumNabave)], [tr("U uporabi od"), y.datumUporabe && datum(y.datumUporabe)],
      [tr("Konto imovine"), `${y.konto} ${naziv.get(y.konto) ?? ""}`], [tr("Ispravak vrijednosti"), y.kontoIspravka && `${y.kontoIspravka} ${naziv.get(y.kontoIspravka) ?? ""}`], [tr("Trošak amortizacije"), y.kontoAmortizacije && `${y.kontoAmortizacije} ${naziv.get(y.kontoAmortizacije) ?? ""}`],
      [tr("Otpisano u drugom programu"), y.ranijeOtpisano ? tr`${ispisi(y.ranijeOtpisano)}, do ${mjesec(y.ranijeDo!)}` : undefined], [tr("Mjesto"), y.mjesto], [tr("Napomena"), y.napomena],
    ];
    return (
      <>
        <div className="bar"><h1>{y.naziv}</h1><div className="act bez-ispisa">{stanjeSredstva(y) && <span className="mut">{stanjeSredstva(y)}</span>}
          {smije && !y.potvrdeno && <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/imovina/potvrdi`, { sredstva: [id] }); gotovo(); })}>{tr("Potvrdi")}</button>}
          {smije && !izlaz(y) && <Radnja ikona="postavke" naziv={tr("Izmijeni podatke")} aria-expanded={radi === "izmjena"} onClick={() => otvori(radi === "izmjena" ? null : "izmjena")} />}
          {smije && y.potvrdeno && !izlaz(y) && <Radnja ikona="odjava" naziv={tr("Prodaja, rashod ili drugi izlaz")} aria-expanded={radi === "izlaz"} onClick={() => otvori(radi === "izlaz" ? null : "izlaz")} />}
          {smije && !y.knjizenja.length && <Radnja ikona="prekini" naziv={tr("Obriši sredstvo")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/imovina/sredstva/${id}/obrisi`); vratiSeNa(put); })} />}<Ispis x={x} /></div></div>
        <Greska>{s.greska}</Greska>
        {radi === "izmjena" && <SredstvoObrazac x={x} sva={sredstva} s={y} zatvori={() => otvori(null)} gotovo={gotovo} />}
        {radi === "izlaz" && <Izlaz x={x} id={id} zatvori={() => otvori(null)} gotovo={gotovo} />}
        <div className="brojke"><div><strong>{y.inventarniBroj}</strong>{tr("inventarni broj")}</div><div><strong>{ispisi(y.nabavna)}</strong>{tr("nabavna vrijednost")}</div>{!izlaz(y) && <><div><strong>{ispisi(y.ispravak)}</strong>{tr("otpisano")}</div><div><strong>{ispisi(y.sadasnja)}</strong>{tr("sadašnja vrijednost")}</div></>}</div>
        <ul className="redovi razmak">{podaci.filter(([, v]) => v).map(([n, v]) => <li key={n}><span className="mut">{n}</span><span>{v}</span></li>)}
          {y.racunId && <li><span className="mut">{tr("Račun dobavljača")}</span><a href={`#/t/${x.tvrtka.id}/ulazni/${y.racunId}`}>{tr("Otvori račun")}</a></li>}</ul>
        {y.knjizenja.length > 0 && (
          <table className="stack"><thead><tr><th>{tr("Datum")}</th><th>{tr("Knjiženje")}</th><th>{tr("Temeljnica")}</th><th className="n">{tr("Amortizacija")}</th><th className="n">{tr("Porezno nepriznato")}</th></tr></thead>
            <tbody>{[...y.knjizenja].reverse().map((z) => <tr key={z.temeljnica}><td data-l={tr("Datum")}>{datum(z.datum)}</td><td data-l={tr("Knjiženje")}>{z.vrsta === "izlaz" ? tr(RAZLOZI[z.razlog!]) : z.od === z.do ? mjesec(z.do) : tr`${mjesec(z.od!)} do ${mjesec(z.do)}`}{z.napomena && <small>{z.napomena}</small>}</td><td data-l={tr("Temeljnica")}>{z.temeljnica}</td><Iznos oznaka={tr("Amortizacija")} c={z.iznos} /><Iznos oznaka={tr("Nepriznato")} c={z.nepriznato} /></tr>)}</tbody></table>)}
      </>
    );
  }}</Ucitano>;
}

function Izlaz({ x, id, zatvori, gotovo }: X & { id: string; zatvori: () => void; gotovo: () => void }) {
  const s = useSlanje(), [u, promijeni] = useState({ datum: danas(), razlog: "prodaja" as RazlogIzlaza, konto: "" }), d = { ...u, konto: u.konto || uobicajena(x, ZADANA_IZLAZA)[u.razlog] || "" }, put = `${x.api}/imovina/sredstva/${id}/izlaz`;
  const p = usePodaci<{ obracun: ObracunSredstva | null; neotpisano: number; stavke: Stavka[] }>(`${put}${upit({ datum: d.datum, razlog: d.razlog, ...(d.konto ? { konto: d.konto } : {}) })}`), naziv = new Map(x.konta.map((k) => [k.broj, k.naziv]));
  return (
    <form className="obrazac bez-ispisa" onSubmit={(e) => { const f = polja(e); s.salji(async () => { await posalji(put, { ...d, konto: d.konto || undefined, napomena: ili(f.napomena) }); gotovo(); }); }}>
      <h2>{tr("Izlaz iz uporabe")}</h2>
      <div className="seg">{Object.entries(RAZLOZI).map(([r, n]) => <button key={r} type="button" aria-pressed={d.razlog === r} onClick={() => promijeni({ ...u, razlog: r as RazlogIzlaza })}>{tr(n)}</button>)}</div>
      <div className="cetiri"><Polje naziv={tr("Datum")} type="date" value={d.datum} min={x.stanje.zakljucenoDo ? sutra(x.stanje.zakljucenoDo) : undefined} onChange={(e) => e.target.value && promijeni({ ...u, datum: e.target.value })} required /><Polje naziv={tr("Napomena")} name="napomena" maxLength={500} /></div>
      {d.razlog === "prodaja" && <p className="mut">{tr("Ovdje se sredstvo samo isknjižava. Kupcu posebno izdajte račun.")}</p>}
      {(d.razlog === "darovanje" || d.razlog === "manjak") && <p className="mut">{tr("Možda treba obračunati i PDV. Aldo to zasad ne radi sam.")}</p>}
      <Ucitano p={p}>{(o) => <div className="stackv">
        {o.neotpisano > 0 && <Izbor obavezno naziv={tr`Konto za neotpisanu vrijednost, ${ispisi(o.neotpisano)}`} vrijednost={d.konto} mogucnosti={uIzbor(x.konta)} promijeni={(konto) => promijeni({ ...u, konto })} />}
        <Stavke stavke={o.stavke} nazivi={naziv} />
        <Greska>{s.greska}</Greska>
        <div className="act"><button className="go" disabled={s.zauzet}>{tr("Proknjiži")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
      </div>}</Ucitano>
    </form>
  );
}

export function Amortizacija({ x }: X) {
  const [m, odaberi] = useState(danas().slice(0, 7)), s = useSlanje(), [gotovo, javi] = useState("");
  const p = usePodaci<{ datum: string; redovi: RedAmortizacije[]; ukupno: number; nepriznato: number; nepotvrdeno: number }>(`${x.api}/imovina/amortizacija${upit({ mjesec: m })}`), k = usePodaci<RedObracuna[]>(`${x.api}/imovina/knjizenja`);
  return (
    <>
      <div className="bar"><h1>{tr("Amortizacija")}</h1><Ispis x={x} /></div>
      <div className="raz bez-ispisa"><Polje naziv={tr("Obračunaj do kraja mjeseca")} type="month" value={m} onChange={(e) => { if (e.target.value) { javi(""); odaberi(e.target.value); } }} /></div>
      {gotovo && <p role="status" className="dobro">{gotovo}</p>}
      <Ucitano p={p}>{(d) => (
        <>
          {d.nepotvrdeno > 0 && <p className="pitanje razmak">{tr`Sredstva koja čekaju potvrdu nisu u obračunu: ${d.nepotvrdeno}.`}</p>}
          {!d.redovi.length ? <p className="mut">{tr("Do kraja tog mjeseca nema više što obračunati.")}</p> : (
            <>
              <table className="stack"><thead><tr><th>{tr("Broj")}</th><th>{tr("Naziv")}</th><th>{tr("Mjeseci")}</th><th className="n">{tr("Amortizacija")}</th><th className="n">{tr("Porezno nepriznato")}</th><th className="n">{tr("Ostaje")}</th></tr></thead>
                <tbody>{d.redovi.map((r) => <tr key={r.sredstvoId}><td data-l={tr("Broj")}>{r.inventarniBroj}</td><td data-l={tr("Naziv")}><a href={`#/t/${x.tvrtka.id}/imovina/${r.sredstvoId}`}>{r.naziv}</a></td><td data-l={tr("Mjeseci")}>{r.od === r.do ? mjesec(r.do) : tr`${mjesec(r.od!)} do ${mjesec(r.do)}`}</td><Iznos oznaka={tr("Iznos")} c={r.iznos} /><Iznos oznaka={tr("Nepriznato")} c={r.nepriznato} /><Iznos oznaka={tr("Ostaje")} c={r.ostaje} nula /></tr>)}</tbody>
                <tfoot><tr><td data-l="" colSpan={3}>{tr("Ukupno")}</td><Iznos oznaka={tr("Iznos")} c={d.ukupno} nula /><Iznos oznaka={tr("Nepriznato")} c={d.nepriznato} nula /><td /></tr></tfoot></table>
              <Greska>{s.greska}</Greska>
              {x.tvrtka.razina === "knjizi" && <div className="act razmak-gore bez-ispisa"><button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/imovina/amortizacija`, { mjesec: m, ukupno: d.ukupno }); javi(tr`Proknjiženo je ${ispisi(d.ukupno)}.`); p.osvjezi(); k.osvjezi(); x.osvjezi(); })}>{tr("Proknjiži")} {ispisi(d.ukupno)}</button><span className="mut">{tr("S datumom")} {datum(d.datum)}</span></div>}
            </>)}
        </>)}</Ucitano>
      <Ucitano p={k}>{(d) => d.length > 0 && (
        <section className="razmak-gore bez-ispisa"><h2 className="razmak-gore">{tr("Dosadašnja knjiženja")}</h2>
          <table className="stack"><thead><tr><th>{tr("Datum")}</th><th>{tr("Vrsta")}</th><th>{tr("Temeljnica")}</th><th className="n">{tr("Sredstava")}</th><th className="n">{tr("Amortizacija")}</th></tr></thead>
            <tbody>{d.slice(0, 100).map((r) => <tr key={r.temeljnica}><td data-l={tr("Datum")}>{datum(r.datum)}</td><td data-l={tr("Vrsta")}>{r.vrsta === "izlaz" ? tr("Izlaz") : tr("Amortizacija")}{r.storniran && <small>{tr("Stornirano")}</small>}</td><td data-l={tr("Temeljnica")}>{r.temeljnica}</td><td className="n" data-l={tr("Sredstava")}>{r.sredstava}</td><Iznos oznaka={tr("Iznos")} c={r.iznos} /></tr>)}</tbody></table>
          <p className="mut razmak-gore">{tr("Pogrešan obračun poništava se stornom njegove temeljnice.")}</p></section>)}</Ucitano>
    </>
  );
}
