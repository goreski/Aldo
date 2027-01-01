import { useState } from "react";
import type { Dopuna } from "../../src/dopune.ts";
import { ispisi, omjer, procitaj } from "../../src/iznos.ts";
import type { Dokument } from "../../src/knjige.ts";
import {
  CLANARINA, type GodinaNajma, type GodinaTurizma, istjece, JEDINICE, type Jedinica, KATEGORIJE_TURIZMA, type KategorijaTurizma, type Najam as Podaci, najamninaNaDan, type Nekretnina, OBVEZE_NAJMA, type Primitak, rasponPausala, type StanjeUgovora, stanjeUgovora, type Turizam, type Ugovor, VRSTE_NEKRETNINA, type VrstaNekretnine,
} from "../../src/najam.ts";
import type { Kalendar } from "../../src/rokovi.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Godine, Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { Izvornik } from "./Dokumenti.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { danas, datum, odgovara } from "./oblik.ts";
import { usePamti } from "./povratak.ts";
import { polja } from "./Prijava.tsx";
import { Stupac, useRedoslijed } from "./Stupac.tsx";
import { Upis } from "./Upis.tsx";
import { UlicaPolje } from "./Adresa.tsx";
import { useSifre } from "./Sifre.tsx";

interface X { x: Kontekst }
type UgovorSaStanjem = Ugovor & { stanje: Omit<StanjeUgovora, "mjeseci"> };
type Popis = Omit<Podaci, "ugovori"> & { ugovori: UgovorSaStanjem[] };
interface Obrazac<T> { pocetno?: Partial<T>; gotovo: () => void | Promise<void>; zatvori?: () => void }

const OVA = Number(danas().slice(0, 4)), ili = (t: string | undefined) => t?.trim() || undefined, smije = (x: Kontekst) => x.tvrtka.razina === "knjizi";
const mjesec = (m: string) => `${Number(m.slice(5))}/${m.slice(0, 4)}`, uPolje = (c: number | undefined) => (c === undefined ? "" : ispisi(c));
function centi(t: string | undefined, sto: string, minus = false): number {
  const n = procitaj(t ?? "", 2, minus);
  if (n === null) throw new Error(tr`${sto} upišite kao 1.234,56.`);
  return n;
}
const mozdaCenti = (t: string | undefined, sto: string) => (t?.trim() ? centi(t, sto) : undefined);
const useNajam = (x: Kontekst) => usePodaci<Popis>(`${x.api}/najam`);
const prviDan = (n: Podaci) => [...n.ugovori.map((u) => u.od), ...n.primici.map((p) => p.datum), ...n.nekretnine.flatMap((y) => (y.turizam ? [y.turizam.odobreno] : []))].sort()[0] ?? null;

function Potvrda({ x, ceka, gotovo }: X & { ceka: { id: string; predlozio: string }[]; gotovo: () => void }) {
  const s = useSlanje();
  if (!smije(x) || !ceka.length) return null;
  return <><div className="pitanje razmak bar"><span>{tr`Čeka potvrdu: ${ceka.length}. Predložio korisnik ${ceka[0]!.predlozio}.`}</span><button type="button" disabled={s.zauzet} onClick={() => void s.salji(async () => { await posalji(`${x.api}/najam/potvrdi`, { zapisi: ceka.map((z) => z.id) }); gotovo(); })}>{tr("Potvrdi sve")}</button></div><Greska>{s.greska}</Greska></>;
}
const Ceka = ({ z }: { z: { potvrdeno: boolean } }) => (z.potvrdeno ? null : <small className="istaknuto">{tr("Čeka potvrdu")}</small>);

function Dno({ x, s, z, gotovo, zatvori }: X & { s: ReturnType<typeof useSlanje>; z?: { id: string; potvrdeno: boolean }; gotovo: () => void | Promise<void>; zatvori?: () => void }) {
  return <>
    <Greska>{s.greska}</Greska>
    <div className="act"><button className="go" disabled={s.zauzet}>{z && !z.potvrdeno ? tr("Spremi i potvrdi") : tr("Spremi")}</button>{zatvori && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />}
      {z && <button type="button" disabled={s.zauzet} onClick={() => void s.salji(async () => { await posalji(`${x.api}/najam/${z.id}/obrisi`); await gotovo(); })}>{tr("Obriši")}</button>}</div>
  </>;
}

export function PregledNajma({ x }: X) {
  const [godina, odaberi] = usePamti("godina", OVA), sve = useNajam(x), g = usePodaci<GodinaNajma>(`${x.api}/najam/godina${upit({ godina })}`), k = usePodaci<Kalendar>(`${x.api}/kalendar${upit({ od: `${godina}-01-01`, do: `${godina}-12-31` })}`), s = useSlanje(), put = `#/t/${x.tvrtka.id}`;
  const obavljeno = new Set(k.podaci?.obavljeno.map((o) => o.kljuc));
  const oznaci = (kljuc: string, obavljen: boolean) => void s.salji(async () => { await posalji(`${x.api}/kalendar/obavljeno`, { kljuc, obavljen }); k.osvjezi(); });
  const za = (o: GodinaNajma["obveze"][number]) => o.opis ?? (o.za.includes("T") ? tr`${o.za.slice(6)}. tromjesečje ${o.za.slice(0, 4)}.` : o.za.length === 7 ? mjesec(o.za) : `${o.za}.`);
  return (
    <>
      <div className="bar"><h1>{tr("Pregled najma")}</h1><div className="act bez-ispisa"><Ispis x={x} /></div></div>
      <Ucitano p={sve}>{(n) => !n.nekretnine.length ? <p className="mut">{tr("Još nema nekretnina.")} {smije(x) && <a href={`${put}/nekretnine`}>{tr("Dodajte prvu")}</a>}</p> : (
        <>
          <div className="raz bez-ispisa"><Godine prvi={prviDan(n)} godina={godina} odaberi={odaberi} iduca={1} /></div>
          <p className="samo-ispis">{tr`Godina ${godina}.`}</p>
          <Ucitano p={g}>{(d) => {
            const dug = n.ugovori.reduce((a, u) => a + (u.potvrdeno ? u.stanje.dug : 0), 0), porez = d.ukupnoNajam.porez === null || d.ukupnoTurizam.porez === null ? null : d.ukupnoNajam.porez + d.ukupnoTurizam.porez;
            return (
              <>
                {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((y) => <li key={y}>{tr(y)}</li>)}</ul>}
                <div className="brojke"><div><strong>{ispisi(d.ukupnoNajam.primici)}</strong>{tr("ugovorene najamnine")}</div><div><strong>{ispisi(d.ukupnoTurizam.primici)}</strong>{tr("računi gostima")}</div><div><strong>{porez === null ? tr("Nepoznato") : ispisi(porez)}</strong>{tr("porez")}</div>{godina === OVA && <div><strong>{ispisi(dug)}</strong>{tr("najmoprimci kasne")}</div>}</div>
                <Greska>{s.greska}</Greska>
                <h2>{tr("Obveze")}</h2>
                {!d.obveze.length ? <p className="mut razmak">{tr`U ${godina}. nema obveza.`}</p> : (
                  <table className="stack razmak"><thead><tr><th>{tr("Rok")}</th><th>{tr("Obveza")}</th><th>{tr("Za")}</th><th className="n">{tr("Iznos")}</th><th className="bez-ispisa">{tr("Obavljeno")}</th></tr></thead>
                    <tbody>{d.obveze.map((o) => <tr key={o.kljuc}><td className="jedan-red" data-l={tr("Rok")}>{datum(o.datum)}</td><td data-l={tr("Obveza")}>{tr(OBVEZE_NAJMA[o.vrsta].naziv)}</td><td data-l={tr("Za")}>{za(o)}</td><Iznos oznaka={tr("Iznos")} c={o.iznos ?? 0} />
                      <td className="bez-ispisa" data-l={tr("Obavljeno")}><input type="checkbox" aria-label={tr`Obavljeno: ${tr(OBVEZE_NAJMA[o.vrsta].naziv)}, ${za(o)}`} checked={obavljeno.has(o.kljuc)} disabled={!smije(x) || s.zauzet || !k.podaci} onChange={(e) => oznaci(o.kljuc, e.target.checked)} /></td></tr>)}</tbody></table>)}
                {d.najam.length > 0 && <><h2>{tr("Dugoročni najam")}</h2>
                  <table className="stack razmak"><thead><tr><th>{tr("Nekretnina")}</th><th>{tr("Najmoprimac")}</th><th className="n">{tr("Naplaćeno")}</th><th className="n">{tr("Ugovoreno, moj dio")}</th><th className="n">{tr("Izdaci, 30 %")}</th><th className="n">{tr("Dohodak")}</th><th className="n">{tr("Porez")}</th></tr></thead>
                    <tbody>{d.najam.map((r) => <tr key={r.ugovorId}><td data-l={tr("Nekretnina")}>{r.nekretnina}</td><td data-l={tr("Najmoprimac")}><a href={`${put}/najmovi/${r.ugovorId}`}>{r.najmoprimac}</a></td><Iznos oznaka={tr("Naplaćeno")} c={r.naplaceno} nula /><Iznos oznaka={tr("Ugovoreno, moj dio")} c={r.primici} nula /><Iznos oznaka={tr("Izdaci, 30 %")} c={r.izdaci} nula /><Iznos oznaka={tr("Dohodak")} c={r.dohodak} nula />{r.porez === null ? <td className="n" data-l={tr("Porez")}>{tr("Nepoznato")}</td> : <Iznos oznaka={tr("Porez")} c={r.porez} nula />}</tr>)}</tbody></table></>}
                {d.turizam.length > 0 && <><h2>{tr("Turistički najam")}</h2>
                  <table className="stack razmak"><thead><tr><th>{tr("Nekretnina")}</th><th className="n">{tr("Računi gostima")}</th><th className="n">{tr("Kreveta ili jedinica")}</th><th className="n">{tr("Paušal")}</th><th className="n">{tr("Porez")}</th><th className="n">{tr("Pristojba")}</th><th className="n">{tr("Članarina")}</th></tr></thead>
                    <tbody>{d.turizam.map((r) => <tr key={r.nekretninaId}><td data-l={tr("Nekretnina")}>{r.naziv}</td><Iznos oznaka={tr("Računi gostima")} c={r.promet} nula /><td className="n" data-l={tr("Kreveta ili jedinica")}>{r.kreveti}{r.pomocni > 0 && ` + ${r.pomocni}`}</td><td className="n" data-l={tr("Paušal")}>{r.pausal !== null && ispisi(r.pausal)}{r.pausal !== null && !r.izOdluke && <small>{tr("bez odluke")}</small>}</td>
                      {r.porez === null ? <td className="n" data-l={tr("Porez")}>{tr("Nepoznato")}</td> : <Iznos oznaka={tr("Porez")} c={r.porez} nula />}<Iznos oznaka={tr("Pristojba")} c={r.pristojba ?? 0} /><Iznos oznaka={tr("Članarina")} c={r.clanarina} /></tr>)}</tbody></table></>}
                <p className="mut">{tr("Porez na najam je konačan, pa ne ulazi u godišnji porez na dohodak. Plaća se prema rješenju Porezne uprave. Ako rješenje ima drugi iznos, vrijedi rješenje.")}</p>
              </>);
          }}</Ucitano>
        </>)}</Ucitano>
    </>
  );
}

export function Nekretnine({ x }: X) {
  const p = useNajam(x), [mijenja, otvori] = useState<string | null>(null), gotovo = () => { otvori(null); p.osvjezi(); };
  const poredak = useRedoslijed((y: Nekretnina) => ({ naziv: y.naziv, mjesto: y.mjesto, vrsta: tr(VRSTE_NEKRETNINA[y.vrsta]) }), "naziv");
  return (
    <>
      <div className="bar"><h1>{tr("Nekretnine")}</h1><div className="act bez-ispisa"><Ispis x={x} />{smije(x) && <Radnja ikona="nova" className="go nova" naziv={tr("Dodaj nekretninu")} aria-expanded={mijenja === "nova"} onClick={() => otvori(mijenja === "nova" ? null : "nova")} />}</div></div>
      {mijenja === "nova" && <NekretninaObrazac x={x} gotovo={gotovo} zatvori={() => otvori(null)} />}
      <Ucitano p={p}>{({ nekretnine }) => {
        const m = nekretnine.find((y) => y.id === mijenja);
        return (
          <>
            <Potvrda x={x} ceka={nekretnine.filter((y) => !y.potvrdeno)} gotovo={gotovo} />
            {m && <NekretninaObrazac key={m.id} x={x} upisano={m} gotovo={gotovo} zatvori={() => otvori(null)} />}
            {!nekretnine.length ? mijenja !== "nova" && <p className="mut">{tr("Upišite nekretnine koje iznajmljujete. Podatke iz rješenja i ugovora može prenijeti i Claude.")}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="naziv">{tr("Naziv")}</Stupac><Stupac r={poredak} po="vrsta">{tr("Vrsta")}</Stupac><Stupac r={poredak} po="mjesto">{tr("Općina ili grad")}</Stupac><th className="n">{tr("Moj udio, %")}</th><th>{tr("Turistički najam")}</th>{smije(x) && <th />}</tr></thead>
                <tbody>{poredak.slozi(nekretnine).map((y) => <tr key={y.id}><td data-l={tr("Naziv")}>{y.naziv}{y.adresa && <small>{y.adresa}</small>}<Ceka z={y} /></td><td data-l={tr("Vrsta")}>{tr(VRSTE_NEKRETNINA[y.vrsta])}</td><td data-l={tr("Općina ili grad")}>{y.mjesto}</td><td className="n" data-l={tr("Moj udio, %")}>{ispisi(y.mojUdio, 2, 0)}</td>
                  <td data-l={tr("Turistički najam")}>{y.turizam && <>{tr`od ${datum(y.turizam.odobreno)}`}{y.turizam.prestanak && `, ${tr`prestanak ${datum(y.turizam.prestanak)}`}`}<small>{tr(KATEGORIJE_TURIZMA[y.turizam.kategorija])}</small></>}</td>
                  {smije(x) && <td className="n" data-l=""><Radnja ikona="postavke" naziv={tr("Izmijeni")} className="uzrub" onClick={() => { otvori(y.id); scrollTo(0, 0); }} /></td>}</tr>)}</tbody></table>)}
          </>);
      }}</Ucitano>
    </>
  );
}

type RedGodine = Record<keyof GodinaTurizma, string>;
function NekretninaObrazac({ x, upisano, pocetno, gotovo, zatvori }: X & Obrazac<Nekretnina> & { upisano?: Nekretnina }) {
  const n: Partial<Nekretnina> | undefined = upisano ?? pocetno, t: Partial<Turizam> | undefined = n?.turizam, s = useSlanje();
  const [vrsta, odaberi] = useState<string>(n?.vrsta ?? (pocetno ? "" : "stan")), [turisti, ukljuci] = useState(!!t), [jedinica, odaberiJedinicu] = useState<Jedinica>(t?.jedinica ?? "krevet"), [kategorija, odaberiKategoriju] = useState<string>(t?.kategorija ?? "");
  const [godine, upisi] = useState<RedGodine[]>(() => t?.godine?.length ? t.godine.map((g) => ({ godina: String(g.godina ?? ""), kreveti: String(g.kreveti ?? ""), pomocni: g.pomocni ? String(g.pomocni) : "", pausal: uPolje(g.pausal), pristojba: uPolje(g.pristojba), clanarina: uPolje(g.clanarina) })) : [{ godina: String(OVA), kreveti: "", pomocni: "", pausal: "", pristojba: "", clanarina: "" }]);
  const [mjesto, uMjesto] = useState(n?.mjesto ?? ""), opcine = (useSifre(x, "opcine") ?? []).map((o) => ({ vrijednost: o.naziv, opis: o.opis }));
  const promijeni = (i: number, polje: keyof RedGodine, v: string) => upisi(godine.map((g, j) => (j === i ? { ...g, [polje]: v } : g)));
  const zadnja = godine.at(-1)!, raspon = kategorija ? rasponPausala(Math.max(Number(zadnja.godina) || OVA, OVA), kategorija as KategorijaTurizma) : undefined, uKrevetima = jedinica === "krevet";
  const cijeli = (v: string) => { const b = Number(v || 0); if (!Number.isInteger(b) || b < 0) throw new Error(tr("Broj kreveta ili jedinica upišite kao cijeli broj.")); return b; };
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      void s.salji(async () => {
        await posalji(`${x.api}/najam/nekretnine`, {
          id: upisano?.id, naziv: f.naziv, vrsta, adresa: ili(f.adresa), mjesto: f.mjesto, mojUdio: centi(f.udio, tr("Udio")), napomena: ili(f.napomena),
          turizam: turisti ? { odobreno: f.odobreno, prestanak: ili(f.prestanak), jedinica, kategorija, obroci: f.obroci === "on", godine: godine.map((g) => ({ godina: Number(g.godina), kreveti: cijeli(g.kreveti), pomocni: cijeli(g.pomocni), pausal: mozdaCenti(g.pausal, tr("Paušal")), pristojba: mozdaCenti(g.pristojba, tr("Pristojba")), clanarina: mozdaCenti(g.clanarina, tr("Članarina")) })) } : undefined,
        });
        await gotovo();
      });
    }}>
      <div className="two"><Polje naziv={tr("Naziv")} name="naziv" defaultValue={n?.naziv} maxLength={100} autoFocus required /><Izbor naziv={tr("Vrsta")} mogucnosti={Object.entries(VRSTE_NEKRETNINA).map(([id, naziv]) => ({ id, naziv: tr(naziv) }))} vrijednost={vrsta} promijeni={(v) => odaberi(v as VrstaNekretnine)} obavezno /></div>
      <div className="two"><UlicaPolje x={x} naziv={tr("Adresa")} name="adresa" defaultValue={n?.adresa} maxLength={200} gdje={mjesto} odabrano={(a) => uMjesto(mjesto.trim() || a.nazivOpcine || a.mjesto)} /><Upis naziv={tr("Općina ili grad")} name="mjesto" ponuda={opcine} value={mjesto} onChange={(e) => uMjesto(e.target.value)} maxLength={100} required /></div>
      <div className="cetiri"><Polje naziv={tr("Moj udio, %")} name="udio" className="desno" inputMode="decimal" defaultValue={ispisi(n?.mojUdio ?? 10_000, 2, 0)} required /></div>
      <p className="mut">{tr("Kad je suvlasnika više, svaki plaća porez na svoj dio najamnine.")}</p>
      <label className="kvacica"><input type="checkbox" checked={turisti} onChange={(e) => ukljuci(e.target.checked)} /> {tr("Iznajmljuje se turistima, uz rješenje o odobrenju")}</label>
      {turisti && <>
        <div className="cetiri"><Polje naziv={tr("Dan odobrenja")} name="odobreno" type="date" defaultValue={t?.odobreno} required /><Polje naziv={tr("Dan prestanka")} name="prestanak" type="date" defaultValue={t?.prestanak} />
          <Izbor naziv={tr("Kategorija mjesta")} mogucnosti={["I", "II", "III", "IV", "0"].map((id) => ({ id, naziv: tr(KATEGORIJE_TURIZMA[id as KategorijaTurizma]) }))} vrijednost={kategorija} promijeni={odaberiKategoriju} obavezno /></div>
        <p className="mut">{tr("Kategorija turističkog mjesta, a ne broj zvjezdica. Određuje iznos poreza kad općina ili grad nema svoju odluku.")}</p>
        <Izbor naziv={tr("Porez se plaća po")} mogucnosti={Object.entries(JEDINICE).map(([id, naziv]) => ({ id, naziv: tr(naziv) }))} vrijednost={jedinica} promijeni={(v) => odaberiJedinicu(v as Jedinica)} />
        <h3>{tr("Podaci po godinama")}</h3>
        <p className="mut">{raspon ? tr`Vrijede od upisane godine dok ne dodate noviju. Paušal je iz odluke općine ili grada, za ovu kategoriju od ${ispisi(raspon[0])} do ${ispisi(raspon[1])} eura. Bez upisa se računa ${ispisi(raspon[2])}. Pristojba je iz odluke županije, a članarina je ${ispisi(CLANARINA[jedinica])}.` : tr("Vrijede od upisane godine dok ne dodate noviju. Paušal je iz odluke općine ili grada, a pristojba iz odluke županije.")}</p>
        {godine.map((g, i) => <div key={i} className="cetiri">
          <Polje naziv={tr("Od godine")} value={g.godina} inputMode="numeric" pattern="20\d\d" title={tr("Četiri znamenke, na primjer 2027")} onChange={(e) => promijeni(i, "godina", e.target.value)} required />
          <Polje naziv={uKrevetima ? tr("Glavnih kreveta") : tr("Jedinica")} className="desno" value={g.kreveti} inputMode="numeric" onChange={(e) => promijeni(i, "kreveti", e.target.value)} required />
          {uKrevetima && <Polje naziv={tr("Pomoćnih")} className="desno" value={g.pomocni} inputMode="numeric" onChange={(e) => promijeni(i, "pomocni", e.target.value)} />}
          <Polje naziv={tr("Paušal")} className="desno" value={g.pausal} inputMode="decimal" onChange={(e) => promijeni(i, "pausal", e.target.value)} /><Polje naziv={tr("Pristojba")} className="desno" value={g.pristojba} inputMode="decimal" onChange={(e) => promijeni(i, "pristojba", e.target.value)} /><Polje naziv={tr("Članarina")} className="desno" value={g.clanarina} inputMode="decimal" onChange={(e) => promijeni(i, "clanarina", e.target.value)} />
          {godine.length > 1 && <Radnja ikona="prekini" naziv={tr("Ukloni godinu")} onClick={() => upisi(godine.filter((_, j) => j !== i))} />}
        </div>)}
        <button type="button" onClick={() => upisi([...godine, { ...zadnja, godina: String((Number(zadnja.godina) || OVA) + 1) }])}>{tr("Dodaj godinu")}</button>
        <label className="kvacica"><input type="checkbox" name="obroci" defaultChecked={t?.obroci} /> {tr("Pristojbu i članarinu plaćam u tri obroka")}</label>
      </>}
      <Polje naziv={tr("Napomena")} name="napomena" defaultValue={n?.napomena} maxLength={500} />
      <Dno x={x} s={s} z={upisano} gotovo={gotovo} zatvori={zatvori} />
    </form>
  );
}

export function Najmovi({ x }: X) {
  const p = useNajam(x), [dodaje, otvori] = useState<"ugovor" | "uplata" | null>(null), [trazi, postavi] = usePamti("trazi", ""), gotovo = () => { otvori(null); p.osvjezi(); }, sada = danas();
  const naziv = (id: string) => p.podaci?.nekretnine.find((n) => n.id === id)?.naziv ?? "";
  const poredak = useRedoslijed((y: UgovorSaStanjem) => ({ najmoprimac: y.najmoprimac, nekretnina: naziv(y.nekretninaId), od: y.od, najamnina: najamninaNaDan(y, sada), dug: y.stanje.dug }), "-od");
  return (
    <>
      <div className="bar"><h1>{tr("Ugovori o najmu")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži najmoprimca ili nekretninu")} aria-label={tr("Traži ugovor")} value={trazi} onChange={(e) => postavi(e.target.value)} /><Ispis x={x} />
        {smije(x) && <><Radnja ikona="ulazni" naziv={tr("Upiši uplatu")} aria-expanded={dodaje === "uplata"} onClick={() => otvori(dodaje === "uplata" ? null : "uplata")} /><Radnja ikona="nova" className="go nova" naziv={tr("Dodaj ugovor")} aria-expanded={dodaje === "ugovor"} onClick={() => otvori(dodaje === "ugovor" ? null : "ugovor")} /></>}</div></div>
      <Ucitano p={p}>{(n) => {
        const v = n.ugovori.filter((u) => odgovara(`${u.najmoprimac} ${naziv(u.nekretninaId)}`, trazi)), ceka = [...n.ugovori, ...n.primici.filter((y) => y.vrsta === "najamnina")].filter((y) => !y.potvrdeno);
        return (
          <>
            {dodaje === "ugovor" && <UgovorObrazac x={x} n={n} gotovo={gotovo} zatvori={() => otvori(null)} />}{dodaje === "uplata" && <UplataObrazac x={x} n={n} gotovo={gotovo} zatvori={() => otvori(null)} />}
            <Potvrda x={x} ceka={ceka} gotovo={gotovo} />
            {!v.length ? !dodaje && <p className="mut">{n.ugovori.length ? tr("Nema takvog ugovora.") : tr("Još nema ugovora o najmu.")}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="najmoprimac">{tr("Najmoprimac")}</Stupac><Stupac r={poredak} po="nekretnina">{tr("Nekretnina")}</Stupac><Stupac r={poredak} po="od">{tr("Trajanje")}</Stupac><Stupac r={poredak} po="najamnina" n>{tr("Najamnina")}</Stupac><Stupac r={poredak} po="dug" n>{tr("Kasni")}</Stupac></tr></thead>
                <tbody>{poredak.slozi(v).map((u) => <tr key={u.id}><td data-l={tr("Najmoprimac")}><a href={`#/t/${x.tvrtka.id}/najmovi/${u.id}`}>{u.najmoprimac}</a><Ceka z={u} /></td><td data-l={tr("Nekretnina")}>{naziv(u.nekretninaId)}</td>
                  <td data-l={tr("Trajanje")}>{trajanje(u)}{u.do && u.do < sada ? <small>{tr("završen")}</small> : istjece(u, sada) && <small className="istaknuto">{tr("uskoro istječe")}</small>}</td><Iznos oznaka={tr("Najamnina")} c={najamninaNaDan(u, sada)} /><td className="n" data-l={tr("Kasni")}>{u.stanje.dug > 0 && <>{ispisi(u.stanje.dug)}<small>{tr`od ${datum(u.stanje.kasniOd!)}`}</small></>}</td></tr>)}</tbody></table>)}
          </>);
      }}</Ucitano>
    </>
  );
}
const trajanje = (u: Ugovor) => (u.do ? `${datum(u.od)} – ${datum(u.do)}` : tr`od ${datum(u.od)}, neodređeno`);

export function EkranUgovora({ x, id }: X & { id: string }) {
  const p = useNajam(x), dokumenti = usePodaci<Dokument[]>(`${x.api}/dokumenti`), [mijenja, otvori] = useState<string | null>(null), gotovo = () => { otvori(null); p.osvjezi(); };
  return <Ucitano p={p}>{(n) => {
    const u = n.ugovori.find((y) => y.id === id);
    if (!u) return <p className="mut">{tr("Ugovor ne postoji.")} <a href={`#/t/${x.tvrtka.id}/najmovi`}>{tr("Ugovori o najmu")}</a></p>;
    const uplate = n.primici.filter((y) => y.zaId === id).reverse(), s = stanjeUgovora(u, n.primici, danas()), uplata = uplate.find((y) => y.id === mijenja), dok = dokumenti.podaci?.find((d) => d.id === u.dokumentId);
    const podaci: [string, React.ReactNode][] = [[tr("Nekretnina"), n.nekretnine.find((y) => y.id === u.nekretninaId)?.naziv], [tr("Sklopljen"), datum(u.sklopljen)], [tr("Trajanje"), trajanje(u)], [tr("Najamnina"), `${ispisi(najamninaNaDan(u, danas()))} EUR`], [tr("Plaća se do"), tr`${u.danPlacanja}. u mjesecu`],
      ...(u.oib ? [[tr("OIB"), u.oib] as [string, string]] : []), ...(u.polog ? [[tr("Polog"), `${ispisi(u.polog)} EUR`] as [string, string]] : []), [tr("Prijava Poreznoj upravi"), u.ovjeren ? tr("Dostavlja javni bilježnik") : tr("Dostavljate sami, u roku od osam dana")], ...(dok ? [[tr("Dokument"), <Izvornik x={x} id={dok.id} naziv={dok.naziv} />] as [string, React.ReactNode]] : []), ...(u.napomena ? [[tr("Napomena"), u.napomena] as [string, string]] : [])];
    return (
      <>
        <div className="bar"><h1>{u.najmoprimac}</h1><div className="act bez-ispisa"><Ispis x={x} />{smije(x) && <><Radnja ikona="postavke" naziv={tr("Izmijeni ugovor")} aria-expanded={mijenja === "ugovor"} onClick={() => otvori(mijenja === "ugovor" ? null : "ugovor")} />{u.potvrdeno && <Radnja ikona="nova" className="go nova" naziv={tr("Upiši uplatu")} aria-expanded={mijenja === "uplata"} onClick={() => otvori(mijenja === "uplata" ? null : "uplata")} />}</>}</div></div>
        <Potvrda x={x} ceka={[u, ...uplate].filter((y) => !y.potvrdeno)} gotovo={gotovo} />
        {mijenja === "ugovor" && <UgovorObrazac x={x} n={n} upisano={u} gotovo={gotovo} zatvori={() => otvori(null)} />}
        {(mijenja === "uplata" || uplata) && <UplataObrazac key={mijenja} x={x} n={n} upisano={uplata} pocetno={uplata ? undefined : { zaId: id, iznos: s.dug || najamninaNaDan(u, danas()) }} gotovo={gotovo} zatvori={() => otvori(null)} />}
        <div className="brojke"><div><strong>{ispisi(s.dug)}</strong>{s.kasniOd ? tr`kasni od ${datum(s.kasniOd)}` : tr("ništa ne kasni")}</div><div><strong>{ispisi(s.preplaceno)}</strong>{tr("plaćeno unaprijed")}</div></div>
        <ul className="redovi razmak">{podaci.map(([k, v]) => <li key={k}><span className="mut">{k}</span><span>{v}</span></li>)}</ul>
        <h2>{tr("Najamnine po mjesecima")}</h2>
        <table className="stack razmak"><thead><tr><th>{tr("Mjesec")}</th><th>{tr("Dospijeće")}</th><th className="n">{tr("Iznos")}</th><th className="n">{tr("Plaćeno")}</th><th>{tr("Stanje")}</th></tr></thead>
          <tbody>{[...s.mjeseci].reverse().map((m) => <tr key={m.mjesec}><td data-l={tr("Mjesec")}>{mjesec(m.mjesec)}</td><td data-l={tr("Dospijeće")}>{datum(m.dospijece)}</td><Iznos oznaka={tr("Iznos")} c={m.iznos} nula /><Iznos oznaka={tr("Plaćeno")} c={m.placeno} /><td data-l={tr("Stanje")}>{m.placeno === m.iznos ? tr("Plaćeno") : m.dospijece < danas() ? <span className="istaknuto">{tr("Kasni")}</span> : tr("Još nije dospjelo")}</td></tr>)}</tbody></table>
        <h2>{tr("Uplate")}</h2>
        {!uplate.length ? <p className="mut">{tr("Još nema uplata.")}</p> : (
          <table className="stack"><thead><tr><th>{tr("Datum")}</th><th>{tr("Opis")}</th><th className="n">{tr("Iznos")}</th>{smije(x) && <th />}</tr></thead>
            <tbody>{uplate.map((y) => <tr key={y.id}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Opis")}>{y.opis}<Ceka z={y} /></td><Iznos oznaka={tr("Iznos")} c={y.iznos} />{smije(x) && <td className="n" data-l=""><Radnja ikona="postavke" naziv={tr("Izmijeni")} className="uzrub" onClick={() => { otvori(y.id); scrollTo(0, 0); }} /></td>}</tr>)}</tbody></table>)}
      </>);
  }}</Ucitano>;
}

const izborNekretnine = (n: Podaci, samoTurizam = false) => n.nekretnine.filter((y) => !samoTurizam || y.turizam).map((y) => ({ id: y.id, naziv: y.naziv, opis: y.mjesto }));
const NemaNekretnina = ({ x, tekst }: X & { tekst: string }) => <p className="pitanje razmak">{tekst} <a href={`#/t/${x.tvrtka.id}/nekretnine`}>{tr("Nekretnine")}</a></p>;

function UgovorObrazac({ x, n, upisano, pocetno, gotovo, zatvori }: X & Obrazac<Ugovor> & { n: Podaci; upisano?: Ugovor }) {
  const u: Partial<Ugovor> | undefined = upisano ?? pocetno, s = useSlanje(), dokumenti = usePodaci<Dokument[]>(`${x.api}/dokumenti`);
  const [nekretninaId, odaberi] = useState(u?.nekretninaId ?? (n.nekretnine.length === 1 ? n.nekretnine[0]!.id : "")), [dokumentId, odaberiDokument] = useState(u?.dokumentId ?? ""), [ovjeren, ovjeri] = useState(u?.ovjeren ?? false);
  const [promjene, upisi] = useState(() => (u?.promjene ?? []).map((p) => ({ od: p.od ?? "", iznos: uPolje(p.iznos) })));
  if (!n.nekretnine.length) return <NemaNekretnina x={x} tekst={tr("Prvo upišite nekretninu.")} />;
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      void s.salji(async () => {
        await posalji(`${x.api}/najam/ugovori`, {
          id: upisano?.id, nekretninaId, najmoprimac: f.najmoprimac, oib: ili(f.oib), sklopljen: f.sklopljen, od: f.od, do: ili(f.do), najamnina: centi(f.najamnina, tr("Najamninu")), danPlacanja: Number(f.danPlacanja), polog: mozdaCenti(f.polog, tr("Polog")), ovjeren,
          promjene: promjene.map((p) => ({ od: p.od, iznos: centi(p.iznos, tr("Najamninu")) })), dokumentId: dokumentId || undefined, napomena: ili(f.napomena),
        });
        await gotovo();
      });
    }}>
      <Izbor naziv={tr("Nekretnina")} mogucnosti={izborNekretnine(n)} vrijednost={nekretninaId} promijeni={odaberi} obavezno />
      <div className="two"><Upis naziv={tr("Najmoprimac")} name="najmoprimac" ponuda={n.ugovori.map((y) => ({ vrijednost: y.najmoprimac }))} defaultValue={u?.najmoprimac} maxLength={200} required /><Polje naziv={tr("OIB")} name="oib" defaultValue={u?.oib} inputMode="numeric" pattern="\d{11}" title={tr("OIB ima 11 znamenki")} /></div>
      <div className="cetiri"><Polje naziv={tr("Dan potpisa")} name="sklopljen" type="date" defaultValue={u?.sklopljen} required /><Polje naziv={tr("Prvi dan najma")} name="od" type="date" defaultValue={u?.od} required /><Polje naziv={tr("Zadnji dan najma")} name="do" type="date" defaultValue={u?.do} /></div>
      <p className="mut">{tr("Zadnji dan ostavite prazan kad je ugovor na neodređeno. Kad najam prestane, upišite ga i Aldo više ne računa porez.")}</p>
      <div className="cetiri"><Polje naziv={tr("Najamnina mjesečno")} name="najamnina" className="desno" inputMode="decimal" defaultValue={uPolje(u?.najamnina)} required /><Polje naziv={tr("Dan plaćanja u mjesecu")} name="danPlacanja" className="desno" type="number" min={1} max={31} defaultValue={u?.danPlacanja ?? (pocetno ? "" : 10)} required /><Polje naziv={tr("Polog")} name="polog" className="desno" inputMode="decimal" defaultValue={uPolje(u?.polog)} /></div>
      {promjene.map((p, i) => <div key={i} className="cetiri"><Polje naziv={tr("Nova najamnina od")} type="date" value={p.od} onChange={(e) => upisi(promjene.map((y, j) => (j === i ? { ...y, od: e.target.value } : y)))} required /><Polje naziv={tr("Najamnina mjesečno")} className="desno" inputMode="decimal" value={p.iznos} onChange={(e) => upisi(promjene.map((y, j) => (j === i ? { ...y, iznos: e.target.value } : y)))} required /><Radnja ikona="prekini" naziv={tr("Ukloni promjenu")} onClick={() => upisi(promjene.filter((_, j) => j !== i))} /></div>)}
      <button type="button" onClick={() => upisi([...promjene, { od: "", iznos: "" }])}>{tr("Dodaj promjenu najamnine")}</button>
      <label className="kvacica"><input type="checkbox" checked={ovjeren} onChange={(e) => ovjeri(e.target.checked)} /> {tr("Ugovor je ovjeren ili solemniziran kod javnog bilježnika")}</label>
      <p className="mut">{ovjeren ? tr("Bilježnik ga sam dostavlja Poreznoj upravi.") : tr("Dostavite ga Poreznoj upravi u roku od osam dana. Aldo rok stavlja u kalendar.")}</p>
      {!!dokumenti.podaci?.length && <Izbor naziv={tr("Ugovor iz dokumenata")} mogucnosti={[{ id: "", naziv: tr("Bez dokumenta") }, ...dokumenti.podaci.map((d) => ({ id: d.id, naziv: d.naziv }))]} vrijednost={dokumentId} promijeni={odaberiDokument} />}
      <Polje naziv={tr("Napomena")} name="napomena" defaultValue={u?.napomena} maxLength={500} />
      <Dno x={x} s={s} z={upisano} gotovo={gotovo} zatvori={zatvori} />
    </form>
  );
}

function UplataObrazac({ x, n, upisano, pocetno, gotovo, zatvori }: X & Obrazac<Primitak> & { n: Podaci; upisano?: Primitak }) {
  const p: Partial<Primitak> | undefined = upisano ?? pocetno, s = useSlanje(), [ugovorId, odaberi] = useState(p?.zaId ?? (n.ugovori.length === 1 ? n.ugovori[0]!.id : ""));
  if (!n.ugovori.length) return <p className="pitanje razmak">{tr("Prvo dodajte ugovor o najmu.")}</p>;
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      void s.salji(async () => { await posalji(`${x.api}/najam/najamnine`, { id: upisano?.id, ugovorId, datum: f.datum, iznos: centi(f.iznos, tr("Iznos")), opis: ili(f.opis), referenca: p?.referenca }); await gotovo(); });
    }}>
      <Izbor naziv={tr("Ugovor")} mogucnosti={n.ugovori.map((u) => ({ id: u.id, naziv: u.najmoprimac, opis: n.nekretnine.find((y) => y.id === u.nekretninaId)?.naziv }))} vrijednost={ugovorId} promijeni={odaberi} obavezno />
      <div className="cetiri"><Polje naziv={tr("Dan uplate")} name="datum" type="date" defaultValue={p?.datum ?? danas()} max={danas()} required /><Polje naziv={tr("Iznos")} name="iznos" className="desno" inputMode="decimal" defaultValue={uPolje(p?.iznos)} required /></div>
      <Polje naziv={tr("Opis")} name="opis" defaultValue={p?.opis} maxLength={200} />
      <p className="mut">{tr("Uplata zatvara najstarije neplaćene mjesece. Režije i polog ne upisujte.")}</p>
      <Dno x={x} s={s} z={upisano} gotovo={gotovo} zatvori={zatvori} />
    </form>
  );
}

export function TuristickiNajam({ x }: X) {
  const p = useNajam(x), [godina, odaberi] = usePamti("godina", OVA), [mijenja, otvori] = useState<string | null>(null), gotovo = () => { otvori(null); p.osvjezi(); };
  const poredak = useRedoslijed((y: Primitak) => ({ datum: y.datum, oznaka: y.oznaka ?? "", iznos: y.iznos }), "datum", "redoslijed", "-datum");
  return (
    <>
      <div className="bar"><h1>{tr("Turistički najam")}</h1><div className="act bez-ispisa"><Ispis x={x} />{smije(x) && <><Radnja ikona="pdv" naziv={tr("Dodaj proviziju platforme")} aria-expanded={mijenja === "provizija"} onClick={() => otvori(mijenja === "provizija" ? null : "provizija")} /><Radnja ikona="nova" className="go nova" naziv={tr("Dodaj račun gostu")} aria-expanded={mijenja === "gost"} onClick={() => otvori(mijenja === "gost" ? null : "gost")} /></>}</div></div>
      <Ucitano p={p}>{(n) => {
        const svi = n.primici.filter((y) => y.vrsta !== "najamnina"), ove = svi.filter((y) => y.datum.startsWith(`${godina}-`)), racuni = ove.filter((y) => y.vrsta === "gost"), provizije = ove.filter((y) => y.vrsta === "provizija"), m = svi.find((y) => y.id === mijenja), naziv = (id: string) => n.nekretnine.find((y) => y.id === id)?.naziv;
        const tablica = (redovi: Primitak[], oznaka: string, zbroj: string) => (
          <table className="stack razmak"><thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="oznaka">{oznaka}</Stupac><th>{tr("Nekretnina")}</th><th>{tr("Opis")}</th><Stupac r={poredak} po="iznos" n>{tr("Iznos")}</Stupac>{smije(x) && <th className="bez-ispisa" />}</tr></thead>
            <tbody>{poredak.slozi(redovi).map((y) => <tr key={y.id}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={oznaka}>{y.oznaka}<Ceka z={y} /></td><td data-l={tr("Nekretnina")}>{naziv(y.zaId)}</td><td data-l={tr("Opis")}>{y.opis}</td><Iznos oznaka={tr("Iznos")} c={y.iznos} />{smije(x) && <td className="n bez-ispisa" data-l=""><Radnja ikona="postavke" naziv={tr("Izmijeni")} className="uzrub" onClick={() => { otvori(y.id); scrollTo(0, 0); }} /></td>}</tr>)}
              <tr className="zb"><td colSpan={4}>{zbroj}</td><Iznos oznaka={tr("Ukupno")} c={redovi.reduce((a, y) => a + y.iznos, 0)} nula />{smije(x) && <td className="bez-ispisa" />}</tr></tbody></table>);
        const pdv = [...new Set(provizije.map((y) => y.datum.slice(0, 7)))].sort().map((k) => ({ k, iznos: omjer(provizije.filter((y) => y.datum.startsWith(k)).reduce((a, y) => a + y.iznos, 0), 25, 100) }));
        return (
          <>
            {!n.nekretnine.some((y) => y.turizam) ? <NemaNekretnina x={x} tekst={tr("Prvo uz nekretninu upišite rješenje o odobrenju.")} /> : <>
              {(mijenja === "gost" || mijenja === "provizija" || m) && <RacunObrazac key={mijenja} x={x} n={n} upisano={m} pocetno={m ? undefined : { vrsta: mijenja as "gost" | "provizija" }} gotovo={gotovo} zatvori={() => otvori(null)} />}
              <Potvrda x={x} ceka={svi.filter((y) => !y.potvrdeno)} gotovo={gotovo} />
              <div className="raz bez-ispisa"><Godine prvi={prviDan(n)} godina={godina} odaberi={odaberi} /></div>
              <h2>{tr`Evidencija o prometu za ${godina}.`}</h2>
              {racuni.length ? tablica(racuni, tr("Broj računa"), tr("Ukupno")) : <p className="mut razmak">{tr("Upišite sve izdane račune, i one koji nisu plaćeni.")}</p>}
              {provizije.length > 0 && <div className="bez-ispisa"><h2>{tr("Provizije stranih platformi")}</h2>{tablica(provizije, tr("Broj računa platforme"), tr("Ukupno"))}
                <h2>{tr("PDV na provizije")}</h2><table className="stack razmak"><thead><tr><th>{tr("Mjesec")}</th><th className="n">{tr("PDV, 25 %")}</th></tr></thead><tbody>{pdv.map((y) => <tr key={y.k}><td data-l={tr("Mjesec")}>{mjesec(y.k)}</td><Iznos oznaka={tr("PDV, 25 %")} c={y.iznos} /></tr>)}</tbody></table>
                <p className="mut">{tr("Prijavljuje se i plaća do kraja idućeg mjeseca. Za platformu iz EU trebate PDV identifikacijski broj te uz obrazac PDV predajete i PDV-S.")}</p></div>}
            </>}
          </>);
      }}</Ucitano>
    </>
  );
}

function RacunObrazac({ x, n, upisano, pocetno, gotovo, zatvori }: X & Obrazac<Primitak> & { n: Podaci; upisano?: Primitak }) {
  const p: Partial<Primitak> | undefined = upisano ?? pocetno, s = useSlanje(), moguce = izborNekretnine(n, true), [nekretninaId, odaberi] = useState(p?.zaId ?? (moguce.length === 1 ? moguce[0]!.id : "")), [vrsta, odaberiVrstu] = useState(p?.vrsta === "provizija" ? "provizija" : "gost"), gost = vrsta === "gost";
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      void s.salji(async () => { await posalji(`${x.api}/najam/racuni`, { id: upisano?.id, nekretninaId, vrsta, datum: f.datum, oznaka: ili(f.oznaka), iznos: centi(f.iznos, tr("Iznos"), gost), opis: ili(f.opis) }); await gotovo(); });
    }}>
      <div className="seg">{([["gost", tr("Račun gostu")], ["provizija", tr("Provizija platforme")]] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => odaberiVrstu(v)}>{t}</button>)}</div>
      <Izbor naziv={tr("Nekretnina")} mogucnosti={moguce} vrijednost={nekretninaId} promijeni={odaberi} obavezno />
      <div className="cetiri"><Polje naziv={tr("Datum računa")} name="datum" type="date" defaultValue={p?.datum ?? danas()} max={danas()} required /><Polje key={vrsta} naziv={tr("Broj računa")} name="oznaka" defaultValue={p?.oznaka} maxLength={50} required={gost} /><Polje naziv={tr("Iznos")} name="iznos" className="desno" inputMode="decimal" defaultValue={uPolje(p?.iznos)} required /></div>
      <Polje naziv={tr("Opis")} name="opis" defaultValue={p?.opis} maxLength={200} />
      <p className="mut">{gost ? tr("Upišite puni iznos računa, prije provizije platforme. Storno upišite s minusom.") : tr("Upišite samo proviziju strane platforme. Na nju plaćate PDV od 25 %, a računi gostima ostaju bez PDV-a.")}</p>
      <Dno x={x} s={s} z={upisano} gotovo={gotovo} zatvori={zatvori} />
    </form>
  );
}

export function DopunaNajma({ x, d, gotovo }: X & { d: Dopuna; gotovo: () => Promise<void> }) {
  const p = useNajam(x), { ugovorId, nekretninaId, ...ostalo } = d.podaci as Record<string, any>;
  return <Ucitano p={p}>{(n) => {
    if (d.vrsta === "nekretnina") return <NekretninaObrazac x={x} pocetno={d.podaci as Partial<Nekretnina>} gotovo={gotovo} />;
    if (d.vrsta === "najam") return <UgovorObrazac x={x} n={n} pocetno={d.podaci as Partial<Ugovor>} gotovo={gotovo} />;
    const pocetno = { datum: "", ...ostalo, zaId: ugovorId ?? nekretninaId } as Partial<Primitak>;
    return d.vrsta === "najamnina" ? <UplataObrazac x={x} n={n} pocetno={pocetno} gotovo={gotovo} /> : <RacunObrazac x={x} n={n} pocetno={pocetno} gotovo={gotovo} />;
  }}</Ucitano>;
}
