import { useState } from "react";
import { crtezBarkoda, nalogHub3, zaBarkod } from "../../src/barkod.ts";
import { kanalRacuna, NACINI_PLACANJA, type NacinPlacanja, STANJA_ERACUNA } from "../../src/fiskal.ts";
import { ispisi, omjer, procitaj } from "../../src/iznos.ts";
import type { Artikl, OtvoreniPredujam, Partner, Racun, RedRacuna, Smjer } from "../../src/knjige.ts";
import {
  izracunajRacun, izracunajUlazni, type Izracun, napomenePdv, type NoviIzlazni, type NoviUlazni, type Postavke, preostalo, type StavkaIzlaznog, type StavkaUlaznog, STOPE, type Stopa, VRSTE_PDV, type VrstaPdv,
} from "../../src/racuni.ts";
import type { RacunZaRobu } from "../../src/roba.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Izvornik } from "./Dokumenti.tsx";
import { Greska, Iznos, Naslov, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { NaplateZaPrijavu, PrimljeniERacuni, usePosrednik } from "./ERacuni.tsx";
import { NapojnicaRacuna, PodaciNaRacunu, PrijeIzdavanja, StanjeSlanja, useCertifikat } from "./Fiskalizacija.tsx";
import { type Kontekst, Razdoblja, sutra, uIzbor } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Upis } from "./Upis.tsx";
import { Kpd } from "./Sifre.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, kada, odgovara } from "./oblik.ts";
import { PartnerObrazac } from "./Partneri.tsx";
import { izvorno, tr } from "./jezik.ts";
import { usePamti, zamijeni } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
const NAZIV: Record<Smjer, string> = { izlazni: tr("Izdani računi"), ulazni: tr("Ulazni računi") };
const plusDana = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);
const status = (r: RedRacuna) => r.storniran ? "Storniran" : r.ispravlja ? "Ispravak" : !r.otvoreno ? "Zatvoren" : r.dospijece < danas() && !r.predujam ? "Kasni" : "Otvoren";

export function Racuni({ x, smjer }: X & { smjer: Smjer }) {
  const p = usePodaci<RedRacuna[]>(`${x.api}/racuni${upit({ ...x.razdoblje, smjer })}`, smjer), [trazi, postavi] = usePamti("trazi", "");
  const put = `#/t/${x.tvrtka.id}/${smjer}`;
  const poredak = useRedoslijed((y: RedRacuna) => ({ broj: y.oznaka, partner: y.partner, datum: y.datum, dospijece: y.dospijece, osnovica: y.osnovica, pdv: y.pdv, iznos: y.iznos, otvoreno: y.otvoreno }), smjer === "izlazni" ? "-datum" : "", `redoslijed ${smjer}`);
  return (
    <>
      <div className="bar"><h1>{NAZIV[smjer]}</h1>
        <div className="act bez-ispisa">
          <input className="trazi" type="search" placeholder={tr("Traži broj ili partnera")} aria-label={tr("Traži račun")} value={trazi} onChange={(e) => postavi(e.target.value)} />
          {x.tvrtka.razina === "knjizi" && <Veza ikona="nova" className="go" naziv={smjer === "izlazni" ? tr("Novi račun") : tr("Upiši račun")} href={`${put}/novi`} />}
        </div>
      </div>
      {smjer === "izlazni" ? <NaplateZaPrijavu x={x} /> : <PrimljeniERacuni x={x} />}
      <Razdoblja x={x} />
      <Ucitano p={p}>{(svi) => {
        const r = svi.filter((y) => odgovara(`${y.oznaka} ${y.partner}`, trazi)), zbroj = (k: "osnovica" | "pdv" | "iznos" | "otvoreno") => r.reduce((a, y) => a + (y.storniran ? 0 : y[k]), 0);
        return !r.length ? <p className="mut">{svi.length ? tr("Nema takvog računa.") : tr("U ovom razdoblju nema računa.")}</p> : (
          <table className="stack popis-racuna">
            <thead><tr><Stupac r={poredak} po="broj">{tr("Broj")}</Stupac><Stupac r={poredak} po="partner">{smjer === "izlazni" ? tr("Kupac") : tr("Dobavljač")}</Stupac><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="dospijece">{tr("Dospijeće")}</Stupac><Stupac r={poredak} po="osnovica" n>{tr("Osnovica")}</Stupac><Stupac r={poredak} po="pdv" n>{tr("PDV")}</Stupac><Stupac r={poredak} po="iznos" n>{tr("Ukupno")}</Stupac><Stupac r={poredak} po="otvoreno" n>{tr("Otvoreno")}</Stupac></tr></thead>
            <tbody>{poredak.slozi(r).map((y) => {
              const s = status(y);
              return (
                <tr key={y.id}><td data-l={tr("Broj")}><a href={`${put}/${y.id}`}>{y.oznaka}</a>{(s === "Storniran" || s === "Ispravak") && <small>{tr(s)}</small>}{y.predujam && <small>{tr("Predujam")}</small>}{(y.fiskalno === "ceka" || y.fiskalno === "greska") && <small className="istaknuto">{tr("Nema JIR")}</small>}{(y.slanje === "ceka" || y.slanje === "odbijen" || y.slanje === "neuspjelo") && <small className="istaknuto">{tr(STANJA_ERACUNA[y.slanje])}</small>}</td><td data-l={tr("Partner")}>{y.partner}</td><td data-l={tr("Datum")}>{datum(y.datum)}</td>
                  <td data-l={tr("Dospijeće")}>{datum(y.dospijece)}{s === "Kasni" && <small className="istaknuto">{tr("Kasni")}</small>}</td><Iznos oznaka={tr("Osnovica")} c={y.osnovica} nula /><Iznos oznaka={tr("PDV")} c={y.pdv} /><Iznos oznaka={tr("Ukupno")} c={y.iznos} nula /><Iznos oznaka={tr("Otvoreno")} c={y.otvoreno} /></tr>);
            })}</tbody>
            <tfoot><tr><td data-l="" colSpan={4}>{tr("Ukupno")}</td><Iznos oznaka={tr("Osnovica")} c={zbroj("osnovica")} nula /><Iznos oznaka={tr("PDV")} c={zbroj("pdv")} nula /><Iznos oznaka={tr("Ukupno")} c={zbroj("iznos")} nula /><Iznos oznaka={tr("Otvoreno")} c={zbroj("otvoreno")} nula /></tr></tfoot>
          </table>);
      }}</Ucitano>
    </>
  );
}

export function EkranRacuna({ x, smjer, id }: X & { smjer: Smjer; id: string }) {
  const p = usePodaci<Racun>(`${x.api}/racuni/${id}`), roba = usePodaci<RacunZaRobu[]>(x.tvrtka.nedostupni.includes("roba") ? null : `${x.api}/roba/racuni`), put = `#/t/${x.tvrtka.id}/${smjer}`;
  return <Ucitano p={p}>{(r) => {
    const izlazni = smjer === "izlazni", smije = x.tvrtka.razina === "knjizi" && !r.storniran;
    return (
      <>
        <div className="bar"><h1><Naslov>{r.predujam ? (r.ispravlja ? "Ispravak računa za predujam" : "Račun za predujam") : r.ispravlja ? "Ispravak računa" : "Račun"}</Naslov> {r.oznaka}</h1>
          <div className="act bez-ispisa"><span className={status(r) === "Kasni" ? "istaknuto" : "mut"}>{tr(status(r))}</span>
            {smije && !r.ispravlja && <Radnja ikona="storno" naziv={tr("Ispravi račun")} onClick={() => { location.hash = `${put}/ispravak:${id}`; }} />}
            {smije && izlazni && !r.ispravlja && <Radnja ikona="kopiraj" naziv={tr("Novi po uzoru na ovaj")} onClick={() => { location.hash = `${put}/kopija:${id}`; }} />}
            <Ispis x={x} />
          </div>
        </div>
        {smije && roba.podaci?.some((y) => y.racunId === id) && <p className="pitanje razmak bez-ispisa">{izlazni ? tr("Roba s ovog računa nije skinuta sa zalihe.") : tr("Roba s ovog računa nije zaprimljena na zalihu.")} <a href={`#/t/${x.tvrtka.id}/skladiste/novi:${izlazni ? "izdatnica" : "primka"}:${id}`}>{izlazni ? tr("Napravi izdatnicu") : tr("Napravi primku")}</a></p>}
        {izlazni && <StanjeSlanja x={x} r={r} osvjezi={p.osvjezi} />}
        <Isprava r={r} />
        {izlazni && <NapojnicaRacuna x={x} r={r} osvjezi={p.osvjezi} />}
        <div className="stackv razmak-gore mut bez-ispisa">
          <p>{tr`Knjiženo temeljnicom ${r.temeljnica}, ${kada(r.kada)}. Otvoreno je ${ispisi(r.otvoreno)}.`}
            {r.dokumentId && <> {tr("Izvor:")} <Izvornik x={x} id={r.dokumentId} naziv={r.dokument!} />.</>}</p>
          {r.ispravci.length > 0 && <p>{tr("Ispravci:")} {r.ispravci.map((i, n) => <span key={i.id}>{n > 0 && ", "}<a href={`${put}/${i.id}`}>{i.oznaka}</a> ({ispisi(i.iznos)})</span>)}.</p>}
          {!!r.sadrzaj.predujmovi?.length && <p>{tr("Zatvara račune za predujam:")} {r.sadrzaj.predujmovi.map((y, n) => <span key={y.id}>{n > 0 && ", "}<a href={`${put}/${y.id}`}>{y.oznaka}</a> ({ispisi(y.iznos)})</span>)}.</p>}
          {r.ispravlja && <p>{tr("Ispravlja račun")} <a href={`${put}/${r.ispravlja}`}>{r.sadrzaj.ispravljaOznaku}</a>.</p>}
        </div>
      </>
    );
  }}</Ucitano>;
}

const Strana = ({ naslov, s, p }: { p: typeof tr; naslov: string; s: { naziv: string; oib?: string; straniPorezniBroj?: string; adresa?: string; postanskiBroj?: string; mjesto?: string; drzava?: string } }) => (
  <div><p className="mut">{naslov}</p><p>{s.naziv}</p>{s.adresa && <p>{s.adresa}</p>}{(s.postanskiBroj || s.mjesto) && <p>{s.postanskiBroj} {s.mjesto}{s.drzava && s.drzava !== "HR" && `, ${s.drzava}`}</p>}
    {s.oib && <p>{p("OIB:")} {s.oib}</p>}{s.straniPorezniBroj && <p>{p("PDV broj:")} {s.straniPorezniBroj}</p>}</div>);

const jeUlazna = (s: StavkaIzlaznog | StavkaUlaznog): s is StavkaUlaznog => "opis" in s;

function Isprava({ r }: { r: Racun }) {
  const { stavke, iznosi, partner, izdavatelj, napomena, datumIsporuke, ispravljaOznaku, nacinPlacanja = "T", narudzba, ugovor, predujam, predujmovi = [] } = r.sadrzaj, izlazne = stavke.filter((s): s is StavkaIzlaznog => !jeUlazna(s));
  const p = izdavatelj ? izvorno : tr, zaPlatiti = r.iznos - predujmovi.reduce((a, y) => a + y.iznos, 0);
  return (
    <div className="stackv isprava">
      <div className="two">{izdavatelj && <Strana naslov={p("Izdavatelj")} s={izdavatelj} p={p} />}<Strana naslov={izdavatelj ? p("Kupac") : p("Dobavljač")} s={partner} p={p} /></div>
      <div className="brojke">
        <div><strong>{datum(r.datum)}</strong>{p("datum računa")}{izdavatelj && p` u ${new Date(r.kada).toLocaleTimeString("hr-HR", { hour: "2-digit", minute: "2-digit" })}`}</div>
        {datumIsporuke && <div><strong>{datum(datumIsporuke)}</strong>{predujam ? p("datum uplate") : p("datum isporuke")}</div>}
        {!izdavatelj && <div><strong>{datum(r.datumKnjizenja)}</strong>{p("datum knjiženja")}</div>}
        {!predujam && <div><strong>{datum(r.dospijece)}</strong>{p("dospijeće")}</div>}
        <div><strong>{ispisi(zaPlatiti)} {p("EUR")}</strong>{!predujam ? p("za platiti") : r.iznos < 0 ? p("umanjenje predujma") : p("primljeni predujam")}</div>
      </div>
      <table className="stack">
        {izdavatelj
          ? <thead><tr><th>{p("Naziv")}</th><th className="n">{p("Količina")}</th><th className="n">{p("Cijena")}</th><th className="n">{p("Popust")}</th><th className="n">{p("PDV")}</th><th className="n">{p("Iznos bez PDV-a")}</th></tr></thead>
          : <thead><tr><th>{p("Opis")}</th><th>{p("Konto")}</th><th className="n">{p("Vrsta PDV-a")}</th><th className="n">{p("Osnovica")}</th><th className="n">{p("PDV")}</th><th className="n">{p("Odbitak")}</th></tr></thead>}
        <tbody>{stavke.map((s, i) => jeUlazna(s) ? (
          <tr key={i}><td data-l={p("Opis")}>{s.opis}</td><td data-l={p("Konto")}>{s.konto}</td><td className="n" data-l={p("Vrsta")}>{p(VRSTE_PDV[s.pdv].naziv)}</td><Iznos oznaka={p("Osnovica")} c={s.osnovica} nula /><Iznos oznaka={p("PDV")} c={s.pdvIznos} /><td className="n" data-l={p("Odbitak")}>{s.odbitakPosto} %</td></tr>
        ) : (
          <tr key={i}><td data-l={p("Naziv")}>{s.naziv}{s.kpd && <small>{p("KPD")} {s.kpd}</small>}</td><td className="n" data-l={p("Količina")}>{ispisi(s.kolicina, 3, 0)} {s.jm}</td><td className="n" data-l={p("Cijena")}>{ispisi(s.cijena, 4)}</td>
            <td className="n" data-l={p("Popust")}>{s.popust ? `${ispisi(s.popust, 2, 0)} %` : ""}</td><td className="n" data-l={p("PDV")}>{VRSTE_PDV[s.pdv].stopa} %</td><Iznos oznaka={p("Iznos")} c={iznosi[i]!} nula /></tr>
        ))}</tbody>
      </table>
      <Zbroj i={{ ...r, pnp: r.sadrzaj.pnp, povratnaNaknada: r.sadrzaj.povratnaNaknada }} predujmovi={predujmovi} p={p} />
      {izdavatelj && <>
        {napomenePdv(izlazne, izdavatelj.poNaplati).map((n) => <p key={n}>{n}</p>)}
        {(narudzba || ugovor) && <p>{[narudzba && p`Narudžba: ${narudzba}`, ugovor && p`Ugovor: ${ugovor}`].filter(Boolean).join(". ")}.</p>}
        {ispravljaOznaku && <p>{p`Ispravak računa broj ${ispravljaOznaku}.`}</p>}
        {nacinPlacanja === "T" && !predujam && zaPlatiti !== 0 && <p>{p`Plaćanje na račun ${izdavatelj.iban}, poziv na broj ${r.oznaka}.`}</p>}
        <p>{p`Način plaćanja: ${NACINI_PLACANJA[nacinPlacanja]}. Operater: ${r.operater}.`}</p>
        <SlikajIPlati r={r} />
        {r.fiskalni && <PodaciNaRacunu f={r.fiskalni} iznos={r.iznos} />}
        {(izdavatelj.email || izdavatelj.telefon) && <p className="mut">{[izdavatelj.email, izdavatelj.telefon].filter(Boolean).join(", ")}</p>}
      </>}
      {napomena && <p className="redci">{napomena}</p>}
    </div>
  );
}

function SlikajIPlati({ r }: { r: Racun }) {
  const iznos = zaBarkod(r);
  if (iznos === null) return null;
  const { svg, sirinaMm } = crtezBarkoda(nalogHub3(r, iznos));
  return (
    <div className="fiskalno">
      <div className="barkod" role="img" aria-label={tr("Barkod za plaćanje")} style={{ width: `${sirinaMm}mm` }} dangerouslySetInnerHTML={{ __html: svg }} />
      <div><p><strong>{izvorno("Slikaj i plati")}</strong></p><p>{izvorno`Za platiti ${ispisi(iznos)} EUR. Slikajte barkod u aplikaciji svoje banke.`}</p></div>
    </div>);
}

const Zbroj = ({ i, predujmovi = [], p = tr }: { p?: typeof tr; i: Omit<Izracun, "stavke">; predujmovi?: { id: string; oznaka: string; datum: string; iznos: number; storno?: string }[] }) => (
  <table className="zbroj"><tbody>
    <tr><td>{p("Osnovica")}</td><Iznos c={i.osnovica} nula /></tr>
    {i.porezi.filter((z) => z.stopa).map((z) => (
      <tr key={`${z.vrsta}${z.stopa}`}><td>{p`PDV ${z.stopa} % na ${ispisi(z.osnovica)}`}{VRSTE_PDV[z.vrsta].obrnuto && p(", obračunava kupac")}</td><Iznos c={z.pdv} nula /></tr>))}
    {i.pnp && <tr><td>{p`Porez na potrošnju ${ispisi(i.pnp.postotak, 2, 0)} % na ${ispisi(i.pnp.osnovica)}`}</td><Iznos c={i.pnp.iznos} nula /></tr>}
    {!!i.povratnaNaknada && <tr><td>{p("Povratna naknada za ambalažu")}</td><Iznos c={i.povratnaNaknada} nula /></tr>}
    {predujmovi.length > 0 && <tr><td>{p("Ukupno")}</td><Iznos c={i.iznos} nula /></tr>}
    {predujmovi.map((y) => <tr key={y.id}><td>{p`Plaćeno predujmom, račun ${y.oznaka} od ${datum(y.datum)}`}{y.storno && p`, storniran računom ${y.storno}`}</td><Iznos c={-y.iznos} nula /></tr>)}
  </tbody><tfoot><tr><td>{predujmovi.length ? p("Za platiti, EUR") : p("Ukupno, EUR")}</td><Iznos c={i.iznos - predujmovi.reduce((a, y) => a + y.iznos, 0)} nula /></tr></tfoot></table>);

export type PocetniRacun = Partial<Omit<NoviIzlazni & NoviUlazni, "stavke">> & { partnerNaziv?: string; noviPartner?: Partial<Partner>; stavke?: Partial<StavkaIzlaznog & StavkaUlaznog>[] };
export function NoviRacun({ x, smjer, dio, pocetno, dokumentId, gotovo }: X & { smjer: Smjer; dio: string; pocetno?: PocetniRacun; dokumentId?: string; gotovo?: () => Promise<void> }) {
  const [nacin, uzorId] = dio.split(":");
  const partneri = usePodaci<Partner[]>(`${x.api}/partneri`), postavke = usePodaci<Postavke | null>(`${x.api}/postavke`), artikli = usePodaci<Artikl[]>(`${x.api}/artikli`);
  const uzor = usePodaci<Racun>(uzorId ? `${x.api}/racuni/${uzorId}` : null);
  const sve = {
    podaci: partneri.podaci && artikli.podaci && postavke.podaci !== undefined && (!uzorId || uzor.podaci) ? { partneri: partneri.podaci, artikli: artikli.podaci, postavke: postavke.podaci } : undefined,
    greska: partneri.greska ?? postavke.greska ?? artikli.greska ?? uzor.greska, osvjezi: () => { partneri.osvjezi(); postavke.osvjezi(); artikli.osvjezi(); uzor.osvjezi(); },
  };
  if (x.tvrtka.razina !== "knjizi") return <p className="mut">{tr("U ovoj tvrtki imate pravo samo na pregled.")}</p>;
  const naslov = nacin === "ispravak" ? tr`Ispravak računa ${uzor.podaci?.oznaka ?? ""}` : smjer === "izlazni" ? tr("Novi račun") : tr("Račun dobavljača");
  return (
    <>
      {!pocetno && <h1 className="razmak">{naslov}</h1>}
      <Ucitano p={sve}>{({ postavke: p, ...d }) => !p ? <p className="mut">{tr("Prije prvog računa")} <a href={`#/klijenti/${x.tvrtka.id}`}>{tr("ispunite podatke tvrtke")}</a>.</p>
        : <Obrazac key={dio} x={x} smjer={smjer} p={p} {...d} uzor={uzor.podaci} pocetno={pocetno} ispravak={nacin === "ispravak"} noviPartner={partneri.osvjezi}
            spremi={async (n) => { const r = await posalji<{ id: string }>(`${x.api}/racuni/${smjer}`, { ...n, dokumentId }); x.osvjezi(); if (gotovo) await gotovo(); else zamijeni(`#/t/${x.tvrtka.id}/${smjer}/${r.id}`); }} />}</Ucitano>
    </>
  );
}

interface Red { naziv: string; jm: string; kolicina: string; cijena: string; popust: string; pdv: VrstaPdv; razlog: string; kpd: string; konto: string; osnovica: string; pdvIznos: string; stopa: Stopa; odbitakPosto: string; artiklId?: string; pnp: boolean; povratnih: string }

function izUzora(s: StavkaIzlaznog | StavkaUlaznog, m: 1 | -1): Partial<Red> {
  return jeUlazna(s)
    ? { naziv: s.opis, konto: s.konto, osnovica: ispisi(m * s.osnovica), pdv: s.pdv, pdvIznos: ispisi(m * s.pdvIznos), stopa: s.stopa ?? 25, odbitakPosto: String(s.odbitakPosto) }
    : { ...s, kolicina: ispisi(m * s.kolicina, 3, 0), cijena: ispisi(s.cijena, 4), popust: s.popust ? ispisi(s.popust, 2, 0) : "", razlog: s.razlog ?? "", kpd: s.kpd ?? "", konto: s.konto ?? "", pnp: !!s.pnp, povratnih: broj_(s.povratnih, 0) };
}

const broj_ = (n: number | undefined, d?: number, najmanje?: number) => (n === undefined ? "" : ispisi(n, d, najmanje));
const izPocetnog = (s: Partial<StavkaIzlaznog & StavkaUlaznog>): Partial<Red> => Object.fromEntries(Object.entries({
  naziv: s.naziv ?? s.opis, jm: s.jm, kolicina: broj_(s.kolicina, 3, 0), cijena: broj_(s.cijena, 4), popust: broj_(s.popust, 2, 0), pdv: s.pdv, razlog: s.razlog, kpd: s.kpd, konto: s.konto, osnovica: broj_(s.osnovica), pdvIznos: broj_(s.pdvIznos), stopa: s.stopa,
  pnp: s.pnp, povratnih: broj_(s.povratnih, 0), odbitakPosto: s.odbitakPosto === undefined ? undefined : String(s.odbitakPosto), artiklId: s.artiklId,
}).filter(([, v]) => v !== undefined));

function Obrazac({ x, smjer, p, partneri, artikli, uzor, pocetno: pr, ispravak, noviPartner, spremi }: X & {
  smjer: Smjer; p: Postavke; partneri: Partner[]; artikli: Artikl[]; uzor: Racun | undefined; pocetno?: PocetniRacun; ispravak: boolean; noviPartner: () => void; spremi: (n: NoviIzlazni | NoviUlazni) => Promise<void>;
}) {
  const izlazni = smjer === "izlazni", s = useSlanje(), certifikat = useCertifikat(x, izlazni).podaci, posrednici = usePosrednik(x, izlazni).podaci, [nacin, placa] = useState<NacinPlacanja>(pr?.nacinPlacanja ?? uzor?.sadrzaj.nacinPlacanja ?? "T");
  const prazan = (): Red => ({ naziv: "", jm: "kom", kolicina: "1", cijena: "", popust: "", pdv: p.uSustavuPdv ? "25" : izlazni ? "izvan" : "25", razlog: "", kpd: "", konto: "", osnovica: "", pdvIznos: "", stopa: 25, odbitakPosto: p.uSustavuPdv ? "100" : "0", pnp: false, povratnih: "" });
  const [z, promijeniZ] = useState({
    partnerId: uzor?.partnerId ?? "", oznaka: "", datum: danas(), datumKnjizenja: danas(), datumPdv: "", poNaplati: false, datumIsporuke: "", dospijece: plusDana(danas(), p.rokPlacanja), napomena: izlazni && !ispravak ? p.napomena ?? "" : "", narudzba: ispravak ? uzor?.sadrzaj.narudzba ?? "" : "", ugovor: uzor?.sadrzaj.ugovor ?? "",
    ...(pr && {
      partnerId: pr.partnerId ?? "", oznaka: pr.oznaka ?? "", datum: pr.datum ?? "", datumKnjizenja: pr.datumKnjizenja ?? "", datumPdv: pr.datumPdv ?? "", poNaplati: pr.poNaplati ?? false, datumIsporuke: pr.datumIsporuke ?? "", dospijece: pr.dospijece ?? "",
      napomena: pr.napomena ?? "", narudzba: pr.narudzba ?? "", ugovor: pr.ugovor ?? "",
    }),
  });
  const [redovi, postavi] = useState<Red[]>(() => pr?.stavke?.length ? pr.stavke.map((y) => ({ ...prazan(), ...izPocetnog(y) })) : uzor ? uzor.sadrzaj.stavke.map((y) => ({ ...prazan(), ...izUzora(y, ispravak ? -1 : 1), ...(uzor.predujam && { cijena: ispisi(ispravak ? preostalo(uzor) : uzor.iznos) }) })) : [prazan()]);
  const [predujam, zaPredujam] = useState(izlazni && !!(pr ? pr.predujam : uzor?.predujam)), otvoreni = usePodaci<OtvoreniPredujam[]>(izlazni && !ispravak ? `${x.api}/racuni/predujmovi` : null).podaci ?? [];
  const [upisano, upisi] = useState<Record<string, string | null>>({});
  const [dodaje, otvori] = useState(!!pr?.noviPartner);
  const kupac = partneri.find((y) => y.id === z.partnerId), eracun = izlazni && !!kupac && kanalRacuna(kupac, nacin) === "eracun";
  const zaglavlje = (d: Partial<typeof z>) => promijeniZ({ ...z, ...d });
  const partner = (id: string) => zaglavlje({ partnerId: id, dospijece: plusDana(z.datum, partneri.find((y) => y.id === id)?.rokPlacanja ?? p.rokPlacanja) });
  const promijeni = (i: number, d: Partial<Red>) => postavi((r) => r.map((y, j) => {
    if (j !== i) return y;
    const n = { ...y, ...d };
    if (!izlazni && ("osnovica" in d || "pdv" in d)) {
      const o = procitaj(n.osnovica, 2, true), v = VRSTE_PDV[n.pdv];
      n.pdvIznos = o && v.stopa ? ispisi(omjer(o, v.stopa, 100)) : "";
    }
    return n;
  }));
  const pristojbe = (ispravak && uzor?.sadrzaj.izdavatelj) || p;
  const cjenik = izlazni && !predujam ? artikli.filter((a) => a.aktivan).map((a) => ({ id: a.id, vrijednost: a.naziv, opis: ispisi(a.cijena, 4) })) : [];
  const izCjenika = (n: number, id: string) => { const a = artikli.find((y) => y.id === id)!; promijeni(n, { naziv: a.naziv, jm: a.jm, cijena: ispisi(a.cijena, 4), pdv: vrste.some((v) => v.id === a.pdv) ? a.pdv : redovi[n]!.pdv, kpd: a.kpd ?? "", konto: a.konto ?? "", artiklId: a.id, pnp: !!a.pnp && !!pristojbe.porezNaPotrosnju, povratnih: pristojbe.povratnaNaknada ? broj_(a.povratnih, 0) : "" }); };
  const vrste = (Object.keys(VRSTE_PDV) as VrstaPdv[]).filter((v) => {
    const { smjer: sm, obrnuto } = VRSTE_PDV[v];
    return izlazni ? (p.uSustavuPdv ? sm !== "ulazni" && v !== "izvan" && !(predujam && v === "eu-dobra") : v === "izvan") : sm !== "izlazni" && (p.uSustavuPdv || !obrnuto);
  }).map((v) => ({ id: v, naziv: tr(VRSTE_PDV[v].naziv) }));

  const b = (t: string, decimala = 2) => procitaj(t, decimala, true) ?? NaN;
  const uStavku = (r: Red): StavkaIzlaznog | StavkaUlaznog => predujam
    ? { naziv: r.naziv, jm: r.jm, kolicina: ispravak ? -1000 : 1000, cijena: b(r.cijena) * 100, pdv: r.pdv, razlog: r.razlog || undefined, kpd: r.kpd || undefined }
    : izlazni
    ? { naziv: r.naziv, jm: r.jm, kolicina: b(r.kolicina, 3), cijena: b(r.cijena, 4), popust: b(r.popust) || undefined, pdv: r.pdv, razlog: r.razlog || undefined, kpd: r.kpd || undefined, konto: r.konto || undefined, artiklId: r.artiklId, pnp: r.pnp || undefined, povratnih: b(r.povratnih, 0) || (r.povratnih.trim() ? NaN : undefined) }
    : { opis: r.naziv, konto: r.konto, osnovica: b(r.osnovica), pdv: r.pdv, pdvIznos: b(r.pdvIznos), stopa: VRSTE_PDV[r.pdv].obrnuto ? r.stopa : undefined, odbitakPosto: b(r.odbitakPosto, 0) };
  const vidljivi = predujam ? redovi.slice(0, 1) : redovi, stavke = vidljivi.map(uStavku);
  const krivi = stavke.some((y) => Object.values(y).some((v) => typeof v === "number" && Number.isNaN(v)));
  const i = krivi ? null : izlazni ? izracunajRacun({ stavke: stavke as StavkaIzlaznog[], predujam }, pristojbe, ispravak ? uzor : undefined) : izracunajUlazni(stavke as StavkaUlaznog[]);
  let ostaje = i?.iznos ?? 0;
  const predujmovi = predujam ? [] : otvoreni.filter((y) => y.partnerId === z.partnerId).map((y) => {
    const dan = pr?.predujmovi?.find((u) => u.racunId === y.id), tekst = y.id in upisano ? upisano[y.id]! : pr?.predujmovi && !dan ? null : dan?.iznos !== undefined ? ispisi(dan.iznos) : undefined;
    const najvise = Math.max(0, Math.min(y.preostalo, ostaje)), iznos = tekst === null ? 0 : tekst === undefined ? najvise : procitaj(tekst, 2);
    ostaje -= iznos ?? 0;
    return { ...y, iznos, tekst: tekst ?? ispisi(najvise), koristi: tekst !== null, krivo: iznos === null || iznos > najvise };
  });
  const smeta = !z.partnerId ? (izlazni ? tr("Odaberite kupca.") : tr("Odaberite dobavljača.")) : krivi ? tr("Brojeve upišite kao 1.234,56.") : vidljivi.some((r) => !r.naziv.trim()) ? tr("Svaka stavka mora imati naziv.")
    : !izlazni && redovi.some((r) => !r.konto) ? tr("Odaberite konto za svaku stavku.") : !i?.iznos ? tr("Upišite iznos.") : predujmovi.some((y) => y.krivo) ? tr("Predujam ne može biti veći od računa ni od onoga što je od njega ostalo.") : null;
  const od = x.stanje.zakljucenoDo ? sutra(x.stanje.zakljucenoDo) : undefined;
  const broj = (r: Red, n: number, k: "kolicina" | "cijena" | "popust" | "povratnih" | "osnovica" | "pdvIznos" | "odbitakPosto", naziv: string, decimala = 2) => (
    <Polje naziv={naziv} inputMode="decimal" className="desno" value={r[k]} required={!i?.iznos && (k === "kolicina" || k === "cijena" || k === "osnovica")} aria-invalid={procitaj(r[k], decimala, true) === null} onChange={(e) => promijeni(n, { [k]: e.target.value })} />);

  return (
    <form className="stackv" onSubmit={(e) => {
      e.preventDefault();
      s.salji(async () => {
        if (smeta) throw new Error(smeta);
        const zajednicko = { partnerId: z.partnerId, datum: z.datum, dospijece: z.dospijece, napomena: z.napomena || undefined, ispravlja: ispravak ? uzor!.id : pr?.ispravlja };
        await spremi(izlazni ? { ...zajednicko, datumIsporuke: z.datumIsporuke || undefined, nacinPlacanja: nacin, narudzba: z.narudzba || undefined, ugovor: z.ugovor || undefined, predujam: predujam || undefined, predujmovi: predujmovi.some((y) => y.iznos) ? predujmovi.filter((y) => y.iznos).map((y) => ({ racunId: y.id, iznos: y.iznos! })) : undefined, stavke: stavke as StavkaIzlaznog[] } : { ...zajednicko, oznaka: z.oznaka, datumKnjizenja: z.datumKnjizenja, datumPdv: z.datumPdv || undefined, poNaplati: z.poNaplati || undefined, stavke: stavke as StavkaUlaznog[] });
      });
    }}>
      {ispravak && predujam ? <p className="mut">{tr("Poništava se cijeli predujam. Ako vraćate samo dio, smanjite iznos.")}</p> : ispravak && <p className="mut">{tr("Iznosi su s minusom i poništavaju cijeli račun. Za djelomičan ispravak smanjite ih ili uklonite stavke.")}</p>}
      <div className="act">
        <div className="siroko">{ispravak ? <Polje naziv={tr("Partner")} value={uzor!.partner} disabled />
          : <Izbor obavezno naziv={izlazni ? tr("Kupac") : tr("Dobavljač")} vrijednost={z.partnerId} promijeni={partner} mogucnosti={partneri.map((y) => ({ id: y.id, naziv: y.oib ? `${y.naziv}, ${y.oib}` : y.naziv }))} />}</div>
        {!ispravak && <Radnja ikona="nova" naziv={tr("Novi partner")} className="dolje" aria-expanded={dodaje} onClick={() => otvori(!dodaje)} />}
      </div>
      {dodaje && <PartnerObrazac x={x} uObrascu pocetno={pr?.noviPartner} zatvori={() => otvori(false)} spremljeno={(id) => { noviPartner(); zaglavlje({ partnerId: id }); otvori(false); }} />}
      <div className="cetiri">
        {izlazni && !ispravak && <Izbor naziv={tr("Vrsta računa")} vrijednost={predujam ? "predujam" : "racun"} promijeni={(v) => zaPredujam(v === "predujam")} mogucnosti={[{ id: "racun", naziv: tr("Račun") }, { id: "predujam", naziv: tr("Račun za predujam") }]} />}
        {!izlazni && <Polje naziv={tr("Broj računa dobavljača")} value={z.oznaka} maxLength={100} onChange={(e) => zaglavlje({ oznaka: e.target.value })} required />}
        <Polje naziv={tr("Datum računa")} type="date" value={z.datum} min={izlazni ? od : undefined} onChange={(e) => e.target.value && zaglavlje({ datum: e.target.value, dospijece: plusDana(e.target.value, partneri.find((y) => y.id === z.partnerId)?.rokPlacanja ?? p.rokPlacanja) })} required />
        {izlazni ? !(predujam && ispravak) && <Polje naziv={predujam ? tr("Datum uplate, ako je drugi") : tr("Datum isporuke, ako je drugi")} type="date" value={z.datumIsporuke} onChange={(e) => zaglavlje({ datumIsporuke: e.target.value })} />
          : <Polje naziv={tr("Datum knjiženja")} type="date" value={z.datumKnjizenja} min={od && od > z.datum ? od : z.datum} onChange={(e) => zaglavlje({ datumKnjizenja: e.target.value })} required />}
        {!predujam && <Polje naziv={tr("Dospijeće")} type="date" value={z.dospijece} min={z.datum} onChange={(e) => zaglavlje({ dospijece: e.target.value })} required />}
        {izlazni && <Izbor naziv={tr("Način plaćanja")} vrijednost={nacin} promijeni={(v) => placa(v as NacinPlacanja)} mogucnosti={Object.entries(NACINI_PLACANJA).map(([id, n]) => ({ id, naziv: tr(n) }))} />}
        {eracun && <><Polje naziv={tr("Broj narudžbe, ako ga kupac traži")} value={z.narudzba} maxLength={100} onChange={(e) => zaglavlje({ narudzba: e.target.value })} /><Polje naziv={tr("Broj ugovora, ako ga kupac traži")} value={z.ugovor} maxLength={100} onChange={(e) => zaglavlje({ ugovor: e.target.value })} /></>}
        {!izlazni && p.uSustavuPdv && <Polje naziv={tr("Datum za PDV, ako je drugi")} type="date" value={z.datumPdv} onChange={(e) => zaglavlje({ datumPdv: e.target.value })} />}
      </div>
      {!izlazni && p.uSustavuPdv && !p.poNaplati && !ispravak && <label className="kvacica"><input type="checkbox" checked={z.poNaplati} onChange={(e) => zaglavlje({ poNaplati: e.target.checked })} /> {tr("Na računu piše „obračun prema naplaćenim naknadama”")}</label>}
      {predujam && !ispravak && <p className="mut">{tr("Ako isporučujete i izdajete račun prije nego što za isto razdoblje predate prijavu PDV-a, račun za predujam ne treba.")}</p>}
      {!predujam && <h2>{tr("Stavke")}</h2>}
      {vidljivi.map((r, n) => (
        <fieldset key={n} className="stavka">
          <legend className="skriveno">{n + 1}{tr(". stavka")}</legend>
          <div className="glavno">
            <Upis naziv={predujam ? tr("Za što je predujam") : izlazni ? tr("Naziv robe ili usluge") : tr("Opis")} izvor={`${x.api}/prijedlozi/${izlazni ? "opis-izlaznog" : "opis-ulaznog"}`} ponuda={cjenik} value={r.naziv} maxLength={500} onChange={(e) => promijeni(n, { naziv: e.target.value })} required
              odabrano={(y) => { if ("id" in y) izCjenika(n, y.id); else if (!izlazni && !r.konto && x.konta.some((k) => k.broj === y.opis)) promijeni(n, { konto: y.opis }); }} />
            {izlazni && !predujam && artikli.some((a) => a.aktivan) && <Izbor naziv={tr("Iz cjenika")} vrijednost="" mogucnosti={artikli.filter((a) => a.aktivan).map((a) => ({ id: a.id, naziv: `${a.naziv}, ${ispisi(a.cijena, 4)}` }))}
              promijeni={(id) => izCjenika(n, id)} />}
            {!izlazni && <Izbor obavezno naziv={tr("Konto troška ili imovine")} vrijednost={r.konto} mogucnosti={uIzbor(x.konta)} promijeni={(konto) => promijeni(n, { konto })} />}
          </div>
          <div className="sitno">
            {predujam ? broj(r, n, "cijena", ispravak ? tr("Iznos umanjenja s PDV-om") : tr("Primljeni iznos s PDV-om")) : izlazni ? <>
              {broj(r, n, "kolicina", tr("Količina"), 3)}
              <Upis naziv={tr("Jedinica")} izvor={`${x.api}/prijedlozi/jedinica`} value={r.jm} maxLength={20} onChange={(e) => promijeni(n, { jm: e.target.value })} required />
              {broj(r, n, "cijena", tr("Cijena bez PDV-a"), 4)}
              {broj(r, n, "popust", tr("Popust, %"))}
            </> : broj(r, n, "osnovica", tr("Osnovica"))}
            <Izbor naziv={tr("PDV")} vrijednost={r.pdv} mogucnosti={vrste} promijeni={(v) => promijeni(n, { pdv: v as VrstaPdv })} />
            {izlazni && (!predujam || ispravak) && <Kpd x={x} stavka={r.naziv} vrijednost={r.kpd} promijeni={(kpd) => promijeni(n, { kpd })} />}
            {izlazni && VRSTE_PDV[r.pdv].uzOdredbu && <Upis naziv={tr("Odredba zakona")} izvor={`${x.api}/prijedlozi/odredba`} value={r.razlog} placeholder={tr("čl. 39. st. 1.")} onChange={(e) => promijeni(n, { razlog: e.target.value })} required />}
            {!izlazni && (VRSTE_PDV[r.pdv].obrnuto
              ? <Izbor naziv={tr("Stopa za obračun")} vrijednost={String(r.stopa)} mogucnosti={STOPE.map((y) => ({ id: String(y), naziv: `${y} %` }))} promijeni={(v) => promijeni(n, { stopa: Number(v) as Stopa })} />
              : VRSTE_PDV[r.pdv].stopa > 0 && broj(r, n, "pdvIznos", tr("PDV na računu")))}
            {!izlazni && p.uSustavuPdv && (VRSTE_PDV[r.pdv].obrnuto || VRSTE_PDV[r.pdv].stopa > 0) && broj(r, n, "odbitakPosto", tr("Odbija se, %"), 0)}
            {izlazni && !predujam && !!pristojbe.povratnaNaknada && broj(r, n, "povratnih", tr("Povratnih boca po jedinici"), 0)}
            {izlazni && !predujam && !!pristojbe.porezNaPotrosnju && <label className="kvacica"><input type="checkbox" checked={r.pnp} onChange={(e) => promijeni(n, { pnp: e.target.checked })} /> {tr("Porez na potrošnju")}</label>}
            {vidljivi.length > 1 && <Radnja ikona="prekini" naziv={tr("Ukloni stavku")} className="dolje krajnji" onClick={() => postavi(redovi.filter((_, j) => j !== n))} />}
          </div>
        </fieldset>))}
      {!predujam && <Radnja ikona="nova" className="blago" naziv={tr("Dodaj stavku")} onClick={() => postavi([...redovi, prazan()])} />}
      {predujmovi.length > 0 && <section><h2>{tr("Plaćeno predujmom")}</h2>
        <ul className="redovi">{predujmovi.map((y) => (
          <li key={y.id}><label className="kvacica"><input type="checkbox" checked={y.koristi} onChange={(e) => { const { [y.id]: _, ...ostali } = upisano; upisi(e.target.checked && !pr?.predujmovi ? ostali : { ...upisano, [y.id]: e.target.checked ? ispisi(y.preostalo) : null }); }} />
            <span>{y.opis}<small>{tr`Račun ${y.oznaka} od ${datum(y.datum)}, preostalo ${ispisi(y.preostalo)}`}</small></span></label>
            {y.koristi && <input className="desno uski" inputMode="decimal" aria-label={tr`Iznos iz predujma ${y.oznaka}`} aria-invalid={y.krivo} value={y.tekst} onChange={(e) => upisi({ ...upisano, [y.id]: e.target.value })} />}</li>))}</ul>
        <p className="mut razmak-gore">{tr("Stavke upišite za cijelu isporuku. Aldo sam stornira račun za predujam i umanji iznos za plaćanje.")}</p></section>}
      <label><span className="naslov">{tr("Napomena")}</span><textarea rows={2} maxLength={2000} value={z.napomena} onChange={(e) => zaglavlje({ napomena: e.target.value })} /></label>
      {i && <Zbroj i={i} predujmovi={predujmovi.flatMap((y) => (y.iznos ? { ...y, iznos: y.iznos } : []))} />}
      {izlazni && <PrijeIzdavanja partner={kupac} nacin={nacin} certifikat={certifikat} posrednici={posrednici} />}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{izlazni ? tr("Izdaj i proknjiži") : tr("Proknjiži")}</button>{smeta && <span className="mut">{smeta}</span>}
        {izlazni && !smeta && <span className="mut">{tr("Izdani račun više se ne mijenja, nego ispravlja novim.")}</span>}</div>
    </form>
  );
}
