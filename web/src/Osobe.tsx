import { type FormEvent, type ReactNode, useState } from "react";
import { ispisi } from "../../src/iznos.ts";
import { type KadrovskiPodaci, ODSUTNOSTI, PRAZNI, type Rok, type StanjeOdmora, type Uvjerenje, VRSTE_UGOVORA, type VrstaOdsutnosti, type VrstaUgovora } from "../../src/kadrovska.ts";
import type { Dopuna } from "../../src/dopune.ts";
import { imaPlacu, INVALIDNOST, type Invalidnost, jeRadnik, NAJVISE_DJECE, type Osoba, type Uloga, ULOGE } from "../../src/place.ts";
import { type Podaci, posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { type Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Upis } from "./Upis.tsx";
import { tr } from "./jezik.ts";
import { danas, datum, odgovara } from "./oblik.ts";
import { Opcina, useSifre } from "./Sifre.tsx";
import type { Sifra } from "../../src/sifre/index.ts";
import type { NadjenaAdresa } from "../../src/server/adrese/index.ts";
import { UlicaPolje } from "./Adresa.tsx";
import { iznosPolja, izDodataka, uDodatke, UnosDodataka } from "./Place.tsx";
import { polja } from "./Prijava.tsx";
import { usePamti, vratiSeNa } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
type Osnovno = "id" | "potvrden" | "predlozio" | "sifra" | "ime" | "prezime" | "oib" | "datumRodenja" | "adresa" | "email" | "telefon" | "uloge" | "radnoMjesto" | "zaposlenOd" | "zaposlenDo" | "tjedniSati";
type Upisana = Pick<Osoba, Osnovno> & Partial<Omit<Osoba, Osnovno>>;
interface Evidencija { id: string; ugovor: VrstaUgovora; odmor: StanjeOdmora; rokovi: Rok[]; nedostaje: string[]; odsutan: { vrsta: VrstaOdsutnosti; do: string } | null }
interface Karton { podaci: KadrovskiPodaci; nedostaje: string[] }

const punoIme = (r: { ime: string; prezime: string }) => `${r.prezime} ${r.ime}`;
const ili = (t: string | undefined) => t?.trim() || undefined;
const oba = <A, B>(a: Podaci<A>, b: Podaci<B>, treba: boolean): Podaci<{ a: A; b: B | undefined }> => ({
  podaci: a.podaci && (b.podaci || !treba) ? { a: a.podaci, b: b.podaci } : undefined, greska: a.greska ?? b.greska, osvjezi: () => { a.osvjezi(); b.osvjezi(); },
});
const prava = (x: Kontekst) => ({ smije: x.tvrtka.razina === "knjizi", kadrovska: !x.tvrtka.nedostupni.includes("kadrovska"), placa: !x.tvrtka.nedostupni.includes("place"), put: `#/t/${x.tvrtka.id}/osobe` });
const uloge = (r: Upisana) => (r.uloge ?? []).map((u) => tr(ULOGE[u])).join(", ");

export function Osobe({ x }: X) {
  const { smije, kadrovska, placa, put } = prava(x), s = useSlanje(), [trazi, postavi] = usePamti("trazi", ""), [prikaz, prikazi] = usePamti<"sve" | "zaposleni" | "ostali">("prikaz", "sve");
  const p = oba(usePodaci<Upisana[]>(`${x.api}/osobe`), usePodaci<Evidencija[]>(kadrovska ? `${x.api}/kadrovska` : null), kadrovska);
  const poredak = useRedoslijed((r: Upisana) => ({ osoba: `${r.prezime} ${r.ime}`, od: jeRadnik(r) ? r.zaposlenOd : null, odmor: p.podaci?.b?.find((e) => e.id === r.id)?.odmor.ostalo, bruto: r.bruto }));
  return (
    <>
      <div className="bar"><h1>{tr("Osobe")}</h1><div className="act bez-ispisa"><input className="trazi" type="search" placeholder={tr("Traži ime, broj ili OIB")} aria-label={tr("Traži osobu")} value={trazi} onChange={(e) => postavi(e.target.value)} />
        <Ispis x={x} />{smije && <Veza ikona="nova" className="go" naziv={tr("Nova osoba")} href={`${put}/novi`} />}</div></div>
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{({ a: svi, b: evidencije = [] }) => {
        const evidencija = new Map(evidencije.map((e) => [e.id, e])), ceka = svi.filter((r) => !r.potvrden), otisao = (r: Upisana) => !!r.zaposlenDo && r.zaposlenDo < danas();
        const nadjeni = svi.filter((r) => r.potvrden && odgovara(`${r.sifra} ${r.ime} ${r.prezime} ${r.oib} ${r.radnoMjesto ?? ""} ${uloge(r)}`, trazi) && (prikaz === "sve" || jeRadnik(r) === (prikaz === "zaposleni"))), rade = nadjeni.filter((r) => !otisao(r)), bivsi = nadjeni.filter(otisao);
        const sZaposlenima = rade.some(jeRadnik), obaju = svi.some((r) => r.potvrden && jeRadnik(r)) && svi.some((r) => r.potvrden && !jeRadnik(r));
        const uskoro = rade.flatMap((r) => (evidencija.get(r.id)?.rokovi ?? []).map((rok) => ({ r, rok }))).sort((a, b) => a.rok.datum.localeCompare(b.rok.datum));
        return (
          <>
            {ceka.length > 0 && (
              <section className="razmak bez-ispisa"><div className="bar"><h2>{tr("Čeka potvrdu")}</h2>{smije && <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/radnici/potvrdi`, { radnici: ceka.map((r) => r.id) }); p.osvjezi(); })}>{tr("Potvrdi sve")}</button>}</div>
                <ul className="redovi">{ceka.map((r) => <li key={r.id}><span><a href={`${put}/${r.id}`}>{punoIme(r)}</a><span className="mut">{tr`, OIB ${r.oib}, predložio korisnik`} {r.predlozio}</span></span>{r.bruto !== undefined && <span>{ispisi(r.bruto)}</span>}</li>)}</ul>
                {!placa && <p className="mut">{tr("Podaci za plaću ovdje se ne vide. Pregledava ih tko ima modul Plaće i isplate.")}</p>}</section>)}
            {uskoro.length > 0 && <section className="razmak"><h2>{tr("Uskoro istječe")}</h2><ul className="redovi">{uskoro.map(({ r, rok }, i) => (
              <li key={i}><span><a href={`${put}/${r.id}`}>{punoIme(r)}</a><span className="mut">, {tr(rok.naziv)}</span></span><span className={rok.datum < danas() ? "istaknuto" : ""}>{rok.datum < danas() && `${tr("isteklo")} `}{datum(rok.datum)}</span></li>))}</ul></section>}
            {obaju && <div className="seg razmak bez-ispisa">{([["sve", tr("Sve")], ["zaposleni", tr("Zaposleni")], ["ostali", tr("Ostali")]] as const).map(([v, n]) => <button key={v} type="button" aria-pressed={prikaz === v} onClick={() => prikazi(v)}>{n}</button>)}</div>}
            {!rade.length ? <p className="mut">{svi.length ? tr("Nema takve osobe.") : tr("Još nema osoba.")}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="osoba">{tr("Osoba")}</Stupac>{(!kadrovska || !sZaposlenima) && <th>{tr("OIB")}</th>}{sZaposlenima ? <><Stupac r={poredak} po="od">{tr("Zaposlen od")}</Stupac>{kadrovska ? <><th>{tr("Ugovor")}</th><Stupac r={poredak} po="odmor" n>{tr("Godišnji odmor")}</Stupac><th>{tr("Evidencija")}</th></> : <th className="n">{tr("Sati tjedno")}</th>}{placa && <Stupac r={poredak} po="bruto" n>{tr("Bruto")}</Stupac>}</> : <th>{tr("Kontakt")}</th>}</tr></thead>
                <tbody>{poredak.slozi(rade).map((r) => { const e = evidencija.get(r.id); return (
                  <tr key={r.id}><td data-l={tr("Osoba")}><a href={`${put}/${r.id}`}>{punoIme(r)}</a><small>{[r.sifra, r.radnoMjesto, uloge(r)].filter(Boolean).join(", ")}</small>{e?.odsutan && <small className="istaknuto">{tr(ODSUTNOSTI[e.odsutan.vrsta].naziv)} {tr("do")} {datum(e.odsutan.do)}</small>}</td>
                    {(!kadrovska || !sZaposlenima) && <td data-l={tr("OIB")}>{r.oib}</td>}
                    {!sZaposlenima ? <td data-l={tr("Kontakt")}>{r.email}{r.telefon && (r.email ? <small>{r.telefon}</small> : r.telefon)}</td> : <>
                      <td data-l={tr("Od")}>{jeRadnik(r) ? <>{datum(r.zaposlenOd)}{r.zaposlenDo && <small>{tr("do")} {datum(r.zaposlenDo)}</small>}</> : <span className="mut">{tr("nije zaposlen")}</span>}</td>
                      {kadrovska ? <><td data-l={tr("Ugovor")}>{e && tr(VRSTE_UGOVORA[e.ugovor])}</td><td className="n" data-l={tr("Godišnji")}>{e && <Odmor o={e.odmor} />}</td>
                        <td data-l={tr("Evidencija")}>{e && (e.nedostaje.length ? <a href={`${put}/${r.id}`} title={e.nedostaje.map((n) => tr(n)).join(", ")}>{tr("Nepotpuna")}</a> : <span className="mut">{tr("Potpuna")}</span>)}</td></> : <td className="n" data-l={tr("Sati")}>{r.tjedniSati}</td>}
                      {placa && <td className="n" data-l={tr("Bruto")}>{jeRadnik(r) && (imaPlacu(r) ? ispisi(r.bruto!) : <span className="istaknuto">{tr("nije upisano")}</span>)}</td>}</>}</tr>); })}</tbody></table>)}
            {bivsi.length > 0 && <section className="razmak-gore"><h2>{tr("Više ne rade")}</h2><ul className="redovi">{bivsi.map((r) => <li key={r.id}><a href={`${put}/${r.id}`}>{punoIme(r)}</a><span className="mut">{tr("do")} {datum(r.zaposlenDo!)}</span></li>)}</ul></section>}
          </>
        );
      }}</Ucitano>
    </>
  );
}

const Odmor = ({ o }: { o: StanjeOdmora }) => <>{tr`ostalo ${o.ostalo}`}<small>{tr`iskorišteno ${o.iskoristeno} od ${o.pravo + o.preneseno}`}</small>{o.propalo > 0 && <small>{tr`propalo ${o.propalo}`}</small>}</>;

const DIJELOVI = { osoba: tr("Osoba"), ugovor: tr("Ugovor"), odmor: tr("Odmor i rokovi"), placa: tr("Plaća") };
type Dio = keyof typeof DIJELOVI;

export function EkranOsobe({ x, id }: X & { id: string }) {
  const { kadrovska, put } = prava(x), nov = id === "novi", [spremljeno, oznaci] = useState(false), [dio, otvori] = useState<Dio>("osoba");
  const osobe = usePodaci<Upisana[]>(`${x.api}/osobe`), treba = kadrovska && !!osobe.podaci?.find((y) => y.id === id)?.zaposlenOd;
  const p = oba(osobe, usePodaci<Karton>(treba ? `${x.api}/kadrovska/radnici/${id}` : null), treba);
  return (
    <>
      <Ucitano p={p}>{({ a: svi, b: karton }) => {
        const r = svi.find((y) => y.id === id);
        if (!r && !nov) return <p className="mut">{tr("Osoba ne postoji.")}</p>;
        return <>
          <Obrazac key={JSON.stringify([r, karton?.podaci])} x={x} r={r} svi={svi} karton={karton} dio={dio} otvori={otvori} spremljeno={spremljeno} gotovo={() => { if (nov) vratiSeNa(put); else { oznaci(true); p.osvjezi(); } }} />
          {r && karton && <IspisEvidencije x={x} r={r} k={karton.podaci} />}
        </>;
      }}</Ucitano>
    </>
  );
}

export function DopunaOsobe({ x, d, gotovo }: X & { d: Dopuna; gotovo: () => Promise<void> }) {
  const osobe = usePodaci<Upisana[]>(`${x.api}/osobe`);
  return <Ucitano p={osobe}>{(svi) => <Obrazac x={x} r={undefined} pocetno={d.podaci as Partial<Upisana>} zaposlena={d.vrsta === "radnik"} svi={svi} karton={undefined} dio="osoba" otvori={() => {}} spremljeno={false} gotovo={gotovo} />}</Ucitano>;
}

const Kvacica = ({ naziv, ...x }: { naziv: string } & React.ComponentProps<"input">) => <label className="kvacica"><input type="checkbox" {...x} />{naziv}</label>;

interface PO extends X { r: Upisana | undefined; pocetno?: Partial<Upisana>; zaposlena?: boolean; svi: Upisana[]; karton: Karton | undefined; dio: Dio; otvori: (d: Dio) => void; spremljeno: boolean; gotovo: () => void | Promise<void> }
function Obrazac({ x, r: upisana, pocetno, zaposlena, svi, karton, dio: odabran, otvori, spremljeno, gotovo }: PO) {
  const { smije, kadrovska, placa, put } = prava(x), s = useSlanje(), k = karton?.podaci ?? PRAZNI, godina = danas().slice(0, 4);
  const r: Partial<Upisana> | undefined = upisana ?? pocetno;
  const zadnja = svi.findLast(imaPlacu), uzor: Partial<Upisana> | undefined = pocetno ? { opcinaRada: zadnja?.opcinaRada, nizaStopa: zadnja?.nizaStopa, visaStopa: zadnja?.visaStopa, ...pocetno } : upisana && imaPlacu(upisana) ? upisana : zadnja, broj = r?.sifra ?? String(Math.max(0, ...svi.map((y) => Number(/^\d+$/.exec(y.sifra)?.[0] ?? 0))) + 1);
  const [spol, odaberiSpol] = useState(k.spol), [ugovor, odaberiUgovor] = useState(k.ugovor), [uvjerenja, postavi] = useState(k.uvjerenja), [zaposlen, zaposli] = useState(zaposlena ?? (!upisana || jeRadnik(upisana))), [njezine, uUloge] = useState<Uloga[]>(r?.uloge ?? []);
  const [d, promijeni] = useState(uDodatke({ neoporezivo: r?.neoporezivo ?? [], obustave: r?.obustave ?? [] })), [invalidnost, odaberi] = useState<string>(r?.invalidnost ?? "ne");
  const opcine = useSifre(x, placa ? "opcine" : null), [stope, uStope] = useState(() => ({ niza: ispisi(uzor?.nizaStopa ?? 2000, 2, 0), visa: ispisi(uzor?.visaStopa ?? 3000, 2, 0) }));
  const [opcina, uOpcinu] = useState(r?.opcina ?? ""), [preseljena, uPreseljenu] = useState("");
  const odaberiOpcinu = (o: Sifra | undefined, id: string) => { uOpcinu(id); uPreseljenu(""); if (o) uStope({ niza: ispisi(o.nizaStopa!, 2, 0), visa: ispisi(o.visaStopa!, 2, 0) }); };
  const poAdresi = (a: NadjenaAdresa) => { if (!opcina) odaberiOpcinu(opcine?.find((o) => o.id === a.opcina), a.opcina ?? ""); else uPreseljenu(a.opcina !== opcina ? a.nazivOpcine ?? "" : ""); };
  const mijenjaj = (i: number, u: Partial<Uvjerenje> | null) => postavi(u ? uvjerenja.map((y, j) => (j === i ? { ...y, ...u } : y)) : uvjerenja.filter((_, j) => j !== i));
  const dijelovi = (Object.keys(DIJELOVI) as Dio[]).filter((y) => (y !== "ugovor" || zaposlen) && (y !== "odmor" || (kadrovska && zaposlen)) && (y !== "placa" || placa)), dio = dijelovi.includes(odabran) ? odabran : "osoba";
  const nazivDijela = (y: Dio) => (y === "placa" && !zaposlen ? tr("Isplata") : DIJELOVI[y]);
  const okvir = (y: Dio) => ({ className: "stackv", "data-dio": y, hidden: upisana ? dio !== y : y === "odmor" }), naslov = (y: Dio) => !upisana && <h2>{nazivDijela(y)}</h2>;
  const neispravno = (e: FormEvent<HTMLFormElement>) => {
    const prvo = e.currentTarget.querySelector<HTMLInputElement>("input:invalid"), skriven = prvo?.closest<HTMLElement>("[data-dio][hidden]");
    if (!skriven) return;
    e.preventDefault();
    if (e.target === prvo) { otvori(skriven.dataset.dio as Dio); setTimeout(() => prvo!.reportValidity()); }
  };
  const spremi = (e: FormEvent<HTMLFormElement>) => {
    const f = polja(e), ima = (n: string) => f[n] === "on";
    s.salji(async () => {
      await posalji(`${x.api}/radnici`, {
        id: upisana?.id, sifra: f.sifra, ime: f.ime, prezime: f.prezime, oib: f.oib, datumRodenja: ili(f.datumRodenja), adresa: ili(f.adresa), email: ili(f.email), telefon: ili(f.telefon), uloge: njezine,
        ...(zaposlen && { radnoMjesto: ili(f.radnoMjesto), zaposlenOd: f.zaposlenOd, zaposlenDo: ili(f.zaposlenDo), tjedniSati: Number(f.tjedniSati) }),
        isplata: placa && !zaposlen ? { iban: ili(f.iban), opcina: ili(f.opcina) } : undefined,
        placa: placa && zaposlen ? {
          opcina: f.opcina, opcinaRada: f.opcinaRada, iban: ili(f.iban), bruto: iznosPolja(f.bruto, tr("Bruto plaću")), osnovna: iznosPolja(f.osnovna, tr("Osnovnu plaću")) || undefined, nizaStopa: iznosPolja(f.nizaStopa, tr("Stopu poreza")), visaStopa: iznosPolja(f.visaStopa, tr("Stopu poreza")),
          drugiStup: ima("drugiStup"), porezna: ima("porezna"), polaPoreza: ima("polaPoreza"), djece: Number(f.djece), uzdrzavanih: Number(f.uzdrzavanih), invalidnost, bezZdravstvenogDo: ili(f.bezZdravstvenogDo),
          kodDrugih: iznosPolja(f.kodDrugih, tr("Plaću kod drugih")) || undefined, ...izDodataka(d), napomena: ili(f.napomenaPlace),
        } : undefined,
        kadrovski: kadrovska && zaposlen ? {
          spol, drzavljanstvo: ili(f.drzavljanstvo), dozvola: ili(f.dozvola), dozvolaDo: ili(f.dozvolaDo), obrazovanje: ili(f.obrazovanje), mjestoRada: ili(f.mjestoRada), ugovor, datumUgovora: ili(f.datumUgovora), ugovorDo: ili(f.ugovorDo), probniDo: ili(f.probniDo),
          prijavaMirovinsko: ili(f.prijavaMirovinsko), prijavaZdravstveno: ili(f.prijavaZdravstveno), odjava: ili(f.odjava), razlogPrestanka: ili(f.razlogPrestanka), odmorDana: Number(f.odmorDana), prijenos: { ...k.prijenos, [godina]: Number(f.prijenos) },
          uvjerenja: uvjerenja.filter((u) => u.naziv.trim()).map((u) => ({ naziv: u.naziv, datum: ili(u.datum), vrijediDo: ili(u.vrijediDo) })), napomena: ili(f.napomena),
        } : undefined,
      });
      await gotovo();
    });
  };
  return (
    <>
      {!pocetno && <div className="bar"><h1>{upisana ? `${upisana.ime} ${upisana.prezime}` : tr("Nova osoba")}</h1><div className="act bez-ispisa">{upisana && !upisana.potvrden && <span className="mut">{tr("Čeka potvrdu")}</span>}{karton && <Ispis x={x} />}
        {upisana && smije && <Radnja ikona="prekini" naziv={tr("Obriši osobu")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/radnici/${upisana.id}/obrisi`); vratiSeNa(put); })} />}</div></div>}
      {karton && karton.nedostaje.length > 0 && <p className="pitanje razmak bez-ispisa">{tr`U evidenciji nedostaje: ${karton.nedostaje.map((n) => tr(n)).join(", ")}.`}</p>}
      {upisana && placa && jeRadnik(upisana) && !imaPlacu(upisana) && <p className="pitanje razmak bez-ispisa">{tr("Još nema podataka za plaću, pa ne može u obračun.")}</p>}
      {upisana && <div className="seg razmak bez-ispisa">{dijelovi.map((y) => <button key={y} type="button" aria-pressed={dio === y} onClick={() => otvori(y)}>{nazivDijela(y)}</button>)}</div>}
      <form className="obrazac bez-ispisa" onInvalid={neispravno} onSubmit={spremi}><fieldset disabled={!smije} className="stackv">
        <div {...okvir("osoba")}>{naslov("osoba")}
          <div className="two"><Polje naziv={tr("Ime")} name="ime" defaultValue={r?.ime} maxLength={100} autoFocus={!r} required /><Polje naziv={tr("Prezime")} name="prezime" defaultValue={r?.prezime} maxLength={100} required /></div>
          <div className="two"><Polje naziv={tr("OIB")} name="oib" inputMode="numeric" defaultValue={r?.oib} maxLength={11} required /><Polje naziv={tr("Datum rođenja")} name="datumRodenja" type="date" defaultValue={r?.datumRodenja} /></div>
          <UlicaPolje x={x} naziv={tr("Adresa")} oblik="cijela" name="adresa" defaultValue={r?.adresa} maxLength={300} odabrano={poAdresi} />
          {placa && preseljena && <p className="mut">{tr`Adresa je u drugoj općini: ${preseljena}. Ako se promijenilo i prebivalište, promijenite općinu u dijelu ${nazivDijela("placa")}.`}</p>}
          <div className="two"><Polje naziv={tr("E-adresa")} name="email" type="email" defaultValue={r?.email} maxLength={200} /><Polje naziv={tr("Telefon")} name="telefon" type="tel" defaultValue={r?.telefon} maxLength={50} /></div>
          <div><span className="naslov">{tr("Veza s tvrtkom")}</span><div className="seg vise"><button type="button" aria-pressed={zaposlen} onClick={() => zaposli(!zaposlen)}>{tr("Zaposlena osoba")}</button>
            {(Object.keys(ULOGE) as Uloga[]).map((u) => <button key={u} type="button" aria-pressed={njezine.includes(u)} onClick={() => uUloge(njezine.includes(u) ? njezine.filter((y) => y !== u) : [...njezine, u])}>{tr(ULOGE[u])}</button>)}</div></div>
          <div className="cetiri"><Polje naziv={tr("Evidencijski broj")} name="sifra" defaultValue={broj} maxLength={20} required /></div>
          {kadrovska && zaposlen && <>
            <div className="cetiri"><div><span className="naslov">{tr("Spol")}</span><div className="seg">{(["Ž", "M"] as const).map((v) => <button key={v} type="button" aria-pressed={spol === v} onClick={() => odaberiSpol(v)}>{v === "M" ? tr("Muški") : tr("Ženski")}</button>)}</div></div>
              <Upis naziv={tr("Državljanstvo")} izvor={`${x.api}/prijedlozi/drzavljanstvo`} name="drzavljanstvo" defaultValue={k.drzavljanstvo} maxLength={100} /></div>
            <Upis naziv={tr("Obrazovanje i stručno osposobljavanje")} izvor={`${x.api}/prijedlozi/obrazovanje`} name="obrazovanje" defaultValue={k.obrazovanje} maxLength={300} />
            <details open={!!(k.dozvola || k.dozvolaDo)}><summary>{tr("Dozvola za boravak i rad")}</summary><div className="two razmak-gore"><Polje naziv={tr("Broj i vrsta dozvole")} name="dozvola" defaultValue={k.dozvola} maxLength={200} /><Polje naziv={tr("Vrijedi do")} name="dozvolaDo" type="date" defaultValue={k.dozvolaDo} /></div></details></>}
        </div>
        {zaposlen && <div {...okvir("ugovor")}>{naslov("ugovor")}
          <div className="cetiri"><Upis naziv={tr("Radno mjesto")} izvor={`${x.api}/prijedlozi/radno-mjesto`} name="radnoMjesto" defaultValue={r?.radnoMjesto} maxLength={200} /><Polje naziv={tr("Sati tjedno")} name="tjedniSati" type="number" min={1} max={40} defaultValue={r?.tjedniSati ?? 40} required /></div>
          <div className="cetiri"><Polje naziv={tr("Zaposlen od")} name="zaposlenOd" type="date" defaultValue={r?.zaposlenOd ?? (pocetno ? "" : danas())} required /><Polje naziv={tr("Zaposlen do")} name="zaposlenDo" type="date" defaultValue={r?.zaposlenDo} />
            {kadrovska && <Upis naziv={tr("Mjesto rada")} izvor={`${x.api}/prijedlozi/mjesto-rada`} name="mjestoRada" defaultValue={k.mjestoRada} maxLength={200} />}</div>
          {kadrovska && <>
            <div className="seg">{Object.entries(VRSTE_UGOVORA).map(([v, n]) => <button key={v} type="button" aria-pressed={ugovor === v} onClick={() => odaberiUgovor(v as VrstaUgovora)}>{tr(n)}</button>)}</div>
            <div className="cetiri"><Polje naziv={tr("Datum ugovora")} name="datumUgovora" type="date" defaultValue={k.datumUgovora} />{ugovor !== "neodredeno" && <Polje naziv={tr("Ugovor vrijedi do")} name="ugovorDo" type="date" defaultValue={k.ugovorDo} required={ugovor === "odredeno"} />}
              <Polje naziv={tr("Probni rad do")} name="probniDo" type="date" defaultValue={k.probniDo} /></div>
            <h2>{tr("Prijave na osiguranje")}</h2>
            <div className="cetiri"><Polje naziv={tr("Mirovinsko")} name="prijavaMirovinsko" type="date" defaultValue={k.prijavaMirovinsko} /><Polje naziv={tr("Zdravstveno")} name="prijavaZdravstveno" type="date" defaultValue={k.prijavaZdravstveno} />
              {(r?.zaposlenDo || k.odjava) && <Polje naziv={tr("Odjava")} name="odjava" type="date" defaultValue={k.odjava} />}</div>
            {(r?.zaposlenDo || k.razlogPrestanka) && <Polje naziv={tr("Razlog prestanka ugovora")} name="razlogPrestanka" defaultValue={k.razlogPrestanka} maxLength={300} />}</>}
        </div>}
        {kadrovska && zaposlen && <div {...okvir("odmor")}>{naslov("odmor")}
          <div className="cetiri"><Polje naziv={tr("Godišnji odmor, radnih dana")} name="odmorDana" type="number" min={20} max={60} defaultValue={k.odmorDana} required /><Polje naziv={tr`Preneseno u ${godina}.`} name="prijenos" type="number" min={0} max={60} defaultValue={k.prijenos[godina] ?? 0} required /></div>
          <div className="uredu"><h2>{tr("Uvjerenja i liječnički pregledi")}</h2>{smije && <Radnja ikona="nova" naziv={tr("Dodaj uvjerenje")} onClick={() => postavi([...uvjerenja, { naziv: "" }])} />}</div>
          {uvjerenja.map((u, i) => <div className="dio" key={i}><Upis rastegni naziv={tr("Naziv")} izvor={`${x.api}/prijedlozi/uvjerenje`} value={u.naziv} maxLength={200} onChange={(e) => mijenjaj(i, { naziv: e.target.value })} />
            <Polje naziv={tr("Datum")} type="date" value={u.datum ?? ""} onChange={(e) => mijenjaj(i, { datum: e.target.value })} /><Polje naziv={tr("Vrijedi do")} type="date" value={u.vrijediDo ?? ""} onChange={(e) => mijenjaj(i, { vrijediDo: e.target.value })} />
            <Radnja ikona="prekini" naziv={tr("Ukloni uvjerenje")} className="krajnji" onClick={() => mijenjaj(i, null)} /></div>)}
          <Polje naziv={tr("Napomena")} name="napomena" defaultValue={k.napomena} maxLength={2000} />
        </div>}
        {placa && !zaposlen && <div {...okvir("placa")}>{naslov("placa")}
          <div className="two"><Polje naziv={tr("IBAN")} name="iban" defaultValue={r?.iban} maxLength={40} /><Opcina naziv={tr("Općina ili grad prebivališta")} name="opcina" opcine={opcine} pocetna={opcina} prebivaliste promijeni={odaberiOpcinu} /></div>
          <p className="mut">{tr("Osoba koja nije zaposlena ne ulazi u obračun plaće, radno vrijeme ni putne naloge.")}</p>
        </div>}
        {placa && zaposlen && <div {...okvir("placa")}>{naslov("placa")}
          <div className="two"><Polje naziv={tr("Bruto plaća")} name="bruto" className="desno" inputMode="decimal" defaultValue={r?.bruto ? ispisi(r.bruto) : ""} required /><Polje naziv={tr("IBAN")} name="iban" defaultValue={r?.iban} maxLength={40} /></div>
          <div className="two"><Polje naziv={tr("Osnovna plaća bez dodataka")} name="osnovna" className="desno" inputMode="decimal" placeholder={tr("Ista kao bruto")} defaultValue={r?.osnovna ? ispisi(r.osnovna) : ""} /></div>
          <p className="mut">{tr("Osnovna ili ugovorena plaća za cijeli mjesec, na primjer bez dodatka za minuli rad. Od 1. veljače 2027. ide na JOPPD.")}</p>
          <div className="two"><Opcina naziv={tr("Općina ili grad prebivališta")} name="opcina" opcine={opcine} pocetna={opcina} prebivaliste obavezno promijeni={odaberiOpcinu} /><Opcina naziv={tr("Općina ili grad rada")} name="opcinaRada" opcine={opcine} pocetna={uzor?.opcinaRada} obavezno /></div>
          <div className="two"><Polje naziv={tr("Niža stopa poreza, %")} name="nizaStopa" className="desno" inputMode="decimal" value={stope.niza} onChange={(e) => uStope({ ...stope, niza: e.target.value })} required /><Polje naziv={tr("Viša stopa poreza, %")} name="visaStopa" className="desno" inputMode="decimal" value={stope.visa} onChange={(e) => uStope({ ...stope, visa: e.target.value })} required /></div>
          <div className="two"><Polje naziv={tr("Uzdržavane djece")} name="djece" type="number" min={0} max={NAJVISE_DJECE} defaultValue={r?.djece ?? 0} required /><Polje naziv={tr("Drugih uzdržavanih")} name="uzdrzavanih" type="number" min={0} max={10} defaultValue={r?.uzdrzavanih ?? 0} required /></div>
          <p className="mut">{tr("Stope se upišu same kad odaberete općinu ili grad prebivališta. Djeca i drugi uzdržavani upisuju se prema poreznoj kartici.")}</p>
          <div><Kvacica naziv={tr("Porezna kartica je kod nas")} name="porezna" defaultChecked={r?.porezna ?? true} /><Kvacica naziv={tr("Osiguran i u drugom mirovinskom stupu")} name="drugiStup" defaultChecked={r?.drugiStup ?? true} /><Kvacica naziv={tr("Živi na potpomognutom području I. skupine ili u Vukovaru")} name="polaPoreza" defaultChecked={r?.polaPoreza} /></div>
          <details open={!!(r?.kodDrugih || r?.bezZdravstvenogDo || (r?.invalidnost ?? "ne") !== "ne")}><summary>{tr("Posebni slučajevi")}</summary><div className="stackv razmak-gore">
            <div><span className="naslov">{tr("Invalidnost")}</span><div className="seg">{Object.entries(INVALIDNOST).map(([i, y]) => <button key={i} type="button" aria-pressed={invalidnost === i} onClick={() => odaberi(i as Invalidnost)}>{tr(y.naziv)}</button>)}</div></div>
            <div className="two"><Polje naziv={tr("Mlada osoba, bez zdravstvenog do")} name="bezZdravstvenogDo" type="date" defaultValue={r?.bezZdravstvenogDo} /><Polje naziv={tr("Bruto kod drugih poslodavaca")} name="kodDrugih" className="desno" inputMode="decimal" defaultValue={r?.kodDrugih ? ispisi(r.kodDrugih) : ""} /></div></div></details>
          <h2>{tr("Svaki mjesec")}</h2>
          <UnosDodataka x={x} d={d} promijeni={promijeni} />
          <Polje naziv={tr("Napomena uz plaću")} name="napomenaPlace" defaultValue={r?.napomena} maxLength={1000} />
        </div>}
        <Greska>{s.greska}</Greska>
        {smije && <div className="act"><button className="go" disabled={s.zauzet}>{!upisana ? tr("Dodaj osobu") : upisana.potvrden ? tr("Spremi") : tr("Spremi i potvrdi")}</button>{!upisana && !pocetno && <Veza ikona="prekini" naziv={tr("Odustani")} href={put} />}{spremljeno && !s.greska && <span className="mut" role="status">{tr("Spremljeno")}</span>}</div>}
      </fieldset></form>
    </>
  );
}

function IspisEvidencije({ x, r, k }: X & { r: Upisana; k: KadrovskiPodaci }) {
  const d = (t?: string) => t && datum(t), redci: [string, ReactNode][] = [
    ["OIB", r.oib], ["Spol", k.spol], ["Datum rođenja", d(r.datumRodenja)], ["Državljanstvo", k.drzavljanstvo], ["Prebivalište", r.adresa], ["Dozvola za boravak i rad", k.dozvola && `${k.dozvola}${k.dozvolaDo ? `, do ${datum(k.dozvolaDo)}` : ""}`],
    ["Obrazovanje i osposobljavanje", k.obrazovanje], ["Radno mjesto", r.radnoMjesto], ["Mjesto rada", k.mjestoRada], ["Početak rada", d(r.zaposlenOd)], ["Ugovor o radu", `${VRSTE_UGOVORA[k.ugovor]}${k.datumUgovora ? `, od ${datum(k.datumUgovora)}` : ""}${k.ugovorDo ? `, do ${datum(k.ugovorDo)}` : ""}`],
    ["Probni rad do", d(k.probniDo)], ["Radno vrijeme", `${r.tjedniSati} sati tjedno`], ["Prijava na mirovinsko osiguranje", d(k.prijavaMirovinsko)], ["Prijava na zdravstveno osiguranje", d(k.prijavaZdravstveno)],
    ["Prestanak rada", d(r.zaposlenDo)], ["Razlog prestanka", k.razlogPrestanka], ["Odjava s osiguranja", d(k.odjava)], ...k.uvjerenja.map((u): [string, ReactNode] => [u.naziv, [d(u.datum), u.vrijediDo && `vrijedi do ${datum(u.vrijediDo)}`].filter(Boolean).join(", ")]),
  ];
  return <div className="samo-ispis"><p className="razmak">Evidencija o radniku, {x.tvrtka.naziv}, stanje na dan {datum(danas())}</p><table><tbody>{redci.filter(([, v]) => v).map(([n, v], i) => <tr key={i}><td>{n}</td><td>{v}</td></tr>)}</tbody></table></div>;
}
