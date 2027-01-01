import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { kljucIsteka } from "../../src/arhiv.ts";
import { ispisi as iznos } from "../../src/iznos.ts";
import { blagdani } from "../../src/place.ts";
import { DODATNE, type Dodatna, type Kalendar as Podaci, moguceDodatne, OBLICI, type Oblik, OPISI, plusDana, PROVJERENO_DO, type Rok } from "../../src/rokovi.ts";
import type { Tvrtka } from "../../src/ured.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Ikona, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { kalendar, tr } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";

const UNATRAG = 7;

interface Stavka { kljuc: string; datum: string; naziv: string; put?: string; rok?: Rok; istek?: boolean; podsjetnik?: string; upisao?: string; gotovo?: string }

const uTjednu = (dan: string) => (new Date(dan).getUTCDay() + 6) % 7;
const pomakni = (mjesec: string, n: number) => new Date(Date.UTC(Number(mjesec.slice(0, 4)), Number(mjesec.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
const ispisi = (dan: string, o: Intl.DateTimeFormatOptions) => new Date(`${dan}T12:00`).toLocaleDateString(kalendar, o);
const razdoblje = (za: string) => za.length === 10 ? tr`isplata ${datum(za)}` : za.includes("T") ? tr`za ${za.slice(6)}. tromjesečje ${za.slice(0, 4)}.` : za.length === 7 ? tr`za ${Number(za.slice(5))}/${za.slice(0, 4)}` : tr`za ${za}. godinu`;

function uStavke(p: Podaci): Stavka[] {
  const obavljeno = new Map(p.obavljeno.map((o) => [o.kljuc, o.ime]));
  return [
    ...p.rokovi.map((r): Stavka => ({ kljuc: r.kljuc, datum: r.datum, naziv: tr(OPISI[r.vrsta].naziv), put: r.put, rok: r, gotovo: r.zakljucen ? tr("Zaključeno u Aldu") : obavljeno.get(r.kljuc) })),
    ...p.isteci.map((i): Stavka => ({ kljuc: kljucIsteka(i), datum: i.datum, naziv: i.naziv, put: `arhiv/${i.id}`, istek: true, gotovo: obavljeno.get(kljucIsteka(i)) })),
    ...p.podsjetnici.map((x): Stavka => ({ kljuc: `podsjetnik:${x.id}`, datum: x.datum, naziv: x.tekst, podsjetnik: x.id, upisao: x.upisao, gotovo: obavljeno.get(`podsjetnik:${x.id}`) })),
  ].sort((a, b) => a.datum.localeCompare(b.datum));
}

export function Kalendar({ tvrtka, promjena, zatvori }: { tvrtka: Tvrtka; promjena: () => void; zatvori: () => void }) {
  const unaprijed = tvrtka.vrsta === "pojedinac" ? 120 : 45;
  const sada = danas(), api = `/tvrtke/${tvrtka.id}/kalendar`, smije = tvrtka.razina === "knjizi", mreza = useRef<HTMLDivElement>(null), fokusiraj = useRef(false);
  const [mjesec, prijedi] = useState(sada.slice(0, 7)), [dan, odaberi] = useState<string | null>(null), [postavlja, otvoriPostavke] = useState(false), s = useSlanje();
  const prvi = plusDana(`${mjesec}-01`, -uTjednu(`${mjesec}-01`)), zadnjiUMjesecu = plusDana(`${pomakni(mjesec, 1)}-01`, -1), zadnji = plusDana(zadnjiUMjesecu, 6 - uTjednu(zadnjiUMjesecu));
  const m = usePodaci<Podaci>(`${api}${upit({ od: prvi, do: zadnji })}`), slijedi = usePodaci<Podaci>(`${api}${upit({ od: plusDana(sada, -UNATRAG), do: plusDana(sada, unaprijed) })}`);
  const osvjezi = () => { m.osvjezi(); slijedi.osvjezi(); promjena(); }, uMjesec = (n: number) => { prijedi(pomakni(mjesec, n)); odaberi(null); };
  useEffect(() => { if (fokusiraj.current) { fokusiraj.current = false; mreza.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus(); } }, [dan]);

  const stavke = m.podaci ? uStavke(m.podaci) : [], praznici = new Set([Number(prvi.slice(0, 4)), Number(zadnji.slice(0, 4))].flatMap((g) => [...blagdani(g)]));
  const dani = Array.from({ length: Math.round((Date.parse(zadnji) - Date.parse(prvi)) / 86_400_000) + 1 }, (_, i) => plusDana(prvi, i));
  const uFokusu = dan ?? (sada.startsWith(mjesec) ? sada : `${mjesec}-01`);
  const naDan = (d: string) => { if (d.slice(0, 7) !== mjesec) prijedi(d.slice(0, 7)); odaberi(d); };
  const tipka = (e: KeyboardEvent) => {
    const pomak = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!pomak || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    fokusiraj.current = true;
    naDan(plusDana(uFokusu, pomak));
  };
  const oznaci = (x: Stavka, obavljen: boolean) => void s.salji(async () => { await posalji(`${api}/obavljeno`, { kljuc: x.kljuc, obavljen }); osvjezi(); });
  const obrisi = (x: Stavka) => void s.salji(async () => { await posalji(`${api}/podsjetnici/${x.podsjetnik}/obrisi`); osvjezi(); });
  const redak = (x: Stavka, detaljno: boolean) => {
    const izvor = x.rok && OPISI[x.rok.vrsta];
    return (
      <li key={x.kljuc} className={`rok${x.gotovo ? " gotov" : x.datum < sada ? " prosao" : ""}`}>
        <input type="checkbox" aria-label={tr`Obavljeno: ${x.naziv}`} checked={!!x.gotovo} disabled={!smije || s.zauzet || !!x.rok?.zakljucen} onChange={(e) => oznaci(x, e.target.checked)} />
        <div>
          {x.put ? <a href={`#/t/${tvrtka.id}/${x.put}`} onClick={() => { if (matchMedia("(max-width: 900px)").matches) zatvori(); }}>{x.naziv}</a> : <span>{x.naziv}</span>}
          <small>{[...(detaljno ? [] : [`${ispisi(x.datum, { weekday: "short" })} ${datum(x.datum)}`]), x.rok ? x.rok.opis ?? razdoblje(x.rok.za) : x.istek ? tr("istječe, iz osobnog arhiva") : tr("podsjetnik"), ...(x.rok?.iznos ? [`${iznos(x.rok.iznos)} EUR`] : []), ...(x.gotovo ? [x.rok?.zakljucen ? x.gotovo : tr`obavljeno, ${x.gotovo}`] : x.datum < sada ? [tr("rok je prošao")] : [])].join(" · ")}</small>
          {detaljno && x.rok?.propisan && <small>{tr`Rok ${datum(x.rok.propisan)} pada na neradni dan, pa prelazi na prvi radni.`}</small>}
          {detaljno && izvor && <small>{tr("Izvor")}: <a href={izvor.adresa} target="_blank" rel="noreferrer">{izvor.izvor}</a></small>}
        </div>
        {x.podsjetnik && smije && <Radnja ikona="prekini" naziv={tr("Obriši podsjetnik")} disabled={s.zauzet} onClick={() => obrisi(x)} />}
      </li>);
  };

  const naTajDan = stavke.filter((x) => x.datum === dan), kasnije = Number(mjesec.slice(0, 4)) > PROVJERENO_DO;
  return <>
    <div className="uredu kal-zaglavlje">
      <h3 aria-live="polite">{ispisi(`${mjesec}-15`, { month: "long", year: "numeric" })}</h3>
      {(dan || !sada.startsWith(mjesec)) && <button type="button" className="lnk" onClick={() => { prijedi(sada.slice(0, 7)); odaberi(null); }}>{tr("Danas")}</button>}
      <Radnja ikona="prije" naziv={tr("Prethodni mjesec")} onClick={() => uMjesec(-1)} /><Radnja ikona="poslije" naziv={tr("Sljedeći mjesec")} onClick={() => uMjesec(1)} />
      {smije && <Radnja ikona="postavke" naziv={tr("Obveze klijenta")} aria-expanded={postavlja} onClick={() => otvoriPostavke(!postavlja)} />}
    </div>
    {postavlja && m.podaci && <Postavke key={JSON.stringify(m.podaci.postavke)} tvrtka={tvrtka} p={m.podaci} api={api} gotovo={() => { otvoriPostavke(false); osvjezi(); }} />}
    <div ref={mreza} className="kal-mreza" onKeyDown={tipka}>
      {dani.slice(0, 7).map((d) => <span key={d} aria-hidden="true">{ispisi(d, { weekday: "short" }).replace(".", "")}</span>)}
      {dani.map((d) => {
        const x = stavke.filter((y) => y.datum === d), ceka = x.filter((y) => !y.gotovo);
        return (
          <button key={d} type="button" tabIndex={d === uFokusu ? 0 : -1} aria-pressed={d === dan} aria-current={d === sada ? "date" : undefined} title={x.map((y) => y.naziv).join("\n") || undefined}
            aria-label={`${ispisi(d, { weekday: "long", day: "numeric", month: "long" })}${x.length ? `, ${tr`obveza: ${x.length}`}` : ""}`}
            className={`${d.startsWith(mjesec) ? "" : "drugi "}${uTjednu(d) > 4 || praznici.has(d) ? "neradni" : ""}`} onClick={() => (d === dan ? odaberi(null) : naDan(d))}>
            {Number(d.slice(8))}{x.length > 0 && <i className={ceka.length ? (ceka.some((y) => y.rok) ? "" : "svoj") : "gotov"}>{x.length > 1 && x.length}</i>}
          </button>);
      })}
    </div>
    {m.podaci?.zadane && !postavlja && tvrtka.vrsta === "tvrtka" && <p className="mut sitno-slovo">{tr("Računa se kao za obveznika poreza na dobit. Druge obveze uključuju se zupčanikom.")}</p>}
    {kasnije && <p className="mut sitno-slovo">{tr`Rokovi su provjereni do kraja ${PROVJERENO_DO}. godine. Za kasnije provjerite propise.`}</p>}
    <Greska>{s.greska}</Greska>
    {dan ? <>
      <h3>{ispisi(dan, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h3>
      <Ucitano p={m}>{() => naTajDan.length ? <ul>{naTajDan.map((x) => redak(x, true))}</ul> : <p className="mut">{tr("Nema obveza na taj dan.")}</p>}</Ucitano>
      {smije && <NoviPodsjetnik key={dan} dan={dan} api={api} gotovo={osvjezi} />}
    </> : <>
      <h3>{tr("Slijedi")}</h3>
      <Ucitano p={slijedi}>{(p) => {
        const r = uStavke(p).filter((x) => !x.gotovo);
        return r.length ? <ul>{r.map((x) => redak(x, false))}</ul> : <p className="mut">{tr`U idućih ${unaprijed} dana nema neobavljenih obveza.`}</p>;
      }}</Ucitano>
    </>}
  </>;
}

function NoviPodsjetnik({ dan, api, gotovo }: { dan: string; api: string; gotovo: () => void }) {
  const [tekst, upisi] = useState(""), s = useSlanje();
  const spremi = (e: FormEvent) => { e.preventDefault(); void s.salji(async () => { await posalji(`${api}/podsjetnici`, { datum: dan, tekst }); upisi(""); gotovo(); }); };
  return <form className="kal-novi" onSubmit={spremi}><Polje naziv={tr("Novi podsjetnik")} value={tekst} maxLength={200} onChange={(e) => upisi(e.target.value)} />
    <button type="submit" className="iko" aria-label={tr("Dodaj podsjetnik")} disabled={!tekst.trim() || s.zauzet}><Ikona ime="potvrdi" /><span className="tip" aria-hidden="true">{tr("Dodaj podsjetnik")}</span></button><Greska>{s.greska}</Greska></form>;
}

function Postavke({ tvrtka, p, api, gotovo }: { tvrtka: Tvrtka; p: Podaci; api: string; gotovo: () => void }) {
  const [oblik, promijeni] = useState<Oblik>(p.postavke.oblik), [dodatne, ukljuci] = useState<Dodatna[]>(p.postavke.dodatne), s = useSlanje(), moguce = moguceDodatne(tvrtka.vrsta, oblik);
  return (
    <form className="kal-postavke" onSubmit={(e) => { e.preventDefault(); void s.salji(async () => { await posalji(`${api}/postavke`, { oblik, dodatne }); gotovo(); }); }}>
      {tvrtka.vrsta === "tvrtka" && <div className="seg" role="group" aria-label={tr("Način oporezivanja")}>{(Object.keys(OBLICI) as Oblik[]).map((o) => <button key={o} type="button" aria-pressed={oblik === o} onClick={() => promijeni(o)}>{tr(OBLICI[o])}</button>)}</div>}
      {moguce.map((d) => <label key={d} className="kvacica"><input type="checkbox" checked={dodatne.includes(d)} onChange={(e) => ukljuci(e.target.checked ? [...dodatne, d] : dodatne.filter((x) => x !== d))} /> {tr(DODATNE[d])}</label>)}
      <p className="mut sitno-slovo">{tr("PDV, plaće i ostalo Aldo zna iz podataka klijenta i uključenih modula.")}</p>
      <Greska>{s.greska}</Greska>
      <button type="submit" className="go" disabled={s.zauzet}>{tr("Spremi")}</button>
    </form>);
}
