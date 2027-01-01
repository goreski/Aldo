import { Fragment, useState } from "react";
import type { Joppd, VrstaIzvjesca } from "../../src/joppd.ts";
import { VRSTE_IZVJESCA } from "../../src/joppd.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Stavka } from "../../src/knjige.ts";
import { type KontaPlace, NAZIVI_KONTA, NEOPOREZIVO, type Neoporezivo, type Obustava, type PostavkePlaca, type Radnik, type RedPlace, type UlazPlace, type Zbrojevi } from "../../src/place.ts";
import type { Postavke } from "../../src/racuni.ts";
import { ZADANA_PLACE } from "../../src/zadanaKonta.ts";
import { dohvati, posalji, upit, usePodaci, useSlanje, preuzmi } from "./api.ts";
import { Greska, Ikona, Iznos, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { type Kontekst, Stavke, uIzbor, OUobicajenima, uobicajena } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { PoljaUlice, type UlicaBroj } from "./Adresa.tsx";
import { Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { izvorno, kalendar, tr, trPoruka } from "./jezik.ts";
import { IzKataloga, ZnacenjeOznaka } from "./Sifre.tsx";
import { vratiSeNa } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";
import { VanjskePlace } from "./VanjskePlace.tsx";

interface X { x: Kontekst }
const mjesecSlovima = (m: string, na = kalendar) => new Date(`${m}-15T12:00`).toLocaleDateString(na, { month: "long", year: "numeric" });
export const iznosPolja = (t: string | undefined, sto: string, decimala = 2): number => {
  const c = procitaj(t ?? "", decimala);
  if (c === null) throw new Error(tr`${sto} upišite kao 1.234,56.`);
  return c;
};
const punoIme = (r: { ime: string; prezime: string }) => `${r.prezime} ${r.ime}`;

interface RedDodatka { sifra: string; opis: string; iznos: string }
interface Dodaci { neoporezivo: RedDodatka[]; obustave: RedDodatka[] }
export const uDodatke = (r: { neoporezivo: Neoporezivo[]; obustave: Obustava[] }): Dodaci => ({
  neoporezivo: r.neoporezivo.map((n) => ({ sifra: n.sifra, opis: "", iznos: ispisi(n.iznos) })), obustave: r.obustave.map((o) => ({ sifra: "", opis: o.opis, iznos: ispisi(o.iznos) })),
});
export const izDodataka = (d: Dodaci) => ({
  neoporezivo: d.neoporezivo.filter((n) => n.sifra || n.iznos).map((n) => ({ sifra: n.sifra, iznos: iznosPolja(n.iznos, tr("Neoporezivi iznos")) })),
  obustave: d.obustave.filter((o) => o.opis || o.iznos).map((o) => ({ opis: o.opis, iznos: iznosPolja(o.iznos, tr("Iznos obustave")) })),
});

export function UnosDodataka({ x, d, promijeni }: X & { d: Dodaci; promijeni: (d: Dodaci) => void }) {
  const mijenjaj = (k: keyof Dodaci, i: number, p: Partial<RedDodatka> | null) => promijeni({ ...d, [k]: p ? d[k].map((y, j) => (j === i ? { ...y, ...p } : y)) : d[k].filter((_, j) => j !== i) });
  const dodaj = (k: keyof Dodaci) => promijeni({ ...d, [k]: [...d[k], { sifra: "", opis: "", iznos: "" }] });
  const kraj = (k: keyof Dodaci, i: number, sto: string) => <>
    <Polje naziv={tr("Iznos")} className="desno" inputMode="decimal" value={d[k][i]!.iznos} aria-invalid={procitaj(d[k][i]!.iznos) === null} onChange={(e) => mijenjaj(k, i, { iznos: e.target.value })} />
    <Radnja ikona="prekini" naziv={tr`Ukloni ${sto}`} className="krajnji" onClick={() => mijenjaj(k, i, null)} /></>;
  return (
    <div className="stackv">
      <div className="uredu"><span>{tr("Neoporezivi primici")}</span><Radnja ikona="nova" naziv={tr("Dodaj neoporezivi primitak")} onClick={() => dodaj("neoporezivo")} /></div>
      {d.neoporezivo.map((n, i) => <div className="dio" key={i}><Izbor obavezno={!!n.iznos.trim()} naziv={tr("Vrsta")} vrijednost={n.sifra} mogucnosti={Object.entries(NEOPOREZIVO).map(([id, y]) => ({ id, naziv: `${id} ${tr(y.naziv)}` }))} promijeni={(sifra) => mijenjaj("neoporezivo", i, { sifra })} />{kraj("neoporezivo", i, tr("primitak"))}</div>)}
      <div className="uredu"><span>{tr("Obustave iz neto plaće")}</span><Radnja ikona="nova" naziv={tr("Dodaj obustavu")} onClick={() => dodaj("obustave")} /></div>
      {d.obustave.map((o, i) => <div className="dio" key={i}><Upis rastegni naziv={tr("Opis")} izvor={`${x.api}/prijedlozi/obustava`} value={o.opis} maxLength={200} required={!!o.iznos.trim()} onChange={(e) => mijenjaj("obustave", i, { opis: e.target.value })} />{kraj("obustave", i, tr("obustavu"))}</div>)}
    </div>
  );
}

interface Redak { id: string; mjesec: string; datumIsplate: string; predlozio: string; odAgenta: boolean; temeljnica: string | null; storniran: boolean; radnika: number; ukupno: Zbrojevi | null }
interface Pregled extends Redak { proknjizeno: boolean; redovi: RedPlace[]; ukupno: Zbrojevi; stavke: Stavka[] | null }
const sljedeci = (m: string) => { const d = new Date(`${m}-15T12:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 7); };

export function Place({ x }: X) {
  const p = usePodaci<Redak[]>(`${x.api}/place`), postavke = usePodaci<PostavkePlaca | null>(`${x.api}/place/postavke`), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}/place`, [novi, otvori] = useState(false), s = useSlanje(), poredak = useRedoslijed((r: Redak) => ({ mjesec: r.mjesec }), "-mjesec");
  return (
    <>
      <div className="bar"><h1>{tr("Obračun plaće")}</h1><div className="act bez-ispisa">{smije && <a className="iko" href={`${put}/postavke`} aria-label={tr("Konta i podaci za JOPPD")}><Ikona ime="postavke" /><span className="tip" aria-hidden="true">{tr("Konta i podaci za JOPPD")}</span></a>}<Ispis x={x} />{smije && <Radnja ikona="nova" className="go nova" naziv={tr("Novi obračun")} aria-expanded={novi} onClick={() => otvori(!novi)} />}</div></div>
      {x.tvrtka.vrsta === "proracunski" && <VanjskePlace x={x} />}
      {postavke.podaci === null && x.tvrtka.vrsta !== "proracunski" && <p className="pitanje razmak">{tr("Prije prvog knjiženja provjerite")} <a href={`${put}/postavke`}>{tr("konta za plaće")}</a>.</p>}
      <Ucitano p={p}>{(d) => {
        const zadnji = d.find((r) => !r.storniran), pocetni = zadnji ? sljedeci(zadnji.mjesec) : danas().slice(0, 7);
        return (
          <>
            {novi && <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => {
              const radnici = await dohvati<UlazPlace[]>(`${x.api}/place/uobicajeno${upit({ mjesec: f.mjesec! })}`);
              if (!radnici.length) throw new Error(tr("Tog mjeseca nitko nije zaposlen. Prvo dodajte radnike."));
              if (d.some((r) => r.mjesec === f.mjesec && !r.temeljnica)) throw new Error(tr("Za taj mjesec već postoji nacrt. Otvorite ga s popisa."));
              const { id } = await posalji<{ id: string }>(`${x.api}/place`, { mjesec: f.mjesec, datumIsplate: f.datumIsplate, radnici });
              location.hash = `${put}/${id}`;
            }); }}>
              <div className="cetiri"><Polje naziv={tr("Plaća za mjesec")} name="mjesec" type="month" defaultValue={pocetni} required /><Polje naziv={tr("Datum isplate")} name="datumIsplate" type="date" defaultValue={`${sljedeci(pocetni)}-10`} required /></div>
              <p className="mut">{tr("Aldo upiše sve zaposlene s njihovom plaćom i punom satnicom. Zatim promijenite što je ovaj mjesec drukčije.")}</p>
              <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Pripremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} /></div>
            </form>}
            {!d.length ? x.tvrtka.vrsta !== "proracunski" && <p className="mut">{tr("Još nema obračuna plaće.")}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="mjesec">{tr("Mjesec")}</Stupac><th>{tr("Isplata")}</th><th>{tr("Stanje")}</th><th className="n">{tr("Radnika")}</th><th className="n">{tr("Bruto")}</th><th className="n">{tr("Neto")}</th><th className="n">{tr("Ukupni trošak")}</th></tr></thead>
                <tbody>{poredak.slozi(d).map((r) => <tr key={r.id}><td data-l={tr("Mjesec")}><a href={`${put}/${r.id}`}>{mjesecSlovima(r.mjesec)}</a></td><td data-l={tr("Isplata")}>{datum(r.datumIsplate)}</td>
                  <td data-l={tr("Stanje")}>{r.storniran ? <span className="mut">{tr("Stornirano")}</span> : r.temeljnica ? tr`Temeljnica ${r.temeljnica}` : <span className="istaknuto">{tr("Nacrt")}{r.odAgenta && `, ${r.predlozio}`}</span>}</td><td className="n" data-l={tr("Radnika")}>{r.radnika}</td>
                  <Iznos oznaka={tr("Bruto")} c={r.ukupno?.bruto ?? 0} /><Iznos oznaka={tr("Neto")} c={r.ukupno?.neto ?? 0} /><Iznos oznaka={tr("Trošak")} c={r.ukupno?.trosak ?? 0} /></tr>)}</tbody></table>)}
          </>);
      }}</Ucitano>
    </>
  );
}

export function EkranPlace({ x, id }: X & { id: string }) {
  const p = usePodaci<Pregled>(`${x.api}/place/obracuni/${id}`), s = useSlanje(), [otvoren, otvori] = useState<string | null>(null), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}/place`, nazivi = new Map(x.konta.map((k) => [k.broj, k.naziv]));
  return (
    <>
      <Ucitano p={p}>{(d) => {
        const nacrt = !d.proknjizeno, z = d.ukupno;
        const spremi = (radnici: UlazPlace[], datumIsplate = d.datumIsplate) => posalji(`${x.api}/place`, { mjesec: d.mjesec, datumIsplate, radnici }).then(() => p.osvjezi());
        const ulaz = d.redovi.map(({ radnikId, bruto, osnovna, sati, neodradeni, prekovremeni, bolovanje, neoporezivo, obustave }): UlazPlace => ({ radnikId, bruto, osnovna, sati, neodradeni, prekovremeni, bolovanje, neoporezivo, obustave }));
        return (
          <>
            <div className="bar"><h1>{tr`Plaća za ${mjesecSlovima(d.mjesec)}`}</h1><div className="act bez-ispisa">
              {d.storniran && <span className="mut">{tr("Stornirano")}</span>}
              {nacrt && smije && <Radnja ikona="prekini" naziv={tr("Obriši nacrt")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/place/obracuni/${id}/obrisi`); vratiSeNa(put); })} />}
              <Ispis x={x} />
              {!nacrt && !d.storniran && <><a className="gumb" href={`${put}/listici:${id}`}>{tr("Isplatne liste")}</a><a className="gumb go" href={`${put}/joppd:${d.datumIsplate}`}>{tr("JOPPD")}</a></>}</div></div>
            {nacrt && <p className="mut razmak">{tr("Nacrt,")} {d.odAgenta ? tr`predložio ${d.predlozio}` : tr`spremio korisnik ${d.predlozio}`}{tr(". Ništa još nije proknjiženo.")}</p>}
            <div className="brojke"><div><strong>{ispisi(z.bruto)}</strong>{tr("bruto")}</div><div><strong>{ispisi(z.neto)}</strong>{tr("neto")}</div><div><strong>{ispisi(z.zaIsplatu)}</strong>{tr("za isplatu")} {nacrt || datum(d.datumIsplate)}</div><div><strong>{ispisi(z.trosak)}</strong>{tr("ukupni trošak")}</div></div>
            {nacrt && smije && <div className="raz bez-ispisa"><Polje naziv={tr("Datum isplate")} type="date" defaultValue={d.datumIsplate} key={d.datumIsplate} onBlur={(e) => { const v = e.target.value; if (v && v !== d.datumIsplate) s.salji(() => spremi(ulaz, v)); }} /></div>}
            <Greska>{s.greska}</Greska>
            <table className="stack"><thead><tr><th>{tr("Radnik")}</th><th className="n">{tr("Sati")}</th><th className="n">{tr("Bruto")}</th><th className="n">{tr("Doprinosi iz plaće")}</th><th className="n">{tr("Porez")}</th><th className="n">{tr("Neto")}</th><th className="n">{tr("Neoporezivo")}</th><th className="n">{tr("Za isplatu")}</th></tr></thead>
              <tbody>{d.redovi.map((r) => <Fragment key={r.radnikId}>
                <tr><td data-l={tr("Radnik")}><button type="button" className="lnk" aria-expanded={otvoren === r.radnikId} onClick={() => otvori(otvoren === r.radnikId ? null : r.radnikId)}>{punoIme(r.radnik)}</button>{r.upozorenja.map((u) => <small key={u} className="istaknuto">{trPoruka(u)}</small>)}</td><td className="n" data-l={tr("Sati")}>{r.sati}</td><Iznos oznaka={tr("Bruto")} c={r.bruto} /><Iznos oznaka={tr("Doprinosi")} c={r.mio1 + r.mio2} /><Iznos oznaka={tr("Porez")} c={r.porez} /><Iznos oznaka={tr("Neto")} c={r.neto} />
                  <Iznos oznaka={tr("Neoporezivo")} c={r.neoporezivo.reduce((a, n) => a + n.iznos, 0)} /><Iznos oznaka={tr("Za isplatu")} c={r.zaIsplatu} nula /></tr>
                {otvoren === r.radnikId && <tr className="detalj bez-ispisa"><td colSpan={8}>{nacrt && smije
                  ? <UnosPlace x={x} r={r} spremi={async (u) => { await spremi(u ? ulaz.map((y) => (y.radnikId === r.radnikId ? u : y)) : ulaz.filter((y) => y.radnikId !== r.radnikId)); otvori(null); }} />
                  : <Izracun r={r} />}</td></tr>}</Fragment>)}</tbody>
              <tfoot><tr><td data-l="" colSpan={2}>{tr("Ukupno")}</td><Iznos oznaka={tr("Bruto")} c={z.bruto} nula /><Iznos oznaka={tr("Doprinosi")} c={z.mio1 + z.mio2} nula /><Iznos oznaka={tr("Porez")} c={z.porez} nula /><Iznos oznaka={tr("Neto")} c={z.neto} nula /><Iznos oznaka={tr("Neoporezivo")} c={z.ukupnoNeoporezivo} /><Iznos oznaka={tr("Za isplatu")} c={z.zaIsplatu} nula /></tr></tfoot></table>
            {nacrt && smije && <Izostavljeni x={x} mjesec={d.mjesec} ulaz={ulaz} zauzet={s.zauzet} dodaj={(u) => s.salji(() => spremi([...ulaz, u]))} />}
            <section className="razmak-gore bez-ispisa"><h2 className="razmak-gore">{tr("Knjiženje")}{d.temeljnica && tr`, temeljnica ${d.temeljnica}`}</h2>
              {d.stavke ? <Stavke stavke={d.stavke} nazivi={nazivi} /> : <p className="mut">{tr("Prvo odaberite")} <a href={`${put}/postavke`}>{tr("konta za plaće")}</a>.</p>}</section>
            {nacrt && smije && d.stavke && d.redovi.length > 0 && <div className="act razmak-gore bez-ispisa"><button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/place/obracuni/${id}/proknjizi`, { trosak: z.trosak, zaIsplatu: z.zaIsplatu }); p.osvjezi(); x.osvjezi(); })}>{tr("Proknjiži plaću")}</button><span className="mut">{tr("Nakon toga mogu se izraditi isplatne liste i JOPPD.")}</span></div>}
          </>
        );
      }}</Ucitano>
    </>
  );
}

function Izostavljeni({ x, mjesec, ulaz, zauzet, dodaj }: X & { mjesec: string; ulaz: UlazPlace[]; zauzet: boolean; dodaj: (u: UlazPlace) => void }) {
  const u = usePodaci<UlazPlace[]>(`${x.api}/place/uobicajeno${upit({ mjesec })}`), r = usePodaci<Radnik[]>(`${x.api}/radnici`), nema = (u.podaci ?? []).filter((y) => !ulaz.some((z) => z.radnikId === y.radnikId));
  if (u.greska) return <Greska>{u.greska}</Greska>;
  if (!nema.length || !r.podaci) return null;
  const ime = new Map(r.podaci.map((y) => [y.id, punoIme(y)]));
  return <section className="razmak-gore bez-ispisa"><h2>{tr("Nisu u obračunu")}</h2><ul className="redovi">{nema.map((y) => <li key={y.radnikId}><span>{ime.get(y.radnikId)}</span><span className="act">{ispisi(y.bruto)}<Radnja ikona="nova" naziv={tr("Dodaj u obračun")} className="krajnji" disabled={zauzet} onClick={() => dodaj(y)} /></span></li>)}</ul></section>;
}

function UnosPlace({ x, r, spremi }: X & { r: RedPlace; spremi: (u: UlazPlace | null) => Promise<void> }) {
  const s = useSlanje(), [d, promijeni] = useState(uDodatke(r));
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(() => Promise.resolve().then(() => spremi({ radnikId: r.radnikId, bruto: iznosPolja(f.bruto, tr("Bruto plaću")), sati: Number(f.sati), neodradeni: Number(f.neodradeni), osnovna: iznosPolja(f.osnovna, tr("Osnovnu plaću")) || undefined, prekovremeni: Number(f.prekovremeni), bolovanje: Number(f.bolovanje), ...izDodataka(d) }))); }}>
      <div className="cetiri"><Polje naziv={tr("Bruto")} name="bruto" className="desno" inputMode="decimal" defaultValue={ispisi(r.bruto)} autoFocus required /><Polje naziv={tr("Osnovna za puni mjesec")} name="osnovna" className="desno" inputMode="decimal" defaultValue={ispisi(r.osnovna ?? r.radnik.osnovna ?? r.radnik.bruto)} required /></div>
      <div className="cetiri"><Polje naziv={tr("Plaćeni sati")} name="sati" type="number" min={0} max={400} defaultValue={r.sati} required /><Polje naziv={tr("Od toga prekovremeno")} name="prekovremeni" type="number" min={0} max={400} defaultValue={r.prekovremeni ?? 0} required /><Polje naziv={tr("Od toga nije radio")} name="neodradeni" type="number" min={0} max={400} defaultValue={r.neodradeni} required /><Polje naziv={tr("Od toga bolovanje")} name="bolovanje" type="number" min={0} max={400} defaultValue={r.bolovanje ?? 0} required /></div>
      <p className="mut">{tr("Nije radio znači blagdan, godišnji odmor, plaćeni dopust ili bolovanje na teret poslodavca. Bolovanje na teret HZZO-a ne ulazi u sate ni u bruto. Osnovna plaća, prekovremeni i bolovanje idu na JOPPD od 1. veljače 2027., a bruto ne mijenjaju.")}</p>
      <UnosDodataka x={x} d={d} promijeni={promijeni} />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Preračunaj")}</button><button type="button" disabled={s.zauzet} onClick={() => s.salji(() => spremi(null))}>{tr("Izostavi iz obračuna")}</button></div>
      <Izracun r={r} />
    </form>
  );
}

function Izracun({ r, p = tr }: { r: RedPlace; p?: typeof tr }) {
  const redovi: [string, number, boolean?][] = [
    [p("Bruto plaća"), r.bruto, true], [p("Umanjenje osnovice za I. stup"), r.umanjenje], [p`Mirovinsko, I. stup ${r.radnik.drugiStup ? 15 : 20} %`, r.mio1], [p("Mirovinsko, II. stup 5 %"), r.mio2], [p("Dohodak"), r.dohodak], [p("Osobni odbitak"), r.odbitak], [p("Porezna osnovica"), r.osnovicaPoreza], [p("Porez na dohodak"), r.porez],
    [p("Neto plaća"), r.neto, true], ...r.neoporezivo.map((n): [string, number] => [p(NEOPOREZIVO[n.sifra]!.naziv), n.iznos]), ...r.obustave.map((o): [string, number] => [p`Obustava: ${o.opis}`, -o.iznos]), [p("Za isplatu"), r.zaIsplatu, true], [r.bezZdravstvenog ? p("Zdravstveno, oslobođeno") : p("Zdravstveno na plaću 16,5 %"), r.zdravstveno], [p("Ukupni trošak poslodavca"), r.trosak],
  ];
  return <ul className="redovi">{redovi.filter(([, c, uvijek]) => c || uvijek).map(([n, c, glavno]) => <li key={n}><span className={glavno ? "" : "mut"}>{n}</span><span>{ispisi(c)}</span></li>)}</ul>;
}

export function IsplatneListe({ x, id }: X & { id: string }) {
  const p = usePodaci<Pregled>(`${x.api}/place/obracuni/${id}`), t = usePodaci<Postavke | null>(`${x.api}/postavke`);
  return (
    <>
      <div className="bar bez-ispisa"><h1>{tr("Isplatne liste")}</h1><Ispis x={x} /></div>
      <Ucitano p={p}>{(d) => <>{d.redovi.map((r) => (
        <article key={r.radnikId} className="isprava listic">
          <div className="bar"><h2>Plaća za {mjesecSlovima(d.mjesec, "hr-HR")}</h2><span>Isplata {datum(d.datumIsplate)}</span></div>
          <div className="two razmak"><p><span className="naslov">Poslodavac</span>{x.tvrtka.naziv}{t.podaci && <><br />{t.podaci.adresa}, {t.podaci.postanskiBroj} {t.podaci.mjesto}<br />OIB {t.podaci.oib}</>}</p>
            <p><span className="naslov">Radnik</span>{r.radnik.ime} {r.radnik.prezime}{r.radnik.adresa && <><br />{r.radnik.adresa}</>}<br />OIB {r.radnik.oib}{r.radnik.iban && <><br />IBAN {r.radnik.iban}</>}</p></div>
          <p className="mut razmak">Plaćeni sati: {r.sati}, od toga bez rada: {r.neodradeni}{r.bolovanje ? `, bolovanje: ${r.bolovanje}` : ""}{r.prekovremeni ? `, prekovremeno: ${r.prekovremeni}` : ""}.</p>
          <Izracun r={r} p={izvorno} />
        </article>))}</>}</Ucitano>
    </>
  );
}

export function EkranJoppd({ x, dan }: X & { dan: string }) {
  const [vrsta, odaberi] = useState<VrstaIzvjesca>(1), s = useSlanje(), p = usePodaci<Joppd>(`${x.api}/place/joppd${upit({ datum: dan, vrsta })}`);
  return (
    <>
      <Ucitano p={p}>{(j) => (
        <>
          <div className="bar"><h1>{tr("JOPPD")} {j.oznaka}</h1><div className="act bez-ispisa"><Ispis key={vrsta} x={x} obrasci={[{ naziv: tr("Obrazac JOPPD"), put: `${x.api}/place/joppd/obrazac${upit({ datum: dan, vrsta })}`, xml: x.tvrtka.razina === "knjizi" ? [{ naziv: tr("XML za ePoreznu"), put: `${x.api}/place/joppd/datoteka${upit({ datum: dan, vrsta, zapis: "xml" })}` }] : [] }]} />{x.tvrtka.razina === "knjizi" && !j.novi && <Radnja ikona="preuzmi" naziv={tr("TXT zapis za ePoreznu")} className="krajnji" disabled={s.zauzet} onClick={() => s.salji(() => preuzmi(`${x.api}/place/joppd/datoteka${upit({ datum: dan, vrsta })}`))} />}</div></div>
          <div className="raz bez-ispisa"><div className="seg">{([1, 2, 3] as const).map((v) => <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => odaberi(v)}>{tr(VRSTE_IZVJESCA[v])}</button>)}</div></div>
          <Greska>{s.greska}</Greska>
          <p className="mut razmak">{j.novi ? tr`Isplata je ${datum(j.datum)} Ovo je novi obrazac, koji vrijedi od 1. veljače 2027. za sva razdoblja. Datoteku XML učitajte u ePoreznu.` : tr`Isplata je ${datum(j.datum)} Datoteku XML ili TXT učitajte u ePoreznu. ePorezna je prije predaje sama provjeri.`}</p>
          <div className="brojke"><div><strong>{j.osoba}</strong>{tr("osoba")}</div><div><strong>{ispisi(j.ukupno.porez)}</strong>{tr("porez")}</div><div><strong>{ispisi(j.ukupno.mio1)}</strong>{tr("mirovinsko, I. stup")}</div><div><strong>{ispisi(j.ukupno.mio2)}</strong>{tr("mirovinsko, II. stup")}</div><div><strong>{ispisi(j.ukupno.zdravstveno)}</strong>{tr("zdravstveno")}</div><div><strong>{ispisi(j.ukupno.neoporezivi)}</strong>{tr("neoporezivo")}</div></div>
          <table className="stack"><thead><tr><th className="n">{tr("Br.")}</th><th>{tr("Osoba")}</th><th>{tr("Oznake")}</th><th>{tr("Razdoblje")}</th><th className="n">{tr("Sati")}</th><th className="n">{tr("Primitak")}</th><th className="n">{tr("Doprinosi iz")}</th><th className="n">{tr("Doprinosi na")}</th><th className="n">{tr("Porez")}</th><th className="n">{tr("Isplaćeno")}</th></tr></thead>
            <tbody>{j.redovi.map((r) => <tr key={r.rb}><td className="n" data-l={tr("Br.")}>{r.rb}</td><td data-l={tr("Osoba")}>{r.imePrezime}<small>{r.oib}</small></td><td data-l={tr("Oznake")}>{r.stjecatelj} {r.primitak}{r.neoporezivi > 0 && <small>{tr("Neoporezivo")} {r.sifraNeoporezivog}</small>}</td><td data-l={tr("Razdoblje")}>{datum(r.od)}<small>{tr("do")} {datum(r.do)}</small></td>
              <td className="n" data-l={tr("Sati")}>{r.sati || ""}{j.novi && !!r.prekovremeni && <small>{tr("prekovremeno")} {r.prekovremeni}</small>}{j.novi && !!r.bolovanje && <small>{tr("bolovanje")} {r.bolovanje}</small>}</td><td className="n" data-l={tr("Primitak")}>{ispisi(r.bruto || r.neoporezivi)}{j.novi && !!r.osnovna && <small>{tr("osnovna")} {ispisi(r.osnovna)}</small>}</td><Iznos oznaka={tr("Iz plaće")} c={r.mio1 + r.mio2} /><Iznos oznaka={tr("Na plaću")} c={r.zdravstveno} /><Iznos oznaka={tr("Porez")} c={r.porez} /><Iznos oznaka={tr("Isplaćeno")} c={r.isplaceno} nula /></tr>)}</tbody></table>
          <ZnacenjeOznaka x={x} redovi={j.redovi} />
        </>)}</Ucitano>
    </>
  );
}

export function PostavkePlace({ x }: X) {
  const p = usePodaci<PostavkePlaca | null>(`${x.api}/place/postavke`), t = usePodaci<Postavke | null>(`${x.api}/postavke`);
  const sve = { podaci: p.podaci !== undefined && t.podaci !== undefined ? { p: p.podaci, t: t.podaci } : undefined, greska: p.greska ?? t.greska, osvjezi: () => { p.osvjezi(); t.osvjezi(); } };
  return (
    <>
      <div className="bar"><h1>{tr("Konta i podaci za JOPPD")}</h1></div>
      <Ucitano p={sve}>{(d) => <ObrazacPostavki x={x} staro={d.p} t={d.t} />}</Ucitano>
    </>
  );
}

function ObrazacPostavki({ x, staro, t }: X & { staro: PostavkePlaca | null; t: Postavke | null }) {
  const s = useSlanje(), [k, promijeni] = useState<Partial<KontaPlace>>(staro?.konta ?? uobicajena(x, ZADANA_PLACE)), o = staro?.podnositelj, m = /^(.*?)\s+(\d\S*)$/.exec(t?.adresa ?? ""), [oznaka, uOznaku] = useState(String(o?.oznaka ?? 1));
  const [adresa, uAdresu] = useState<UlicaBroj>({ ulica: o?.ulica ?? m?.[1] ?? t?.adresa ?? "", kucniBroj: o?.kucniBroj ?? m?.[2] ?? "", mjesto: o?.mjesto ?? t?.mjesto ?? "" });
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => {
      await posalji(`${x.api}/place/postavke`, { konta: k, podnositelj: { oznaka: Number(oznaka), mjesto: f.mjesto, ulica: f.ulica, kucniBroj: f.kucniBroj, email: f.email } });
      vratiSeNa(`#/t/${x.tvrtka.id}/place`);
    }); }}>
      <h2>{tr("Konta")}</h2>
      <OUobicajenima x={x} nova={!staro} />
      <div className="two">{(Object.keys(NAZIVI_KONTA) as (keyof KontaPlace)[]).map((id) => <Izbor obavezno key={id} naziv={tr(NAZIVI_KONTA[id])} vrijednost={k[id] ?? ""} mogucnosti={uIzbor(x.konta)} promijeni={(v) => promijeni({ ...k, [id]: v })} />)}</div>
      <h2>{tr("Podnositelj JOPPD-a")}</h2>
      <div className="cetiri"><PoljaUlice x={x} v={adresa} promijeni={(a) => uAdresu((s) => ({ ...s, ...a }))} /></div>
      <div className="cetiri"><Polje naziv={tr("E-adresa")} name="email" type="email" defaultValue={o?.email ?? t?.email} maxLength={50} required /></div>
      <IzKataloga x={x} katalog="podnositelji" naziv={tr("Oznaka podnositelja")} vrijednost={oznaka} promijeni={uOznaku} obavezno />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Veza ikona="prekini" naziv={tr("Odustani")} href={`#/t/${x.tvrtka.id}/place`} /></div>
    </form>
  );
}
