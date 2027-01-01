import { Fragment, type ReactNode, useEffect, useMemo, useState } from "react";
import { JEZICI, type Korisnik, type Pokretanje, type Tvrtka } from "../../src/ured.ts";
import type { Stanje } from "../../src/knjige.ts";
import { naOdjavu, naSlanje, posalji, usePodaci } from "./api.ts";
import { Grupa } from "./Grupa.tsx";
import { Novosti } from "./Novosti.tsx";
import type { Novost } from "../../src/novosti.ts";
import { Izbor } from "./Izbor.tsx";
import { MODULI, type Modul, moduliZa, SVI_MODULI } from "../../src/moduli.ts";
import { Ja } from "./MojaSlika.tsx";
import { Greska, Ikona, type ImeIkone, ImeKlijenta, Ucitano } from "./dijelovi.tsx";
import { uOdabirKlijenta } from "./OdabirTvrtki.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { type Odrediste, Precaci } from "./Precaci.tsx";
import { slovoEkrana } from "./slova.ts";
import { BETA, Logo, OAplikaciji, type Ocjena, Podnozje, Slogan } from "./OAplikaciji.tsx";
import { Korisnici, Klijenti, PostavkeKlijenta } from "./Ured.tsx";
import { jezikStranice, odaberi, prikaz, primijeni } from "./prikaz.ts";
import { Obnova, Postavljanje, Prijava } from "./Prijava.tsx";
import { Proba, type StanjeProbe } from "./Proba.tsx";
import { Alati, type ImeAlata, Ploca } from "./Traka.tsx";
import { ekrani, Prikaz, ucitajOstale } from "./lijeno.tsx";
import { tr } from "./jezik.ts";
import { Slijed } from "./Red.tsx";
import { mjesta, stigni, usePamti, zamijeni } from "./povratak.ts";
import { type Dio, Putanja } from "./Putanja.tsx";

const { IzvrsenjePlana, OznakeProracuna, Plan, Raspored } = ekrani(() => import("./Proracun.tsx"));
const { BrutoBilanca, EkranTemeljnice, GlavnaKnjiga, Kartica, NovaTemeljnica, Temeljnice, Zakljucak } = ekrani(() => import("./Financijsko.tsx"));
const { EkranDopune } = ekrani(() => import("./Dopuna.tsx"));
const { EkranIzmjene } = ekrani(() => import("./Izmjena.tsx"));
const { KontniPlan } = ekrani(() => import("./KontniPlan.tsx"));
const { Cjenik, OtvoreneStavke, Partneri, PodaciTvrtke } = ekrani(() => import("./Partneri.tsx"));
const { Amortizacija, EkranSredstva, Imovina } = ekrani(() => import("./Imovina.tsx"));
const { GodisnjiIzvjestaj, PorezNaDobit } = ekrani(() => import("./Izvjestaji.tsx"));
const { GodinaRgfija, Rgfi } = ekrani(() => import("./Rgfi.tsx"));
const { NoviPrijenos } = ekrani(() => import("./NoviPrijenos.tsx"));
const { Prijenos } = ekrani(() => import("./Prijenos.tsx"));
const { EkranRobnog, KarticaRobe, NoviRobniDokument, RobniDokumenti, Skladista, StanjeZaliha } = ekrani(() => import("./Roba.tsx"));
const { JoppdKapitalnih, KapitalniDobici, Osoba, Poslovi } = ekrani(() => import("./Ulaganja.tsx"));
const { Savjetnik } = ekrani(() => import("./Savjetnik.tsx"));
const { JoppdPrimitaka, Platforme, Primici: Dividende } = ekrani(() => import("./Primici.tsx"));
const { KategorijeBudzeta, MjesecniPregled, PrihodiTroskovi } = ekrani(() => import("./Budzet.tsx"));
const { Arhiv } = ekrani(() => import("./Arhiv.tsx"));
const { NetoImovina } = ekrani(() => import("./NetoImovina.tsx"));
const { EkranUgovora, Najmovi, Nekretnine, PregledNajma, TuristickiNajam } = ekrani(() => import("./Najam.tsx"));
const { GodisnjiPorez, Primici } = ekrani(() => import("./Dohodak.tsx"));
const { Odsutnosti, RadnoVrijeme, VrijemeRadnika } = ekrani(() => import("./Kadrovska.tsx"));
const { EkranIsplate, Isplate, NovaIsplata, PostavkeIsplata } = ekrani(() => import("./Isplate.tsx"));
const { VanjskaPlaca } = ekrani(() => import("./VanjskePlace.tsx"));
const { EkranJoppd, EkranPlace, IsplatneListe, Place, PostavkePlace } = ekrani(() => import("./Place.tsx"));
const { EkranPutnog, PostavkePutnihNaloga, PutniNalozi, UnosNaloga } = ekrani(() => import("./Putni.tsx"));
const { EkranRacuna, NoviRacun, Racuni } = ekrani(() => import("./Racuni.tsx"));
const { MjesecPotrosnje, Potrosnja } = ekrani(() => import("./Potrosnja.tsx"));
const { Pdv, PrijavaPdv } = ekrani(() => import("./Pdv.tsx"));
const { Blagajna, EkranIzvoda, EkranNaloga, Izvodi, NoviNalog } = ekrani(() => import("./Novac.tsx"));
const { Povezivanje } = ekrani(() => import("./Povezivanje.tsx"));
const { Sigurnost } = ekrani(() => import("./Sigurnost.tsx"));
const { Povijest } = ekrani(() => import("./Povijest.tsx"));
const { Razgovor } = ekrani(() => import("./Razgovor.tsx"));
const { Dokumenti } = ekrani(() => import("./Dokumenti.tsx"));
const { EkranPaketa, Paketi } = ekrani(() => import("./Provjera.tsx"));
const { EkranOsobe, Osobe } = ekrani(() => import("./Osobe.tsx"));
const { default: Upute } = ekrani(() => import("./Upute.tsx"));

const put = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);

function usePut(): string[] {
  const [p, postavi] = useState(put);
  useEffect(() => {
    const f = () => { stigni(); postavi(put()); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return p;
}

const Prekidac = ({ naziv, ukljucen, promijeni, children }: { naziv: string; ukljucen: boolean; promijeni: () => void; children: [ReactNode, ReactNode] }) => (
  <button type="button" role="switch" className="prekidac" aria-label={naziv} aria-checked={ukljucen} onClick={promijeni}><span>{children[0]}</span><span>{children[1]}</span></button>);

const tamnoRacunalo = matchMedia("(prefers-color-scheme: dark)");
function Izgled({ prijavljen = false, children }: { prijavljen?: boolean; children?: ReactNode }) {
  const [odabran, postavi] = useState(prikaz.izgled ?? "sustav"), [racunalo, prati] = useState(tamnoRacunalo.matches);
  useEffect(() => {
    const f = () => prati(tamnoRacunalo.matches);
    tamnoRacunalo.addEventListener("change", f);
    return () => tamnoRacunalo.removeEventListener("change", f);
  }, []);
  const tamno = odabran === "sustav" ? racunalo : odabran === "tamni", engleski = prikaz.jezik === "en";
  const promijeniIzgled = () => { const i = tamno ? "svijetli" : "tamni"; postavi(i); void odaberi({ izgled: i }, prijavljen).catch(() => {}); };
  const promijeniJezik = () => void odaberi({ jezik: engleski ? "hr" : "en" }, prijavljen).catch(() => {}).then(() => location.reload());
  return (
    <div className="prikaz" role="group" aria-label={tr("Izgled i jezik")}>
      <Prekidac naziv={tr("Tamni izgled")} ukljucen={tamno} promijeni={promijeniIzgled}><Ikona ime="svijetli" /><Ikona ime="tamni" /></Prekidac>
      <Prekidac naziv={JEZICI.en} ukljucen={engleski} promijeni={promijeniJezik}>{"HR"}{"EN"}</Prekidac>
      {children}
    </div>
  );
}

export function Aplikacija() {
  const p = usePut();
  const s = usePodaci<{ korisnik: Korisnik | null; postavljanje: boolean; izvornost: Ocjena; pokretanje: Pokretanje; proba?: StanjeProbe }>("/sjednica");
  useEffect(() => naOdjavu(s.osvjezi), [s.osvjezi]);
  const svoj = s.podaci?.korisnik?.prikaz;
  useMemo(() => svoj && primijeni(svoj), [svoj]);
  useEffect(() => { if (jezikStranice() !== (prikaz.jezik ?? "hr")) location.reload(); }, [svoj]);
  if (s.podaci?.korisnik && p[0] !== "obnova") return <Ljuska korisnik={s.podaci.korisnik} put={p} izvornost={s.podaci.izvornost} proba={s.podaci.proba} osvjeziPrijavu={s.osvjezi} />;
  return (
    <main className="ulaz">
      <div className="kartica">
        <div className="zaglavlje"><Logo /><Slogan /></div>
        {s.greska ? <Greska>{s.greska}</Greska> : s.podaci && (s.podaci.postavljanje
          ? <Postavljanje kod={p[0] === "postavljanje" ? p[1] ?? "" : ""} gotovo={s.osvjezi} />
          : p[0] === "obnova" ? <Obnova kod={p[1] ?? ""} gotovo={s.osvjezi} />
          : <Prijava pokretanje={s.podaci.pokretanje} gotovo={s.osvjezi} />)}
      </div>
      <Izgled />
      <Podnozje izvornost={s.podaci?.izvornost} />
    </main>
  );
}

const EKRANI: Record<Modul, [ImeIkone, string][]> = {
  proracun: [["izvrsenje", tr("Izvršenje plana")], ["raspored", tr("Raspored")], ["plan", tr("Financijski plan")], ["oznake", tr("Izvori i aktivnosti")]],
  fakturiranje: [["izlazni", tr("Izdani računi")], ["cjenik", tr("Cjenik")], ["potrosnja", tr("Porez na potrošnju")]],
  partneri: [["ulazni", tr("Ulazni računi")], ["otvorene", tr("Otvorene stavke")], ["partneri", tr("Partneri")]],
  roba: [["zalihe", tr("Zalihe")], ["skladiste", tr("Skladište")]],
  novac: [["izvodi", tr("Izvodi")], ["blagajna", tr("Blagajna")]],
  kadrovska: [["osobe", tr("Osobe")], ["odsutnosti", tr("Odsutnosti")], ["vrijeme", tr("Radno vrijeme")]],
  putni: [["putni", tr("Putni nalozi")]],
  place: [["place", tr("Obračun plaće")], ["isplate", tr("Dobit i honorari")], ["osobe", tr("Osobe")]],
  porezi: [["pdv", tr("PDV")]],
  imovina: [["imovina", tr("Dugotrajna imovina")]],
  financijsko: [["glavna-knjiga", tr("Glavna knjiga")], ["kartica", tr("Kartica konta")], ["temeljnice", tr("Temeljnice")], ["nova", tr("Nova temeljnica")], ["prijenos", tr("Prijenos")], ["konta", tr("Kontni plan")], ["zakljucak", tr("Zaključak")], ["bilanca", tr("Bruto bilanca")], ["godisnja-bilanca", tr("Bilanca")], ["rdg", tr("Račun dobiti i gubitka")], ["porez-na-dobit", tr("Porez na dobit")], ["rgfi", tr("RGFI")]],
  budzet: [["budzet", tr("Mjesečni pregled")], ["promet", tr("Prihodi i troškovi")]],
  netoImovina: [["pregled-imovine", tr("Pregled imovine")]],
  arhiv: [["arhiv", tr("Osobni arhiv")]],
  ulaganja: [["dobici", tr("Kapitalni dobici")], ["savjetnik", tr("Porezni savjetnik")], ["poslovi", tr("Kupnje i prodaje")], ["dividende", tr("Dividende i kamate")], ["platforme", tr("Izvodi platformi")]],
  najam: [["najam", tr("Pregled najma")], ["najmovi", tr("Ugovori o najmu")], ["turizam", tr("Turistički najam")], ["nekretnine", tr("Nekretnine")]],
  dohodak: [["godisnji-porez", tr("Godišnji porez")], ["primici", tr("Primici i olakšice")]],
};
const IZ_POPISA: Record<string, string> = { nova: "temeljnice", dopuna: "provjera", izmjena: "provjera" };
const NAKON_CRTE = "bilanca";
const SAMO_PODUZETNICI = new Set(["godisnja-bilanca", "rdg", "porez-na-dobit", "rgfi"]);
const IKONA_MODULA: Record<Modul, ImeIkone> = { proracun: "plan", fakturiranje: "izlazni", partneri: "partneri", roba: "zalihe", novac: "izvodi", kadrovska: "osobe", putni: "putni", place: "place", porezi: "pdv", imovina: "imovina", financijsko: "bilanca", ulaganja: "dobici", najam: "najam", dohodak: "godisnji-porez", budzet: "budzet", netoImovina: "pregled-imovine", arhiv: "arhiv" };
const ekraniModula = (t: Tvrtka, s: Stanje | undefined) => moduliZa(t.vrsta).filter((m) => !t.nedostupni.includes(m))
  .map((m) => [m, EKRANI[m].filter(([e]) => (t.vrsta !== "proracunski" || !SAMO_PODUZETNICI.has(e)) && (e !== "nova" || t.razina === "knjizi") && (e !== "prijenos" || !!s?.preneseno) && (e !== "potrosnja" || !!s?.potrosnja) && !(m === "place" && e === "osobe" && !t.nedostupni.includes("kadrovska")) && !(m === "dohodak" && e === "osoba" && !t.nedostupni.includes("ulaganja")))] as const);
const moduliEkrana = (ekran: string) => SVI_MODULI.filter((m) => EKRANI[m].some(([e]) => e === ekran));

function putDoEkrana(t: string, ekran: string, dio: string | undefined, modul: { naziv: string; ekrani: [ImeIkone, string][] } | undefined): Dio[] {
  const [prvi, drugi] = (dio ?? "").split(":");
  if (ekran === "nova" && prvi === "ispravak") return putDoEkrana(t, "temeljnice", drugi, modul);
  const svoj = `${t}/${ekran}`;
  if (ekran === "dopuna" || ekran === "izmjena") return [{ naziv: tr("Provjera"), put: `${t}/provjera` }];
  if (!modul) return [{ naziv: { razgovor: tr("Razgovor"), provjera: tr("Provjera"), dokumenti: tr("Dokumenti"), povijest: tr("Povijest"), osobe: tr("Osobe") }[ekran] ?? EKRANI.financijsko.concat(EKRANI.fakturiranje, EKRANI.partneri).find(([e]) => e === ekran)?.[1] ?? tr("Bruto bilanca"), put: svoj }];
  const jedini = modul.ekrani.length === 1, put = drugi && (ekran === "vrijeme" || ekran === "raspored") ? `${svoj}/${prvi}` : svoj;
  return [
    { naziv: modul.naziv, put: jedini ? put : `${t}/${modul.ekrani[0]![0]}` },
    ...(jedini ? [] : [{ naziv: modul.ekrani.find(([e]) => e === ekran)![1], put }]),
    ...(ekran === "place" && prvi === "listici" ? [{ naziv: tr("Obračun"), put: `${svoj}/${drugi}` }] : []),
  ];
}

const uzak = matchMedia("(max-width: 900px)");

function Ljuska({ korisnik, put, izvornost, proba, osvjeziPrijavu }: { korisnik: Korisnik; put: string[]; izvornost: Ocjena; proba: StanjeProbe | undefined; osvjeziPrijavu: () => void }) {
  const [otvoreno, otvori] = useState(!uzak.matches && localStorage.getItem("izbornik") !== "0");
  const [alat, otvoriAlat] = useState<ImeAlata | null>(null);
  const tvrtke = usePodaci<Tvrtka[]>("/tvrtke");
  const tvrtka = put[0] === "t" ? tvrtke.podaci?.find((t) => t.id === put[1]) : undefined;
  const provjera = usePodaci<Record<string, number>>("/na-provjeri");
  const novosti = usePodaci<Novost[]>(tvrtka ? `/tvrtke/${tvrtka.id}/novosti` : null, tvrtka?.id);
  const naPromjenu = () => { provjera.osvjezi(); novosti.osvjezi(); };
  const razgovor = usePodaci<string[]>("/razgovor");
  const stanje = usePodaci<Stanje>(tvrtka ? `/tvrtke/${tvrtka.id}/stanje` : null, tvrtka?.id);
  const moduli = tvrtka ? ekraniModula(tvrtka, stanje.podaci) : [];
  const pocetni = tvrtka && { tvrtka: "glavna-knjiga", pojedinac: "dobici", proracunski: "izvrsenje" }[tvrtka.vrsta];
  const ekran = tvrtka ? (put[2] === "radnici" || put[2] === "zaposlenici" ? "osobe" : put[2]) ?? (moduli.some(([, e]) => e.some(([y]) => y === pocetni)) ? pocetni! : moduli[0]?.[1][0]![0] ?? "dokumenti") : put[0] || "klijenti";
  const kljuc = put.join("/"), administracija = !tvrtka, staraAdresa = tvrtka && put[2] === "klijent" ? `#/klijenti/${tvrtka.id}/klijent` : tvrtka && (put[2] === "postavke" || put[2] === "osoba") ? `#/klijenti/${tvrtka.id}` : put[0] === "povijest" ? (korisnik.administrator ? "#/povezivanje" : "#/") : null;
  useEffect(() => { if (staraAdresa) zamijeni(staraAdresa); }, [staraAdresa]);
  const [zadnja, zapamti] = useState(""), otvorena = tvrtke.podaci?.find((t) => t.id === (tvrtka?.id ?? zadnja.split("/")[2]));
  useEffect(() => { if (tvrtka) zapamti(staraAdresa ? `#/t/${tvrtka.id}` : location.hash); }, [kljuc, tvrtka?.id]);
  useEffect(() => { if (uzak.matches) otvori(false); }, [kljuc]);
  useEffect(() => {
    if (!uzak.matches || !otvoreno) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && otvori(false);
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [otvoreno]);
  const prijedi = (id: string) => {
    const t = tvrtke.podaci!.find((y) => y.id === id)!, svi = moduliEkrana(ekran);
    if (!tvrtka && id === otvorena?.id) location.hash = zadnja;
    else if (id !== tvrtka?.id) location.hash = `#/t/${id}${put[2] && (svi.length ? svi.some((m) => moduliZa(t.vrsta).includes(m) && !t.nedostupni.includes(m)) : true) ? `/${ekran}` : ""}`;
  };
  const promijeni = () => { if (!uzak.matches) localStorage.setItem("izbornik", otvoreno ? "0" : "1"); otvori(!otvoreno); };
  useEffect(naPromjenu, [kljuc]);
  useEffect(() => naSlanje(() => { provjera.osvjezi(); novosti.osvjezi(); }), [provjera.osvjezi, novosti.osvjezi]);
  useEffect(() => () => mjesta.zaboravi(), []);
  useEffect(() => void ucitajOstale(), []);
  useEffect(() => { document.querySelector("#moduli [aria-current]")?.scrollIntoView({ block: "nearest" }); }, [ekran, tvrtka?.id, otvoreno]);
  const veza = (id: ImeIkone, naziv: string, h: string, broj = 0) => (
    <a key={id} href={h} aria-current={(IZ_POPISA[ekran] ?? ekran) === id ? "page" : undefined}><Ikona ime={id} /><span>{naziv}</span>{broj > 0 ? <b aria-label={tr`${broj} čeka`}>{broj}</b> : slovoEkrana(id) && <kbd aria-hidden="true">G {slovoEkrana(id)}</kbd>}</a>);

  const uTvrtki = otvorena && (administracija ? otvorena : tvrtka), ekrani: [string, string][] = !uTvrtki ? [] : [
    ["provjera", tr("Provjera")], ["dokumenti", tr("Dokumenti")], ["povijest", tr("Povijest")], ...(razgovor.podaci?.includes(uTvrtki.id) ? [["razgovor", tr("Razgovor")] as [string, string]] : []),
    ...ekraniModula(uTvrtki, stanje.podaci).flatMap(([, svoji]) => svoji.flatMap(([e, n]): [string, string][] =>
      (e === "izlazni" && uTvrtki.razina === "knjizi" ? [[e, n], ["izlazni/novi", tr("Novi račun")]] : [[e, n]]))),
  ];
  const odredista: Odrediste[] = [...ekrani.filter(([e]) => slovoEkrana(e)).map(([ekran, naziv]) => ({ ekran, naziv, put: `#/t/${uTvrtki!.id}/${ekran}` })), { ekran: "klijenti", naziv: tr("Drugi klijent"), put: "#/" }];

  const nadModulom = moduli.find(([, e]) => e.some(([y]) => y === ekran));
  const uPostavkama = put[0] === "klijenti" ? tvrtke.podaci?.find((t) => t.id === put[1]) : undefined;
  const putanja: Dio[] = administracija
    ? [{ naziv: tr("Administracija"), put: "#/" }, { naziv: { korisnici: tr("Korisnici"), povezivanje: tr("Povezivanje"), prijenos: tr("Prijenos iz drugog programa"), sigurnost: tr("Prijava i sigurnost"), upute: tr("Upute"), "o-aplikaciji": tr("O aplikaciji") }[ekran] ?? tr("Svi klijenti"), put: `#/${put[0] === "upute" ? "upute" : ""}` }, ...(uPostavkama ? [{ naziv: uPostavkama.naziv, put: `#/klijenti/${uPostavkama.id}` }] : [])]
    : putDoEkrana(`#/t/${tvrtka.id}`, ekran, put[3], nadModulom && { naziv: tr(MODULI[nadModulom[0]]), ekrani: nadModulom[1] });

  return (
    <div className="w">
      <header className="top">
        <a className="home" href="#/" aria-label={BETA ? tr("Aldo beta, svi klijenti") : tr("Aldo, svi klijenti")}><Logo />{otvoreno && <Slogan />}</a>
        <Putanja kljuc={kljuc} video={tvrtka ? ekran : ""} dijelovi={putanja} zadnji={ekran === "kartica" ? put[3] : undefined} klijent={tvrtka?.naziv ?? ""} />
        {tvrtke.podaci && (tvrtke.podaci.length > 1
          ? <div className="kl"><Izbor skriNaziv uZaglavlju naziv={tr("Klijent")} upis={tr("Traži po nazivu ili OIB-u")} prazno={tr("Odaberite klijenta")} mogucnosti={tvrtke.podaci.map(uOdabirKlijenta)} vrijednost={otvorena?.id ?? ""} promijeni={prijedi} /></div>
          : otvorena && <p className="kl"><ImeKlijenta {...otvorena} /></p>)}
      </header>
      <div className={otvoreno ? "shell" : "shell off"}>
        <div className="rail">
          <button type="button" className="ico" aria-expanded={otvoreno} aria-controls="moduli" aria-label={otvoreno ? tr("Sakrij izbornik") : tr("Prikaži izbornik")} onClick={promijeni}>
            <i /><i /><i /><span className="tip" aria-hidden="true">{otvoreno ? tr("Sakrij izbornik") : tr("Prikaži izbornik")}</span>
          </button>
          {!otvoreno && <Ja korisnik={korisnik} samoSlika osvjezi={osvjeziPrijavu} />}
          {otvoreno && <div className="zastor" onClick={() => otvori(false)} />}
          <aside id="moduli" hidden={!otvoreno}>
            <nav aria-label={tr("Moduli")}>
              {administracija ? <>
                {otvorena && <a href={zadnja}><Ikona ime="prije" /><span>{otvorena.naziv}</span></a>}
                <h3>{tr("Administracija")}</h3>
                {veza("klijenti", tr("Svi klijenti"), "#/")}
                {korisnik.administrator && veza("korisnici", tr("Korisnici"), "#/korisnici")}
                {korisnik.administrator && veza("povezivanje", tr("Povezivanje"), "#/povezivanje")}
                {veza("sigurnost", tr("Prijava i sigurnost"), "#/sigurnost")}
                {veza("upute", tr("Upute"), "#/upute")}
                {veza("o-aplikaciji", tr("O aplikaciji"), "#/o-aplikaciji")}
              </> : tvrtka && <>
                {razgovor.podaci?.includes(tvrtka.id) && veza("razgovor", tr("Razgovor"), `#/t/${tvrtka.id}/razgovor`)}
                {veza("provjera", tr("Provjera"), `#/t/${tvrtka.id}/provjera`, provjera.podaci?.[tvrtka.id])}
                {veza("dokumenti", tr("Dokumenti"), `#/t/${tvrtka.id}/dokumenti`)}
                {veza("povijest", tr("Povijest"), `#/t/${tvrtka.id}/povijest`)}
                <a href="#/"><Ikona ime="postavke" /><span>{tr("Administracija")}</span></a>
                {moduli.length > 0 && <><hr /><h3>{tr("Moduli")}</h3></>}
                {moduli.map(([m, ekrani]) => ekrani.length === 1 ? veza(ekrani[0]![0], tr(MODULI[m]), `#/t/${tvrtka.id}/${ekrani[0]![0]}`) : (
                  <Grupa key={m} ikona={IKONA_MODULA[m]} naziv={tr(MODULI[m])} trenutna={ekrani.some(([e]) => e === ekran)}>{ekrani.filter(([e]) => !IZ_POPISA[e]).map(([e, n]) => <Fragment key={e}>{e === NAKON_CRTE && <hr />}{veza(e, n, `#/t/${tvrtka.id}/${e}`)}</Fragment>)}</Grupa>))}
              </>}
              <div className="podnozje">
                <Alati className="alati-dolje" tvrtka={tvrtka} otvoren={alat} otvori={(a) => { otvoriAlat(a); otvori(false); }} />
                <Izgled prijavljen><Precaci odredista={odredista} /></Izgled>
                <Ja korisnik={korisnik} osvjezi={osvjeziPrijavu} />
                {!proba && <button type="button" onClick={() => posalji("/odjava").finally(osvjeziPrijavu)}><Ikona ime="odjava" /><span>{tr("Odjava")}</span></button>}
              </div>
            </nav>
          </aside>
        </div>
        <div className="stupac">{proba && <Proba p={proba} />}<Novosti korisnikId={korisnik.id} tvrtkaId={tvrtka?.id} novosti={novosti.podaci} naProvjeri={(tvrtka && provjera.podaci?.[tvrtka.id]) ?? 0} kljuc={kljuc} /><main className="body"><Prikaz ekran={kljuc}>
          {uPostavkama ? <PostavkeKlijenta key={uPostavkama.id} t={uPostavkama} administrator={korisnik.administrator} kartica={put[2]} promjena={tvrtke.osvjezi} podaci={<EkranTvrtke administrator={korisnik.administrator} tvrtka={uPostavkama} ekran="postavke" dio={undefined} provjera={() => { naPromjenu(); tvrtke.osvjezi(); }} />} />
            : tvrtka && ekran === "povijest" ? <Povijest key={tvrtka.id} tvrtkaId={tvrtka.id} />
            : tvrtka ? <EkranTvrtke administrator={korisnik.administrator} key={tvrtka.id} tvrtka={tvrtka} ekran={ekran} dio={put[3]} provjera={naPromjenu} />
            : put[0] === "korisnici" && korisnik.administrator ? <Korisnici ja={korisnik.id} promjena={() => { tvrtke.osvjezi(); osvjeziPrijavu(); }} />
            : put[0] === "povezivanje" && korisnik.administrator ? <Povezivanje promjena={razgovor.osvjezi} />
            : put[0] === "prijenos" && korisnik.administrator ? <NoviPrijenos promjena={tvrtke.osvjezi} />
            : put[0] === "sigurnost" ? <Sigurnost />
            : put[0] === "upute" ? <Upute poglavlje={put[1]} naslov={put[2]} />
            : put[0] === "o-aplikaciji" ? <OAplikaciji izvornost={izvornost} administrator={korisnik.administrator} />
            : <Ucitano p={tvrtke}>{(t) => <Klijenti tvrtke={t} provjera={provjera.podaci ?? (provjera.greska ? {} : undefined)} administrator={korisnik.administrator} nedostupna={put[0] === "t" || (put[0] === "klijenti" && !!put[1])} promjena={tvrtke.osvjezi} />}</Ucitano>}
        </Prikaz></main><Podnozje izvornost={izvornost} prijavljen /></div>
        <Alati className="alati bez-ispisa" tvrtka={tvrtka} otvoren={alat} otvori={otvoriAlat} />
        {alat && <Ploca alat={alat} tvrtka={tvrtka} ekran={ekran} moduli={moduliEkrana(ekran)} zatvori={() => otvoriAlat(null)} promjena={novosti.osvjezi} />}
      </div>
    </div>
  );
}

function EkranTvrtke({ tvrtka, ekran, dio, administrator, provjera }: { tvrtka: Tvrtka; ekran: string; dio: string | undefined; administrator: boolean; provjera: () => void }) {
  const g = new Date().getFullYear();
  const [razdoblje, promijeniRazdoblje] = usePamti("razdoblje", { od: `${g}-01-01`, do: `${g}-12-31` });
  const api = `/tvrtke/${tvrtka.id}`;
  const konta = usePodaci<Kontekst["konta"]>(`${api}/konta`), stanje = usePodaci<Stanje>(`${api}/stanje`);
  const sve = { podaci: konta.podaci && stanje.podaci && ([konta.podaci, stanje.podaci] as const), greska: konta.greska ?? stanje.greska, osvjezi: () => { konta.osvjezi(); stanje.osvjezi(); provjera(); } };
  const svi = moduliEkrana(ekran);
  if (svi.length && svi.every((m) => tvrtka.nedostupni.includes(m))) return <><h1 className="razmak">{tr(MODULI[svi[0]!])}</h1><p>{tr("Ovaj modul nije uključen. Uključuje ga administrator, za klijenta na popisu klijenata ili za osobu na ekranu Korisnici.")}</p></>;
  return (
    <Ucitano p={sve}>{([k, s]) => {
      const x: Kontekst = { tvrtka, api, konta: k, stanje: s, osvjezi: sve.osvjezi, razdoblje, promijeniRazdoblje };
      const sadrzaj = () => { switch (ekran) {
        case "izmjena": return <EkranIzmjene key={dio} x={x} id={dio ?? ""} promjena={provjera} />;
        case "dopuna": return <EkranDopune key={dio} x={x} id={dio ?? ""} promjena={provjera} />;
        case "provjera": return dio ? <EkranPaketa key={dio} x={x} id={dio} promjena={provjera} /> : <Paketi x={x} promjena={provjera} />;
        case "izlazni": case "ulazni":
          return !dio ? <Racuni key={ekran} x={x} smjer={ekran} /> : /^(novi$|kopija:|ispravak:)/.test(dio) ? <NoviRacun key={ekran + dio} x={x} smjer={ekran} dio={dio} /> : <EkranRacuna key={dio} x={x} smjer={ekran} id={dio} />;
        case "pdv": return dio ? <PrijavaPdv key={dio} x={x} oznaka={dio} /> : <Pdv x={x} />;
        case "potrosnja": return dio ? <MjesecPotrosnje key={dio} x={x} oznaka={dio} /> : <Potrosnja x={x} />;
        case "putni": return !dio ? <PutniNalozi x={x} /> : dio === "postavke" ? <PostavkePutnihNaloga x={x} /> : dio === "novi" ? <UnosNaloga x={x} /> : <EkranPutnog key={dio} x={x} id={dio} />;
        case "izvodi": return dio ? <EkranIzvoda key={dio} x={x} id={dio} /> : <Izvodi x={x} />;
        case "imovina": return dio === "amortizacija" ? <Amortizacija x={x} /> : dio ? <EkranSredstva key={dio} x={x} id={dio} /> : <Imovina x={x} />;
        case "dobici": return dio?.startsWith("joppd:") ? <JoppdKapitalnih key={dio} x={x} godina={Number(dio.slice(6))} /> : <KapitalniDobici x={x} />;
        case "dividende": return dio?.startsWith("joppd:") ? <JoppdPrimitaka key={dio} x={x} dan={dio.slice(6)} /> : <Dividende x={x} />;
        case "savjetnik": return <Savjetnik x={x} />;
        case "platforme": return <Platforme x={x} />;
        case "poslovi": return <Poslovi x={x} />;
        case "budzet": return dio === "kategorije" ? <KategorijeBudzeta x={x} /> : <MjesecniPregled key={dio} x={x} mjesec={dio} />;
        case "promet": return <PrihodiTroskovi key={dio} x={x} dio={dio} />;
        case "pregled-imovine": return <NetoImovina x={x} />;
        case "arhiv": return <Arhiv key={dio} x={x} id={dio} />;
        case "godisnji-porez": return <GodisnjiPorez x={x} dio={dio} />;
        case "primici": return <Primici key={dio} x={x} dio={dio} />;
        case "najam": return <PregledNajma x={x} />;
        case "najmovi": return dio ? <EkranUgovora key={dio} x={x} id={dio} /> : <Najmovi x={x} />;
        case "turizam": return <TuristickiNajam x={x} />;
        case "nekretnine": return <Nekretnine x={x} />;
        case "izvrsenje": return <IzvrsenjePlana x={x} />;
        case "raspored": return <Raspored key={dio} x={x} dio={dio} />;
        case "plan": return <Plan x={x} />;
        case "oznake": return <OznakeProracuna x={x} />;
        case "zalihe": return dio ? <KarticaRobe key={dio} x={x} id={dio} /> : <StanjeZaliha x={x} />;
        case "skladiste": return !dio ? <RobniDokumenti x={x} /> : dio === "postavke" ? <Skladista x={x} /> : dio.startsWith("novi:") ? <NoviRobniDokument key={dio} x={x} dio={dio} /> : <EkranRobnog key={dio} x={x} id={dio} />;
        case "osobe": return dio ? <EkranOsobe key={dio} x={x} id={dio} /> : <Osobe x={x} />;
        case "odsutnosti": return <Odsutnosti x={x} />;
        case "vrijeme": { const [mjesec, radnik] = (dio ?? "").split(":"); return radnik ? <VrijemeRadnika key={radnik} x={x} mjesec={mjesec!} id={radnik} /> : <RadnoVrijeme key={dio} x={x} mjesec={mjesec || undefined} />; }
        case "isplate": return !dio ? <Isplate x={x} /> : dio === "postavke" ? <PostavkeIsplata x={x} /> : dio === "nova" || dio.startsWith("kopija:") ? <NovaIsplata key={dio} x={x} uzor={dio.slice(7) || undefined} /> : <EkranIsplate key={dio} x={x} id={dio} />;
        case "place":
          return !dio ? <Place x={x} /> : dio === "postavke" ? <PostavkePlace x={x} /> : dio.startsWith("vanjska:") ? <VanjskaPlaca key={dio} x={x} izvor={dio.slice(8)} /> : dio.startsWith("joppd:") ? <EkranJoppd key={dio} x={x} dan={dio.slice(6)} /> : dio.startsWith("listici:") ? <IsplatneListe key={dio} x={x} id={dio.slice(8)} /> : <EkranPlace key={dio} x={x} id={dio} />;
        case "blagajna": return dio === "uplatnica" || dio === "isplatnica" ? <NoviNalog key={dio} x={x} vrsta={dio} /> : dio ? <EkranNaloga key={dio} x={x} id={dio} /> : <Blagajna x={x} />;
        case "otvorene": return <OtvoreneStavke key={dio} x={x} dugujemo={dio === "dugujemo"} />;
        case "partneri": return <Partneri x={x} id={dio} />;
        case "cjenik": return <Cjenik x={x} />;
        case "postavke": return tvrtka.vrsta === "pojedinac" ? <Osoba x={x} administrator={administrator} /> : <PodaciTvrtke x={x} administrator={administrator} />;
        case "razgovor": return <Razgovor x={x} id={dio} promjena={provjera} />;
        case "dokumenti": return <Dokumenti x={x} promjena={provjera} />;
        case "kartica": return <Kartica x={x} konto={dio ?? ""} />;
        case "godisnja-bilanca": return <GodisnjiIzvjestaj key={ekran} x={x} vrsta="bilanca" />;
        case "rdg": return <GodisnjiIzvjestaj key={ekran} x={x} vrsta="rdg" />;
        case "porez-na-dobit": return <PorezNaDobit x={x} />;
        case "prijenos": return <Prijenos x={x} />;
        case "rgfi": return /^\d{4}$/.test(dio ?? "") ? <GodinaRgfija key={dio} x={x} godina={Number(dio)} /> : <Rgfi x={x} />;
        case "glavna-knjiga": return <GlavnaKnjiga x={x} />;
        case "temeljnice": return dio ? <EkranTemeljnice key={dio} x={x} id={dio} /> : <Temeljnice x={x} />;
        case "nova": return <NovaTemeljnica key={dio} x={x} dio={dio} />;
        case "konta": return <KontniPlan x={x} />;
        case "zakljucak": return <Zakljucak x={x} />;
        default: return <BrutoBilanca x={x} />;
      } };
      return <><Slijed key={location.hash} x={x} /><Prikaz ekran={`${ekran}/${dio ?? ""}`}>{sadrzaj()}</Prikaz></>;
    }}</Ucitano>
  );
}
