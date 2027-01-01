import { useState } from "react";
import { ispisi, omjer, procitaj } from "../../src/iznos.ts";
import type { Artikl } from "../../src/knjige.ts";
import { komada, type NoviRobni, type NovoSkladiste, type RacunZaRobu, type RedKarticeRobe, type RedRobnog, type RedZalihe, type Robni, type Skladiste, type SpremljeniNacrt, VRSTE_ROBNIH, type VrstaRobnog } from "../../src/roba.ts";
import { ZADANA_ROBE } from "../../src/zadanaKonta.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Ikona, Iznos, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { type Kontekst, Razdoblja, sutra, uIzbor, OUobicajenima, uobicajena } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, kada, odgovara } from "./oblik.ts";
import { ArtiklObrazac } from "./Partneri.tsx";
import { polja } from "./Prijava.tsx";
import { tr } from "./jezik.ts";
import { usePamti, zamijeni } from "./povratak.ts";
import { poDatumu, Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
type Zalihe = { redovi: RedZalihe[]; upozorenja: string[] };
const KRAJ = "9999-12-31";
const vrste = Object.keys(VRSTE_ROBNIH) as VrstaRobnog[];
const put = (x: Kontekst, dio = "") => `#/t/${x.tvrtka.id}/${dio}`;
const poNazivu = (s: Skladiste[]) => new Map(s.map((y) => [y.id, y.naziv]));

export function StanjeZaliha({ x }: X) {
  const [dan, postaviDan] = usePamti("dan", danas()), [trazi, postavi] = usePamti("trazi", ""), [skladiste, odaberi] = usePamti("skladiste", "");
  const p = usePodaci<Zalihe>(`${x.api}/roba${upit({ naDan: dan })}`), sk = usePodaci<Skladiste[]>(`${x.api}/roba/skladista`);
  const poredak = useRedoslijed((y: RedZalihe) => ({ artikl: y.naziv, skladiste: y.skladiste, kolicina: y.kolicina, cijena: y.prosjecna, vrijednost: y.vrijednost }), "artikl");
  return (
    <>
      <div className="bar"><h1>{tr("Zalihe")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži artikl")} aria-label={tr("Traži artikl")} value={trazi} onChange={(e) => postavi(e.target.value)} /><Ispis x={x} />
        {x.tvrtka.razina === "knjizi" && !!sk.podaci?.length && <a className="gumb" href={put(x, "skladiste/novi:inventura")}>{tr("Inventura")}</a>}</div></div>
      <Ucitano p={sk}>{(skladista) => !skladista.length ? <PrvoSkladiste x={x} /> : <Ucitano p={p}>{({ redovi, upozorenja }) => {
        const r = redovi.filter((y) => (!skladiste || y.skladisteId === skladiste) && odgovara(y.naziv, trazi));
        return (
          <>
            <div className="raz">{skladista.length > 1 && <div className="seg">{[{ id: "", naziv: tr("Sva skladišta") }, ...skladista].map((s) => <button key={s.id} type="button" aria-pressed={skladiste === s.id} onClick={() => odaberi(s.id)}>{s.naziv}</button>)}</div>}
              <Polje naziv={tr("Na dan")} type="date" value={dan} onChange={(e) => e.target.value && postaviDan(e.target.value)} /></div>
            <p className="samo-ispis">{tr("Na dan")} {datum(dan)}</p>
            {upozorenja.length > 0 && <ul className="pitanje upozorenja">{upozorenja.map((y) => <li key={y}>{tr(y)}</li>)}</ul>}
            {!r.length ? <p className="mut">{redovi.length ? tr("Nema takvog artikla.") : tr("Na skladištu nema robe.")}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="artikl">{tr("Artikl")}</Stupac>{skladista.length > 1 && <Stupac r={poredak} po="skladiste">{tr("Skladište")}</Stupac>}<Stupac r={poredak} po="kolicina" n>{tr("Količina")}</Stupac><Stupac r={poredak} po="cijena" n>{tr("Prosječna cijena")}</Stupac><Stupac r={poredak} po="vrijednost" n>{tr("Vrijednost")}</Stupac></tr></thead>
                <tbody>{poredak.slozi(r).map((y) => <tr key={y.skladisteId + y.artiklId}><td data-l={tr("Artikl")}><a href={put(x, `zalihe/${y.artiklId}`)}>{y.naziv}</a></td>{skladista.length > 1 && <td data-l={tr("Skladište")}>{y.skladiste}</td>}
                  <td className="n" data-l={tr("Količina")}>{komada(y.kolicina)} {y.jm}</td><td className="n" data-l={tr("Cijena")}>{ispisi(y.prosjecna, 4)}</td><Iznos oznaka={tr("Vrijednost")} c={y.vrijednost} nula /></tr>)}</tbody>
                <tfoot><tr><td data-l="" colSpan={skladista.length > 1 ? 4 : 3}>{tr("Ukupno")}</td><Iznos oznaka={tr("Vrijednost")} c={r.reduce((a, y) => a + y.vrijednost, 0)} nula /></tr></tfoot></table>)}
          </>);
      }}</Ucitano>}</Ucitano>
    </>
  );
}

const PrvoSkladiste = ({ x }: X) => <p className="mut">{tr("Još nema skladišta.")}{x.tvrtka.razina === "knjizi" && <> {tr("Prvo")} <a href={put(x, "skladiste/postavke")}>{tr("dodajte skladište")}</a>{tr(", a zatim u")} <a href={put(x, "cjenik")}>{tr("cjeniku")}</a> {tr("označite artikle koji se vode na zalihi.")}</>}</p>;

export function KarticaRobe({ x, id }: X & { id: string }) {
  const [skladiste, odaberi] = useState(""), p = usePodaci<RedKarticeRobe[]>(`${x.api}/roba/kartica${upit({ artiklId: id, ...(skladiste ? { skladisteId: skladiste } : {}) })}`);
  const a = usePodaci<Artikl[]>(`${x.api}/artikli`), sk = usePodaci<Skladiste[]>(`${x.api}/roba/skladista`), artikl = a.podaci?.find((y) => y.id === id), naziv = poNazivu(sk.podaci ?? []), poredak = useRedoslijed(poDatumu, "datum");
  return (
    <>
      <div className="bar"><h1>{artikl?.naziv ?? tr("Kartica artikla")}</h1><Ispis x={x} /></div>
      {naziv.size > 1 && <div className="raz"><div className="seg">{[["", tr("Sva skladišta")], ...naziv].map(([s, n]) => <button key={s} type="button" aria-pressed={skladiste === s} onClick={() => odaberi(s!)}>{n}</button>)}</div></div>}
      <Ucitano p={p}>{(r) => !r.length ? <p className="mut">{tr("Nema ulaza ni izlaza.")}</p> : (
        <table className="stack"><thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><th>{tr("Dokument")}</th><th className="n">{tr("Količina")}</th><th className="n">{tr("Vrijednost")}</th><th className="n">{tr("Stanje,")} {artikl?.jm}</th><th className="n">{tr("Vrijednost stanja")}</th></tr></thead>
          <tbody>{poredak.slozi(r).map((y, i) => <tr key={i}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Dokument")}><a href={put(x, `skladiste/${y.dokumentId}`)}>{tr(VRSTE_ROBNIH[y.vrsta])} {y.oznaka}</a>{naziv.size > 1 && <small>{naziv.get(y.skladisteId)}</small>}</td>
            <td className="n" data-l={tr("Količina")}>{komada(y.kolicina)}</td><Iznos oznaka={tr("Vrijednost")} c={y.vrijednost} nula /><td className="n" data-l={tr("Stanje")}>{komada(y.stanjeKolicine)}</td><Iznos oznaka={tr("Vrijednost stanja")} c={y.vrijednostStanja} nula /></tr>)}</tbody></table>)}</Ucitano>
    </>
  );
}

export function RobniDokumenti({ x }: X) {
  const p = usePodaci<RedRobnog[]>(`${x.api}/roba/dokumenti${upit({ ...x.razdoblje })}`), sk = usePodaci<Skladiste[]>(`${x.api}/roba/skladista`), cekaju = usePodaci<SpremljeniNacrt[]>(`${x.api}/roba/prijedlozi`), racuni = usePodaci<RacunZaRobu[]>(`${x.api}/roba/racuni`), a = usePodaci<Artikl[]>(`${x.api}/artikli`);
  const s = useSlanje(), smije = x.tvrtka.razina === "knjizi", naziv = poNazivu(sk.podaci ?? []), artikli = new Map(a.podaci?.map((y) => [y.id, y])), [trazi, postavi] = usePamti("trazi", "");
  const poredak = useRedoslijed((y: RedRobnog) => ({ dokument: `${tr(VRSTE_ROBNIH[y.vrsta])} ${y.oznaka}`, datum: y.datum, skladiste: naziv.get(y.skladisteId), racun: y.racun, vrijednost: y.vrijednost }), "-datum");
  const osvjezi = () => { p.osvjezi(); cekaju.osvjezi(); racuni.osvjezi(); a.osvjezi(); x.osvjezi(); };
  return (
    <>
      <div className="bar"><h1>{tr("Skladište")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži broj ili partnera")} aria-label={tr("Traži dokument")} value={trazi} onChange={(e) => postavi(e.target.value)} />
        {smije && <a className="iko" href={put(x, "skladiste/postavke")} aria-label={tr("Skladišta i konta")}><Ikona ime="postavke" /><span className="tip" aria-hidden="true">{tr("Skladišta i konta")}</span></a>}
        {smije && naziv.size > 0 && <Veza ikona="nova" className="go" naziv={tr("Novi dokument")} href={put(x, "skladiste/novi:primka")} />}</div></div>
      <Greska>{s.greska}</Greska>
      <Ucitano p={sk}>{(skladista) => !skladista.length ? <PrvoSkladiste x={x} /> : (
        <>
          {!!cekaju.podaci?.length && (
            <section className="razmak bez-ispisa"><h2>{tr("Čeka potvrdu")}</h2>{cekaju.podaci.map((n) => (
              <details key={n.id}><summary>{tr(VRSTE_ROBNIH[n.vrsta])}, {datum(n.datum)}, {naziv.get(n.skladisteId)}{n.uSkladisteId && tr` u ${naziv.get(n.uSkladisteId)}`}<span className="mut">{tr`, stavki: ${n.stavke.length}, predložio korisnik`} {n.predlozio}</span></summary>
                <ul className="redovi">{n.stavke.map((y, i) => { const z = y.novi ?? artikli.get(y.artiklId!); return <li key={i}><span>{z?.naziv}{y.novi && <span className="mut">{tr(", novi artikl u cjeniku po")} {ispisi(y.novi.cijena, 4)}</span>}</span><span>{komada(y.kolicina)} {z?.jm}{y.vrijednost !== undefined && `, ${ispisi(y.vrijednost)}`}</span></li>; })}
                  {!!n.zavisni && <li><span>{tr("Zavisni troškovi")}</span><span>{ispisi(n.zavisni)}</span></li>}</ul>
                {smije && <div className="act razmak-gore"><button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/roba/prijedlozi/${n.id}/proknjizi`); osvjezi(); })}>{tr("Proknjiži")}</button>
                  <Radnja ikona="prekini" naziv={tr("Odbaci prijedlog")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/roba/prijedlozi/${n.id}/obrisi`); osvjezi(); })} /></div>}</details>))}</section>)}
          {smije && !!racuni.podaci?.length && (
            <section className="razmak bez-ispisa"><h2>{tr("Računi čija roba još nije upisana")}</h2><ul className="redovi">{racuni.podaci.map((r) => (
              <li key={r.racunId}><span><a href={put(x, `${r.smjer}/${r.racunId}`)}>{r.oznaka}</a><span className="mut">, {r.partner}, {datum(r.datum)}{r.smjer === "ulazni" && tr`, roba za ${ispisi(r.vrijednost)}`}</span></span>
                <a href={put(x, `skladiste/novi:${r.smjer === "ulazni" ? "primka" : "izdatnica"}:${r.racunId}`)}>{r.smjer === "ulazni" ? tr("Primka") : tr("Izdatnica")}</a></li>))}</ul></section>)}
          <Razdoblja x={x} />
          <Ucitano p={p}>{(svi) => {
            const r = svi.filter((y) => odgovara(`${tr(VRSTE_ROBNIH[y.vrsta])} ${y.oznaka} ${y.partner ?? ""} ${y.racun ?? ""}`, trazi));
            return !r.length ? <p className="mut">{svi.length ? tr("Nema takvog dokumenta.") : tr("U ovom razdoblju nema dokumenata.")}</p> : (
              <table className="stack"><thead><tr><Stupac r={poredak} po="dokument">{tr("Dokument")}</Stupac><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="skladiste">{tr("Skladište")}</Stupac><Stupac r={poredak} po="racun">{tr("Račun")}</Stupac><Stupac r={poredak} po="vrijednost" n>{tr("Vrijednost")}</Stupac></tr></thead>
                <tbody>{poredak.slozi(r).map((y) => <tr key={y.id}><td data-l={tr("Dokument")}><a href={put(x, `skladiste/${y.id}`)}>{tr(VRSTE_ROBNIH[y.vrsta])} {y.oznaka}</a>{y.ponisten && <small>{tr("Poništeno")}</small>}</td><td data-l={tr("Datum")}>{datum(y.datum)}</td>
                  <td data-l={tr("Skladište")}>{naziv.get(y.skladisteId)}{y.uSkladisteId && ` u ${naziv.get(y.uSkladisteId)}`}</td><td data-l={tr("Račun")}>{y.racun}{y.partner && <small>{y.partner}</small>}</td><Iznos oznaka={tr("Vrijednost")} c={y.vrijednost} nula /></tr>)}</tbody></table>);
          }}</Ucitano>
        </>)}</Ucitano>
    </>
  );
}

export function EkranRobnog({ x, id }: X & { id: string }) {
  const p = usePodaci<Robni>(`${x.api}/roba/dokumenti/${id}`), sk = usePodaci<Skladiste[]>(`${x.api}/roba/skladista`), a = usePodaci<Artikl[]>(`${x.api}/artikli`), s = useSlanje(), [ponistava, otvori] = useState(false);
  const naziv = poNazivu(sk.podaci ?? []), artikli = new Map(a.podaci?.map((y) => [y.id, y]));
  return <Ucitano p={p}>{(d) => {
    const brojano = new Map(d.podaci.brojano?.map((b) => [b.artiklId, b.kolicina]));
    return (
      <>
        <div className="bar"><h1>{tr(VRSTE_ROBNIH[d.vrsta])} {d.oznaka}</h1><div className="act bez-ispisa">{d.ponisten && <span className="mut">{tr("Poništeno")}</span>}
          {x.tvrtka.razina === "knjizi" && !d.ponisten && <Radnja ikona="storno" naziv={tr("Poništi dokument")} aria-expanded={ponistava} onClick={() => otvori(!ponistava)} />}<Ispis x={x} /></div></div>
        {ponistava && (
          <form className="obrazac bez-ispisa" onSubmit={(e) => { const f = polja(e); s.salji(async () => { await posalji(`${x.api}/roba/dokumenti/${id}/ponisti`, f); otvori(false); p.osvjezi(); x.osvjezi(); }); }}>
            <div className="two"><Polje naziv={tr("Datum storna")} name="datum" type="date" defaultValue={d.datum} min={x.stanje.zakljucenoDo && x.stanje.zakljucenoDo >= d.datum ? sutra(x.stanje.zakljucenoDo) : d.datum} required /><Polje naziv={tr("Razlog")} name="razlog" maxLength={300} autoFocus required /></div>
            <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Poništi dokument")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} /></div></form>)}
        <div className="brojke"><div><strong>{datum(d.datum)}</strong>{tr("datum")}</div><div><strong>{naziv.get(d.skladisteId)}{d.uSkladisteId && ` u ${naziv.get(d.uSkladisteId)}`}</strong>{tr("skladište")}</div><div><strong>{ispisi(d.vrijednost)}</strong>{d.vrsta === "inventura" ? "razlika" : "vrijednost"}</div></div>
        {!d.stavke.length ? <p className="mut">{tr`Izbrojeno je isto što i u knjigama, pa nema knjiženja. Izbrojenih artikala: ${brojano.size}.`}</p> : (
          <table className="stack"><thead><tr><th>{tr("Artikl")}</th>{d.uSkladisteId && <th>{tr("Skladište")}</th>}{brojano.size > 0 && <th className="n">{tr("Izbrojeno")}</th>}<th className="n">{brojano.size ? tr("Razlika") : tr("Količina")}</th><th className="n">{tr("Vrijednost")}</th></tr></thead>
            <tbody>{d.stavke.map((y, i) => <tr key={i}><td data-l={tr("Artikl")}><a href={put(x, `zalihe/${y.artiklId}`)}>{artikli.get(y.artiklId)?.naziv}</a></td>{d.uSkladisteId && <td data-l={tr("Skladište")}>{naziv.get(y.skladisteId)}</td>}{brojano.size > 0 && <td className="n" data-l={tr("Izbrojeno")}>{komada(brojano.get(y.artiklId)!)}</td>}
              <td className="n" data-l={tr("Količina")}>{komada(y.kolicina)} {artikli.get(y.artiklId)?.jm}</td><Iznos oznaka={tr("Vrijednost")} c={y.vrijednost} nula /></tr>)}</tbody></table>)}
        <div className="stackv razmak-gore mut">
          {d.racunId && <p>{d.vrsta === "primka" ? tr("Račun dobavljača") : tr("Račun")} <a href={put(x, `${d.vrsta === "primka" ? "ulazni" : "izlazni"}/${d.racunId}`)}>{d.racun}</a>, {d.partner}</p>}
          {!!d.podaci.zavisni && <p>{tr`U vrijednosti su zavisni troškovi od ${ispisi(d.podaci.zavisni)}.`}</p>}{d.podaci.opis && <p>{d.podaci.opis}</p>}
          <p className="bez-ispisa">{d.temeljnica ? tr`Knjiženo temeljnicom ${d.temeljnica}` : tr("Bez temeljnice")}, {d.operater}, {kada(d.kada)}</p>
        </div>
      </>);
  }}</Ucitano>;
}

export interface PocetniRobni { vrsta?: VrstaRobnog; datum?: string; skladisteId?: string; uSkladisteId?: string; racunId?: string; zavisni?: number; zavisniRacunId?: string; konto?: string; opis?: string; stavke?: { artiklId?: string; novi?: { naziv?: string }; kolicina?: number; vrijednost?: number }[] }
export function NoviRobniDokument({ x, dio, pocetno, gotovo }: X & { dio: string; pocetno?: PocetniRobni; gotovo?: () => Promise<void> }) {
  const [vrstaDopune, promijeniVrstu] = useState(pocetno?.vrsta ?? "primka"), [, vrsta, racunId] = pocetno ? ["", vrstaDopune, pocetno.racunId] as const : dio.split(":") as [string, VrstaRobnog, string | undefined];
  const sk = usePodaci<Skladiste[]>(`${x.api}/roba/skladista`), a = usePodaci<Artikl[]>(`${x.api}/artikli`), z = usePodaci<Zalihe>(`${x.api}/roba${upit({ naDan: KRAJ })}`), r = usePodaci<RacunZaRobu[]>(`${x.api}/roba/racuni`);
  if (x.tvrtka.razina !== "knjizi") return <p className="mut">{tr("U ovoj tvrtki imate pravo samo na pregled.")}</p>;
  const sve = { podaci: sk.podaci && a.podaci && z.podaci && r.podaci && { skladista: sk.podaci, artikli: a.podaci, zalihe: z.podaci.redovi, racuni: r.podaci }, greska: sk.greska ?? a.greska ?? z.greska ?? r.greska, osvjezi: () => { sk.osvjezi(); a.osvjezi(); z.osvjezi(); r.osvjezi(); } };
  return (
    <>
      {!pocetno && <h1 className="razmak">{tr(VRSTE_ROBNIH[vrsta])}</h1>}
      {pocetno && <div className="raz"><div className="seg">{vrste.map((v) => <button key={v} type="button" aria-pressed={v === vrsta} onClick={() => promijeniVrstu(v)}>{tr(VRSTE_ROBNIH[v])}</button>)}</div></div>}
      {!racunId && !pocetno && <div className="raz"><div className="seg">{vrste.map((v) => <a key={v} aria-current={v === vrsta ? "true" : undefined} href={put(x, `skladiste/novi:${v}`)}>{tr(VRSTE_ROBNIH[v])}</a>)}</div></div>}
      <Ucitano p={sve}>{(d) => !d.skladista.length ? <PrvoSkladiste x={x} /> : <Obrazac key={dio} x={x} vrsta={vrsta} pocetno={pocetno} gotovo={gotovo} {...d} racun={d.racuni.find((y) => y.racunId === racunId)} noviArtikl={a.osvjezi} />}</Ucitano>
    </>
  );
}

interface Red { artiklId: string; kolicina: string; vrijednost: string; opis?: string }

function Obrazac({ x, vrsta, pocetno, gotovo, skladista, artikli, zalihe, racuni, racun, noviArtikl }: X & { vrsta: VrstaRobnog; pocetno?: PocetniRobni; gotovo?: () => Promise<void>; skladista: Skladiste[]; artikli: Artikl[]; zalihe: RedZalihe[]; racuni: RacunZaRobu[]; racun: RacunZaRobu | undefined; noviArtikl: () => void }) {
  const s = useSlanje(), ulaz = vrsta === "primka" || vrsta === "pocetno", inventura = vrsta === "inventura", prazan: Red = { artiklId: "", kolicina: "", vrijednost: "" };
  const popis = (id: string): Red[] => zalihe.filter((z) => z.skladisteId === id).map((z) => ({ artiklId: z.artiklId, kolicina: "", vrijednost: "" }));
  const prvo = pocetno?.skladisteId ?? (racun && zalihe.find((y) => racun.stavke.some((r) => r.artiklId === y.artiklId))?.skladisteId) ?? skladista[0]!.id;
  const [z, promijeni] = useState({ skladisteId: prvo, uSkladisteId: pocetno?.uSkladisteId ?? skladista.find((y) => y.id !== prvo)?.id ?? "", datum: pocetno ? pocetno.datum ?? "" : racun?.datum ?? danas(), zavisni: pocetno?.zavisni ? ispisi(pocetno.zavisni) : "", zavisniRacunId: pocetno?.zavisniRacunId ?? "", konto: pocetno?.konto ?? "", opis: pocetno?.opis ?? "" });
  const [redovi, postavi] = useState<Red[]>(() => (pocetno?.stavke?.length ? pocetno.stavke.map((y) => ({ artiklId: y.artiklId ?? "", kolicina: y.kolicina === undefined ? "" : komada(y.kolicina), vrijednost: y.vrijednost ? ispisi(y.vrijednost) : "", opis: y.novi?.naziv })) : racun ? racun.stavke.map((y) => ({ artiklId: y.artiklId ?? "", kolicina: y.kolicina ? komada(y.kolicina) : "", vrijednost: y.vrijednost ? ispisi(y.vrijednost) : "", opis: racun.smjer === "ulazni" ? y.opis : undefined })) : inventura && popis(prvo).length ? popis(prvo) : [prazan]));
  const [dodaje, otvori] = useState<number | null>(null), naZalihi = artikli.filter((a) => a.zaliha && a.aktivan), poId = new Map(artikli.map((a) => [a.id, a]));
  const troskovi = vrsta === "primka" ? racuni.filter((y) => y.smjer === "ulazni" && y.racunId !== racun?.racunId && y.vrijednost > 0) : [];
  const red = (i: number, d: Partial<Red>) => postavi((r) => r.map((y, j) => (j === i ? { ...y, ...d } : y)));
  const ima = (id: string) => zalihe.find((y) => y.skladisteId === z.skladisteId && y.artiklId === id);
  const puni = redovi.filter((r) => r.artiklId || r.kolicina || r.vrijednost), brojevi = puni.map((r) => ({ k: procitaj(r.kolicina, 3, true), v: procitaj(r.vrijednost, 2, true) })), zavisni = procitaj(z.zavisni);
  const nebrojeno = inventura && puni.some((r) => r.artiklId && !r.kolicina.trim());
  const smeta = !puni.length ? tr("Dodajte artikl.") : puni.some((r) => !r.artiklId) ? tr("Odaberite artikl za svaku stavku.") : nebrojeno ? tr("Upišite izbrojenu količinu za svaki artikl, pa i kad je nula.") : brojevi.some((b) => b.k === null || (ulaz && b.v === null)) || zavisni === null ? tr("Brojeve upišite kao 1.234,56.")
    : !inventura && brojevi.some((b) => !b.k) ? tr("Upišite količine.") : ulaz && brojevi.some((b) => !b.v) ? tr("Upišite nabavnu vrijednost.") : null;
  const potreban = (r: Red) => !puni.length || puni.includes(r);
  const skladiste = (k: "skladisteId" | "uSkladisteId", naziv: string) => <Izbor obavezno naziv={naziv} vrijednost={z[k]} mogucnosti={skladista.map((y) => ({ id: y.id, naziv: y.naziv }))} promijeni={(id) => { promijeni({ ...z, [k]: id }); if (inventura) postavi(popis(id).length ? popis(id) : [prazan]); }} />;
  return (
    <form className="stackv" onSubmit={(e) => {
      e.preventDefault();
      s.salji(async () => {
        if (smeta) throw new Error(smeta);
        const n: NoviRobni = { vrsta, datum: z.datum, skladisteId: z.skladisteId, uSkladisteId: vrsta === "premjestaj" ? z.uSkladisteId : undefined, racunId: racun?.racunId, zavisni: (vrsta === "primka" && zavisni) || undefined, zavisniRacunId: (vrsta === "primka" && z.zavisniRacunId) || undefined, konto: (vrsta === "izdatnica" && z.konto) || undefined, opis: z.opis.trim() || undefined,
          stavke: puni.map((r, i) => ({ artiklId: r.artiklId, kolicina: brojevi[i]!.k!, vrijednost: ulaz ? brojevi[i]!.v! : undefined })) };
        const { id } = await posalji<{ id: string }>(`${x.api}/roba/dokumenti`, n);
        x.osvjezi();
        if (gotovo) await gotovo(); else zamijeni(put(x, `skladiste/${id}`));
      });
    }}>
      {racun && <p className="mut">{tr("Račun")} {racun.oznaka}, {racun.partner}</p>}
      {vrsta === "pocetno" && <p className="mut">{tr("Za robu iz drugog programa. Njezina vrijednost već mora biti u početnom stanju glavne knjige, pa se ovdje ne knjiži.")}</p>}
      <div className="cetiri">
        {(skladista.length > 1 || vrsta === "premjestaj") && skladiste("skladisteId", vrsta === "premjestaj" ? tr("Iz skladišta") : tr("Skladište"))}{vrsta === "premjestaj" && skladiste("uSkladisteId", tr("U skladište"))}
        <Polje naziv={tr("Datum")} type="date" value={z.datum} min={x.stanje.zakljucenoDo ? sutra(x.stanje.zakljucenoDo) : undefined} onChange={(e) => e.target.value && promijeni({ ...z, datum: e.target.value })} required />
        {vrsta === "primka" && <Polje naziv={tr("Prijevoz, carina i drugo")} className="desno" inputMode="decimal" value={z.zavisni} aria-invalid={zavisni === null} onChange={(e) => promijeni({ ...z, zavisni: e.target.value })} />}
        {troskovi.length > 0 && <Izbor naziv={tr("Račun za prijevoz")} prazno={tr("Na računu za robu")} vrijednost={z.zavisniRacunId} mogucnosti={[{ id: "", naziv: tr("Na računu za robu") }, ...troskovi.map((y) => ({ id: y.racunId, naziv: `${y.oznaka}, ${y.partner}, ${ispisi(y.vrijednost)}` }))]} promijeni={(id) => promijeni({ ...z, zavisniRacunId: id, zavisni: id ? ispisi(troskovi.find((y) => y.racunId === id)!.vrijednost) : z.zavisni })} />}
        {vrsta === "izdatnica" && <Izbor naziv={tr("Konto troška")} prazno={tr("Uobičajeni")} vrijednost={z.konto} mogucnosti={[{ id: "", naziv: tr("Uobičajeni") }, ...uIzbor(x.konta)]} promijeni={(konto) => promijeni({ ...z, konto })} />}
      </div>
      <h2>{tr("Stavke")}</h2>
      {redovi.map((r, i) => {
        const a = poId.get(r.artiklId), st = ima(r.artiklId), k = procitaj(r.kolicina, 3, true), v = procitaj(r.vrijednost, 2, true), razlika = (k ?? 0) - (st?.kolicina ?? 0);
        return (
          <fieldset key={i} className="stavka"><legend className="skriveno">{i + 1}{tr(". stavka")}</legend>
            {r.opis && <p className="mut">{pocetno ? tr("Novi artikl") + ":" : tr("Na računu:")} {r.opis}</p>}
            <div className="act"><div className="siroko"><Izbor obavezno={potreban(r)} naziv={tr("Artikl")} vrijednost={r.artiklId} mogucnosti={naZalihi.map((y) => ({ id: y.id, naziv: `${y.naziv}, ${y.jm}` }))} promijeni={(artiklId) => red(i, { artiklId })} /></div>
              <Radnja ikona="nova" naziv={tr("Novi artikl")} className="dolje" aria-expanded={dodaje === i} onClick={() => otvori(dodaje === i ? null : i)} /></div>
            {dodaje === i && <ArtiklObrazac x={x} uObrascu naziv={r.opis} gotovo={(id) => { noviArtikl(); red(i, { artiklId: id }); otvori(null); }} zatvori={() => otvori(null)} />}
            <div className="sitno">
              <Polje naziv={inventura ? tr("Izbrojeno") : tr("Količina")} className="desno" inputMode="decimal" value={r.kolicina} required={potreban(r)} aria-invalid={k === null} onChange={(e) => red(i, { kolicina: e.target.value })} />
              {ulaz && <Polje naziv={tr("Nabavna vrijednost")} className="desno" inputMode="decimal" value={r.vrijednost} required={potreban(r)} aria-invalid={v === null} onChange={(e) => red(i, { vrijednost: e.target.value })} />}
              {a && <p className="mut dolje">{ulaz ? (k && v ? tr`${ispisi(omjer(v, 100_000, k), 4)} po ${a.jm}` : "") : tr`U knjigama ${komada(st?.kolicina ?? 0)} ${a.jm}`}{inventura && r.kolicina.trim() && k !== null && (razlika ? `, ${razlika < 0 ? "manjak" : tr("višak")} ${komada(Math.abs(razlika))}` : tr(", nema razlike"))}</p>}
              {redovi.length > 1 && <Radnja ikona="prekini" naziv={tr("Ukloni stavku")} className="dolje krajnji" onClick={() => { otvori(null); postavi(redovi.filter((_, j) => j !== i)); }} />}
            </div>
          </fieldset>);
      })}
      <Radnja ikona="nova" className="blago" naziv={tr("Dodaj stavku")} onClick={() => postavi([...redovi, prazan])} />
      <Polje naziv={tr("Napomena")} value={z.opis} maxLength={300} onChange={(e) => promijeni({ ...z, opis: e.target.value })} />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Proknjiži")}</button>{smeta && <span className="mut">{smeta}</span>}</div>
    </form>
  );
}

const KONTA: [Exclude<keyof NovoSkladiste, "naziv">, string][] = [["konto", tr("Zaliha")], ["kontoNabave", tr("Nabava, na koju ide račun dobavljača")], ["kontoTroska", tr("Trošak prodane robe ili utrošenog materijala")], ["kontoManjka", tr("Manjak")], ["kontoViska", tr("Višak")]];

export function Skladista({ x }: X) {
  const p = usePodaci<Skladiste[]>(`${x.api}/roba/skladista`), [mijenja, otvori] = useState<string | null>(null), smije = x.tvrtka.razina === "knjizi", gotovo = () => { otvori(null); p.osvjezi(); };
  return (
    <>
      <div className="bar"><h1>{tr("Skladišta i konta")}</h1>{smije && <Radnja ikona="nova" className="go nova" naziv={tr("Novo skladište")} aria-expanded={mijenja === "novo"} onClick={() => otvori(mijenja === "novo" ? null : "novo")} />}</div>
      <Ucitano p={p}>{(s) => <>
        {(mijenja === "novo" || (!s.length && smije)) && <SkladisteObrazac x={x} uzor={s.at(-1)} gotovo={gotovo} zatvori={s.length ? () => otvori(null) : undefined} />}
        <ul className="redovi">{s.map((y) => mijenja === y.id ? <li key={y.id}><SkladisteObrazac x={x} s={y} gotovo={gotovo} zatvori={() => otvori(null)} /></li> : (
          <li key={y.id}><span>{y.naziv}<span className="mut">{tr`, zaliha ${y.konto}, nabava ${y.kontoNabave}, trošak`} {y.kontoTroska}</span></span>{smije && <span className="act"><Radnja ikona="postavke" naziv={tr("Izmijeni")} className="krajnji" onClick={() => otvori(y.id)} /></span>}</li>))}</ul></>}</Ucitano>
    </>
  );
}

function SkladisteObrazac({ x, s: staro, uzor = staro, gotovo, zatvori }: X & { s?: Skladiste; uzor?: Skladiste; gotovo: () => void; zatvori?: () => void }) {
  const s = useSlanje(), [k, promijeni] = useState(() => { const z = uobicajena(x, ZADANA_ROBE); return Object.fromEntries(KONTA.map(([id]) => [id, uzor?.[id] ?? z[id] ?? ""])); });
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => { await posalji(`${x.api}/roba/skladista`, { id: staro?.id, naziv: f.naziv, ...k }); gotovo(); }); }}>
      <Polje naziv={tr("Naziv")} name="naziv" defaultValue={staro?.naziv ?? (uzor ? "" : tr("Glavno skladište"))} maxLength={100} autoFocus required />
      <OUobicajenima x={x} nova={!uzor} />
      <div className="two">{KONTA.map(([id, naziv]) => <Izbor obavezno key={id} naziv={naziv} vrijednost={k[id]!} mogucnosti={uIzbor(x.konta)} promijeni={(v) => promijeni({ ...k, [id]: v })} />)}</div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{staro ? tr("Spremi") : tr("Dodaj skladište")}</button>{zatvori && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />}</div>
    </form>
  );
}
