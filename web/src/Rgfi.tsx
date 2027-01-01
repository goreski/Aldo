import { type FormEvent, useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import {
  DOKUMENTI_RGFI, type DokumentRgfi, DONOSI, type GodinaRgfi, KATEGORIJE, NAMJENE, type Namjena, OBLICI_DRUSTVA, type PredajaRgfi, type PregledRgfi, SEKCIJE, type Sekcija, slazeAldo, STANJA_DRUSTVA, SVE_SEKCIJE, SVE_VRSTE, SVRHE, type Svrha, type UnosRgfi, type VrstaRgfi,
} from "../../src/rgfi.ts";
import { dohvati, posalji, spremi, upit, usePodaci, useSlanje } from "./api.ts";
import type { PregledPod } from "../../src/gfiPod.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { Izvornik, ucitajPdf } from "./Dokumenti.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { ObrazacGfiPod, UnosGfiPod } from "./GfiPod.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr, trPoruka } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";
import { Potpisivanje } from "./Potpis.tsx";
import { OdabirDatoteka, spremiDatoteke } from "./Prilozi.tsx";

interface X { x: Kontekst }
interface Pregled extends PregledRgfi { pod: PregledPod; dokumenti: (DokumentRgfi & { zastario: boolean })[]; gotovi: VrstaRgfi[]; predaje: (PredajaRgfi & { promijenjeno: boolean })[] }
const E_RGFI = "https://e-rgfi.fina.hr/FinCollect/";
const BEZ_ODGOVORA = "Bilješka bez odgovora: ";
const uMogucnosti = (o: Record<string, string>) => Object.entries(o).map(([id, n]) => ({ id, naziv: tr(n) }));

export function Rgfi({ x }: X) {
  const p = usePodaci<GodinaRgfi[]>(`${x.api}/rgfi`), put = `#/t/${x.tvrtka.id}/rgfi`, smije = x.tvrtka.razina === "knjizi", [dodaje, dodaj] = useState(false);
  const stanje = (g: GodinaRgfi, predano: string | null, rok: string) => (predano ? tr`Predano ${datum(predano)}` : !g.zavrsena ? <span className="mut">{tr("Godina još traje")}</span> : g.uKnjigama ? <span className="istaknuto">{danas() > rok ? tr`Nije upisano, rok je bio ${datum(rok)}` : tr`Rok je ${datum(rok)}`}</span> : <span className="mut">{tr("Nije upisano")}</span>);
  return (
    <>
      <div className="bar"><h1>{tr("RGFI")}</h1><div className="act bez-ispisa">{smije && <Radnja ikona="nova" className="go" naziv={tr("Dodaj raniju godinu")} aria-expanded={dodaje} onClick={() => dodaj(!dodaje)} />}</div></div>
      <p className="mut razmak">{tr("Godišnji financijski izvještaji za Finin registar. Ovdje su dokumenti svake godine i zapis kad su predani.")}</p>
      {dodaje && <form className="obrazac" onSubmit={(e) => { e.preventDefault(); location.hash = `${put.slice(1)}/${new FormData(e.currentTarget).get("godina")}`; }}>
        <p className="mut">{tr("Uz godinu predanu prije Alda možete spremiti dokumente i upisati datum predaje.")}</p>
        <div className="two"><Polje naziv={tr("Godina")} name="godina" type="number" min={2000} max={new Date().getFullYear()} required autoFocus /></div><button className="go">{tr("Otvori")}</button></form>}
      <Ucitano p={p}>{(svi) => (
        <table className="stack">
          <thead><tr><th>{tr("Godina")}</th><th>{tr("Statistika")}</th><th>{tr("Javna objava")}</th><th className="n">{tr("Dokumenti")}</th></tr></thead>
          <tbody>{svi.map((g) => <tr key={g.godina}><td data-l={tr("Godina")}><a href={`${put}/${g.godina}`}>{g.godina}</a>{g.neaktivan && <small>{tr("Neaktivno društvo")}</small>}</td><td data-l={tr("Statistika")}>{stanje(g, g.statistika, g.rokovi.statistika)}</td>
            <td data-l={tr("Javna objava")}>{stanje(g, g.objava, g.rokovi.objava)}</td><td data-l={tr("Dokumenti")} className="n">{g.dokumenata || ""}</td></tr>)}</tbody>
        </table>)}</Ucitano>
    </>
  );
}

export function GodinaRgfija({ x, godina }: X & { godina: number }) {
  const put = `${x.api}/rgfi/${godina}`, [svrha, odaberi] = useState<Svrha>(), p = usePodaci<Pregled>(`${put}${svrha ? upit({ svrha }) : ""}`), smije = x.tvrtka.razina === "knjizi", [mijenja, uredi] = useState<"biljeske" | "pod" | null>(null), s = useSlanje();
  const paket = () => s.salji(async () => { const d = await dohvati<{ naziv: string; sadrzaj: string }>(`${put}/paket`); spremi(d.naziv, Uint8Array.from(atob(d.sadrzaj), (c) => c.charCodeAt(0)), "application/zip"); });
  return (
    <Ucitano p={p}>{(g) => {
      const slaze = g.potrebno.filter(slazeAldo), obrasci = slaze.map((v) => ({ naziv: tr(DOKUMENTI_RGFI[v].naziv), put: `${put}/obrazac${upit({ vrsta: v })}` })), predano = (v: Svrha) => g.predaje.filter((y) => y.svrha === v || y.svrha === "oboje").at(-1)?.datum;
      const bezOdgovora = g.nedostaje.filter((n) => n.poruka.startsWith(BEZ_ODGOVORA)), ostalo = g.nedostaje.filter((n) => !bezOdgovora.includes(n));
      const imaZip = g.dokumenti.length > 0 || slaze.length > 0;
      return (
        <>
          <div className="bar"><h1>{tr`RGFI za ${godina}.`}</h1><div className="act bez-ispisa">
            {imaZip && <Radnja ikona="preuzmi" naziv={tr("Preuzmi sve za predaju (ZIP)")} disabled={s.zauzet} onClick={paket} />}
            {obrasci.length > 0 && <Ispis key={slaze.join()} x={x} obrasci={obrasci} />}
            {smije && <Radnja ikona="ispravi" className="go" naziv={tr("Uredi bilješke i odluke")} aria-expanded={mijenja === "biljeske"} onClick={() => uredi(mijenja === "biljeske" ? null : "biljeske")} />}</div></div>
          <Greska>{s.greska}</Greska>
          {mijenja ? (() => { const Obrazac = mijenja === "pod" ? UnosGfiPod : Unos; return <Obrazac x={x} g={g} put={put} gotovo={() => { uredi(null); p.osvjezi(); scrollTo(0, 0); }} odustani={() => uredi(null)} />; })() : <>
            <div className="brojke">
              {g.uKnjigama && <><div><strong>{ispisi(g.aktiva)}</strong>{tr("ukupna aktiva")}</div><div><strong>{ispisi(g.rezultat)}</strong>{g.rezultat < 0 ? tr("gubitak godine") : tr("dobit godine")}</div><div><strong>{tr(KATEGORIJE[g.kategorija])}</strong>{g.revizija ? tr("uz reviziju") : tr("bez obvezne revizije")}</div></>}
              {(["statistika", "objava"] as const).map((v) => <div key={v}><strong>{predano(v) ? datum(predano(v)!) : "–"}</strong>{predano(v) ? (v === "statistika" ? tr("predano za statistiku") : tr("predano za javnu objavu")) : v === "statistika" ? tr`statistika, rok ${datum(g.rokovi.statistika)}` : tr`javna objava, rok ${datum(g.rokovi.objava)}`}</div>)}
            </div>
            {!g.uKnjigama && !g.unos.neaktivan && <p className="mut razmak">{tr("U Aldu nema knjiženja za ovu godinu, pa ovdje možete spremiti dokumente i upisati kad su predani. Ako društvo nije poslovalo, to označite u podacima.")}</p>}
            {g.nedostaje.length > 0 && <section className="razmak"><h2>{tr("Prije predaje treba riješiti")}</h2><ul className="redovi">{ostalo.map((n) => <li key={n.poruka}>{trPoruka(n.poruka)}</li>)}{bezOdgovora.length > 0 && <li>{tr`Bilješke bez odgovora: ${bezOdgovora.map((n) => tr(n.poruka.slice(BEZ_ODGOVORA.length))).join(", ")}`}</li>}</ul></section>}
            {g.upozorenja.length > 0 && <ul className="pitanje upozorenja">{g.upozorenja.map((t) => <li key={t}>{trPoruka(t)}</li>)}</ul>}
            <Dokumenti x={x} g={g} put={put} smije={smije} promjena={p.osvjezi} />
            {g.pod.dostupan && <ObrazacGfiPod g={g} put={put} smije={smije} svrha={svrha ?? g.pod.svrha} odaberi={odaberi} uredi={() => { uredi("pod"); scrollTo(0, 0); }} />}
            <Predaje x={x} g={g} put={put} smije={smije} promjena={p.osvjezi} />
          </>}
        </>);
    }}</Ucitano>
  );
}

function Dokumenti({ x, g, put, smije, promjena }: X & { g: Pregled; put: string; smije: boolean; promjena: () => void }) {
  const s = useSlanje(), [vrsta, odaberi] = useState<VrstaRgfi>(g.uKnjigama ? "potvrda" : "bilanca"), [potpisuje, potpisi] = useState<Pregled["dokumenti"][number] | null>(null);
  const redovi = SVE_VRSTE.flatMap((v): { v: VrstaRgfi; d: Pregled["dokumenti"][number] | null }[] => { const d = g.dokumenti.filter((y) => y.vrsta === v); return d.length ? d.map((y) => ({ v, d: y })) : g.potrebno.includes(v) ? [{ v, d: null }] : []; });
  const moze = g.potrebno.some((v) => g.gotovi.includes(v) && !g.dokumenti.some((d) => d.vrsta === v && !d.zastario));
  const prilozi = (v: VrstaRgfi, datoteke: File[]) => s.salji(async () => { try { for (const dokumentId of await spremiDatoteke(x, datoteke)) await posalji(`${put}/dokumenti`, { vrsta: v, dokumentId }); } finally { promjena(); } });
  return (
    <section className="razmak">
      <h2>{tr("Dokumenti")}</h2>
      {redovi.length > 0 && <table className="stack rgfi-dokumenti">
        <thead><tr><th>{tr("Vrsta")}</th><th>{tr("Dokument")}</th><th /></tr></thead>
        <tbody>{redovi.map(({ v, d }) => (
          <tr key={d?.id ?? v}><td data-l={tr("Vrsta")}>{tr(DOKUMENTI_RGFI[v].naziv)}</td>
            <td data-l={tr("Dokument")}>{d ? <><Izvornik x={x} id={d.dokumentId} naziv={d.naziv} />{d.zastario ? <small className="istaknuto">{tr("Podaci su se otad promijenili. Spremite nove dokumente.")}</small> : d.potpisao && <small>{tr`Potpisao: ${d.potpisao}`}</small>}</>
              : slazeAldo(v) ? g.gotovi.includes(v) ? tr("Spremno za spremanje") : <span className="mut">{tr("Nije dovršeno")}</span> : <span className="istaknuto">{tr("Treba priložiti")}</span>}</td>
            <td className="n">{smije && <div className="act u-redu bez-ispisa">{d ? <>{!d.potpisao && /\.pdf$/i.test(d.naziv) && <Radnja ikona="potpis" naziv={tr("Potpiši")} onClick={() => potpisi(d)} />}
              <Radnja ikona="prekini" naziv={tr("Makni s godine, dokument ostaje u Aldu")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/rgfi/dokumenti/${d.id}/makni`); promjena(); })} /></>
              : !slazeAldo(v) && <OdabirDatoteka disabled={s.zauzet} odabrano={(y) => prilozi(v, y)} />}</div>}</td></tr>))}</tbody>
      </table>}
      <Greska>{s.greska}</Greska>
      {smije && moze && <p className="bez-ispisa razmak-gore"> <button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${put}/spremi`); promjena(); })}>{tr("Spremi gotove dokumente")}</button></p>}
      {smije && <div className="sitno bez-ispisa razmak-gore">
        <Izbor naziv={tr("Vrsta dokumenta")} vrijednost={vrsta} mogucnosti={SVE_VRSTE.map((v) => ({ id: v, naziv: tr(DOKUMENTI_RGFI[v].naziv) }))} promijeni={(v) => odaberi(v as VrstaRgfi)} /><OdabirDatoteka disabled={s.zauzet} odabrano={(d) => prilozi(vrsta, d)} /></div>}
      {potpisuje && <Potpisivanje api={x.api} naziv={potpisuje.naziv} dokumentId={potpisuje.dokumentId} ucitaj={() => ucitajPdf(x, { id: potpisuje.dokumentId, naziv: potpisuje.naziv })} zatvori={() => potpisi(null)} potpisano={promjena} />}
    </section>
  );
}

function Predaje({ x, g, put, smije, promjena }: X & { g: Pregled; put: string; smije: boolean; promjena: () => void }) {
  const s = useSlanje(), [svrha, odaberi] = useState<Svrha>("oboje"), [snimi, postavi] = useState(true), [otvoreno, otvori] = useState(false);
  const upisi = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); void s.salji(async () => { try { await posalji(`${put}/predaje`, { svrha, datum: f.get("datum"), oznaka: f.get("oznaka"), spremi: snimi && g.potrebno.length > 0 }); } finally { promjena(); } otvori(false); }); };
  return (
    <section>
      <h2>{tr("Predaja Fini")}</h2>
      {g.predaje.length > 0 && <ul className="redovi razmak">{g.predaje.map((p) => <li key={p.id}><div className="predaja"><span>{datum(p.datum)} {tr(SVRHE[p.svrha])}{p.oznaka && `, ${p.oznaka}`} <span className="mut">{tr`Upisao: ${p.upisao}`}</span></span>
        {p.stanje.dokumenti.length > 0 && <ul>{p.stanje.dokumenti.map((d) => <li key={d.dokumentId}><Izvornik x={x} id={d.dokumentId} naziv={d.naziv} /></li>)}</ul>}
        {p.promijenjeno && <small className="istaknuto">{tr("Knjige su se nakon predaje promijenile. Provjerite treba li predati ispravak.")}</small>}</div>
        {smije && <Radnja ikona="prekini" naziv={tr("Ukloni zapis o predaji")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/rgfi/predaje/${p.id}/ukloni`); promjena(); })} />}</li>)}</ul>}
      <p className="mut razmak">{tr("Izvještaje predajete sami, kroz")} <a href={E_RGFI} target="_blank" rel="noreferrer">e-RGFI</a> {tr("ili u poslovnici Fine. Bilanca, račun dobiti i gubitka i dodatni podaci idu u obrascu GFI-POD, a ostalo se prilaže kao PDF.")}</p>
      {smije && g.predaje.length > 0 && <p className="bez-ispisa"><button type="button" className="lnk" aria-expanded={otvoreno} onClick={() => otvori(!otvoreno)}>{tr("Upiši još jednu predaju")}</button></p>}
      {smije && g.zavrsena && (otvoreno || !g.predaje.length) && <form className="obrazac bez-ispisa" onSubmit={upisi}>
        <div className="glavno"><Polje naziv={tr("Datum predaje")} name="datum" type="date" min={`${g.godina + 1}-01-01`} max={danas()} defaultValue={g.uKnjigama ? danas() : undefined} required /><Izbor naziv={tr("Svrha predaje")} vrijednost={svrha} mogucnosti={uMogucnosti(SVRHE)} promijeni={(v) => odaberi(v as Svrha)} /><Polje naziv={tr("Oznaka predaje")} name="oznaka" maxLength={100} /></div>
        {g.potrebno.length > 0 && <label className="kvacica"><input type="checkbox" checked={snimi} onChange={(e) => postavi(e.target.checked)} /> {tr("Spremi dokumente kakvi su sada")}</label>}
        <Greska>{s.greska}</Greska><button className="go" disabled={s.zauzet}>{tr("Upiši predaju")}</button></form>}
    </section>
  );
}

function Unos({ x, g, put, gotovo, odustani }: X & { g: Pregled; put: string; gotovo: () => void; odustani: () => void }) {
  const [u, postavi] = useState<UnosRgfi>(() => ({ ...g.unos, biljeske: { ...g.prijedlozi, ...g.unos.biljeske } })), s = useSlanje(), dobit = g.rezultat >= 0;
  const [raspodjela, rasporedi] = useState(() => g.unos.odluka.raspodjela.map((r) => ({ namjena: r.namjena, iznos: ispisi(r.iznos) }))), o = u.odluka;
  const drustvo = (d: Partial<UnosRgfi["drustvo"]>) => postavi((y) => ({ ...y, drustvo: { ...y.drustvo, ...d } })), odluka = (d: Partial<UnosRgfi["odluka"]>) => postavi((y) => ({ ...y, odluka: { ...y.odluka, ...d } }));
  const tekst = (k: Sekcija, t: string) => postavi((y) => ({ ...y, biljeske: { ...y.biljeske, [k]: t }, nema: t.trim() ? y.nema.filter((z) => z !== k) : y.nema }));
  const nema = (k: Sekcija, da: boolean) => postavi((y) => ({ ...y, nema: da ? [...y.nema, k] : y.nema.filter((z) => z !== k), biljeske: da ? { ...y.biljeske, [k]: "" } : y.biljeske }));
  const broj = (t: string) => (t === "" ? null : Number(t)), centi = raspodjela.map((r) => procitaj(r.iznos) ?? 0), ostaje = Math.abs(g.rezultat) - centi.reduce((a, c) => a + c, 0), odluke = g.potrebno.includes("odluka-dobit") && !!g.rezultat;
  const salji = (e: FormEvent) => { e.preventDefault(); void s.salji(async () => {
    await posalji(put, { ...u, sastavljeno: u.sastavljeno || undefined, odluka: { ...o, datum: o.datum || undefined, raspodjela: raspodjela.flatMap((r, i) => (centi[i] ? [{ namjena: r.namjena, iznos: centi[i] }] : [])) } });
    gotovo();
  }); };
  return (
    <form className="obrazac" onSubmit={salji}>
      <h2>{tr("Podaci o društvu")}</h2>
      <div className="glavno">
        <Polje naziv={tr("Pravni oblik")} value={u.drustvo.pravniOblik ?? ""} list="oblici-drustva" maxLength={100} onChange={(e) => drustvo({ pravniOblik: e.target.value })} /><datalist id="oblici-drustva">{OBLICI_DRUSTVA.map((n) => <option key={n} value={n} />)}</datalist>
        <Polje naziv={tr("Matični broj")} value={u.drustvo.mb ?? ""} maxLength={20} inputMode="numeric" onChange={(e) => drustvo({ mb: e.target.value })} />
        <Polje naziv={tr("Matični broj subjekta (MBS)")} value={u.drustvo.mbs ?? ""} maxLength={20} inputMode="numeric" onChange={(e) => drustvo({ mbs: e.target.value })} />
        <Polje naziv={tr("Registarski sud")} value={u.drustvo.sud ?? ""} maxLength={200} onChange={(e) => drustvo({ sud: e.target.value })} />
        <Polje naziv={tr("Država osnivanja")} value={u.drustvo.drzava ?? ""} maxLength={100} onChange={(e) => drustvo({ drzava: e.target.value })} />
        <Izbor naziv={tr("Stanje društva")} vrijednost={u.drustvo.stanje} mogucnosti={uMogucnosti(STANJA_DRUSTVA)} promijeni={(v) => drustvo({ stanje: v as UnosRgfi["drustvo"]["stanje"] })} />
        <Polje naziv={tr("Osoba ovlaštena za zastupanje")} value={u.zastupnik ?? ""} maxLength={200} onChange={(e) => postavi({ ...u, zastupnik: e.target.value })} />
        <Polje naziv={tr("Datum sastavljanja")} type="date" min={`${g.godina + 1}-01-01`} value={u.sastavljeno ?? ""} onChange={(e) => postavi({ ...u, sastavljeno: e.target.value })} />
        <Polje naziv={tr`Prosječan broj radnika ${g.godina}.`} type="number" min={0} value={u.zaposlenih ?? ""} onChange={(e) => postavi({ ...u, zaposlenih: broj(e.target.value) })} />
        <Polje naziv={tr`Prosječan broj radnika ${g.godina - 1}.`} type="number" min={0} value={u.zaposlenihPrije ?? ""} onChange={(e) => postavi({ ...u, zaposlenihPrije: broj(e.target.value) })} />
        <Izbor naziv={tr("Kategorija poduzetnika")} vrijednost={u.kategorija ?? ""} mogucnosti={[{ id: "", naziv: tr`Prema knjigama: ${tr(KATEGORIJE[g.izracunata])}` }, ...uMogucnosti(KATEGORIJE)]} promijeni={(v) => postavi({ ...u, kategorija: (v || null) as UnosRgfi["kategorija"] })} />
      </div>
      <label className="kvacica"><input type="checkbox" checked={u.revizija} onChange={(e) => postavi({ ...u, revizija: e.target.checked })} /> {tr("Izvještaji se revidiraju")}</label>
      <label className="kvacica"><input type="checkbox" checked={u.neaktivan} onChange={(e) => postavi({ ...u, neaktivan: e.target.checked })} /> {tr("Društvo u godini nije imalo poslovnih događaja, imovine ni obveza")}</label>

      {!u.neaktivan && <>
        <h2>{tr("Bilješke")}</h2>
        <p className="mut">{tr("Tekstove koje je predložio Aldo pregledajte i prilagodite. Na svako pitanje odgovorite tekstom ili potvrdite da toga nema. Bilješke su javne.")}</p>
        {SVE_SEKCIJE.map((k) => {
          const d = SEKCIJE[k], lani = g.lani?.biljeske[k] ?? (g.lani?.nema.includes(k) ? tr("nema") : undefined), znak = g.naznake.filter((n) => n.sekcija === k), odgovor = u.nema.includes(k);
          return (
            <div key={k} className="stavka">
              <label><span className="naslov">{tr(d.naziv)}</span><span className="mut">{tr(d.pitanje)}</span><textarea rows={d.vrsta === "tekst" && k !== "djelatnost" ? 5 : 2} maxLength={10_000} value={u.biljeske[k] ?? ""} disabled={odgovor} onChange={(e) => tekst(k, e.target.value)} /></label>
              {d.vrsta === "pitanje" && <label className="kvacica"><input type="checkbox" checked={odgovor} onChange={(e) => nema(k, e.target.checked)} /> {tr("Toga nema")}</label>}
              {znak.map((n) => <p key={n.pozicija} className="istaknuto">{tr`U knjigama: ${n.pozicija}, ${ispisi(n.iznos)}`}</p>)}
              {!g.spremljeno && d.vrsta === "pitanje" && lani && <p className="mut">{tr`Prošle godine: ${lani}`}</p>}
            </div>);
        })}
        <label className="kvacica"><input type="checkbox" checked={u.rasclamba} onChange={(e) => postavi({ ...u, rasclamba: e.target.checked })} /> {tr("U bilješke dodaj raščlambu pozicija po kontima")}</label>

        <h2>{tr("Odluke")}</h2>
        <div className="glavno">
          <Izbor naziv={tr("Odluke donosi")} vrijednost={o.donosi} mogucnosti={uMogucnosti(DONOSI)} promijeni={(v) => odluka({ donosi: v as typeof o.donosi })} />
          <Polje naziv={tr("Odluke potpisuje")} value={o.potpisuje ?? ""} maxLength={200} onChange={(e) => odluka({ potpisuje: e.target.value })} />
          <Polje naziv={tr("Datum odluka")} type="date" min={`${g.godina + 1}-01-01`} value={o.datum ?? ""} onChange={(e) => odluka({ datum: e.target.value })} />
        </div>
        <label className="kvacica"><input type="checkbox" checked={o.prijedlog} onChange={(e) => odluka({ prijedlog: e.target.checked })} /> {tr("Skupština još nije održana, pa se predaje prijedlog odluka")}</label>
        {odluke && <>
          <p>{dobit ? tr`Raspodjela dobiti od ${ispisi(g.rezultat)}` : tr`Pokriće gubitka od ${ispisi(-g.rezultat)}`}{ostaje ? <span className="istaknuto"> {tr`Ostaje ${ispisi(ostaje)}`}</span> : null}</p>
          {raspodjela.map((r, i) => <div key={i} className="sitno">
            <Izbor naziv={tr("Namjena")} vrijednost={r.namjena} mogucnosti={Object.entries(NAMJENE).filter(([, n]) => n.za === (dobit ? "dobit" : "gubitak")).map(([id, n]) => ({ id, naziv: tr(n.naziv) }))} promijeni={(v) => rasporedi(raspodjela.map((y, j) => (j === i ? { ...y, namjena: v as Namjena } : y)))} />
            <Polje naziv={tr("Iznos")} className="desno" inputMode="decimal" value={r.iznos} onChange={(e) => rasporedi(raspodjela.map((y, j) => (j === i ? { ...y, iznos: e.target.value } : y)))} />
            <Radnja ikona="prekini" naziv={tr("Ukloni redak")} className="dolje krajnji" onClick={() => rasporedi(raspodjela.filter((_, j) => j !== i))} /></div>)}
          <div><Radnja ikona="nova" className="blago" naziv={tr("Dodaj redak")} onClick={() => rasporedi([...raspodjela, { namjena: (Object.keys(NAMJENE) as Namjena[]).find((n) => NAMJENE[n].za === (dobit ? "dobit" : "gubitak") && !raspodjela.some((r) => r.namjena === n)) ?? (dobit ? "zadrzana" : "prijenos"), iznos: ispisi(Math.max(ostaje, 0)) }])} /></div>
        </>}
      </>}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
}
