import { strToU8, zipSync } from "fflate";
import type { Knjige } from "../knjige.ts";
import { Prekrsaj } from "../knjige.ts";
import { ispisi } from "../iznos.ts";
import type { Modul } from "../moduli.ts";
import { obrazacGfi } from "../obrasci/gfi.ts";
import { popuniGfiPod } from "../obrasci/gfiPod.ts";
import { izracunPd, joppdIzPrograma, knjigaRacuna, pdvIzPrograma, pdvPoKnjigama } from "../obrasci/preneseno.ts";
import { obrazacPd } from "../obrasci/pd.ts";
import { prijavaPd, ZADNJA_PD } from "../pd.ts";
import { euPromet, imaPdv, odabrano, pdvIzKnjiga, type Preneseno, razlikePdv, STANJA_DOKUMENTA, type StanjeDokumenta, type StaraTvrtka } from "../preneseno.ts";
import type { Postavke } from "../racuni.ts";
import { DOKUMENTI_RGFI, gotov, slazeAldo, type VrstaRgfi } from "../rgfi.ts";
import type { Tvrtka } from "../ured.ts";
import { pregledPod, zadanaSvrha } from "./pregledPod.ts";
import { type Godina, ime, imeGfiPod, nacrtaj, ucitaj } from "./radnjeRgfi.ts";

export const NAZIVI_PRENESENIH = {
  bilanca: "Bilanca", rdg: "Račun dobiti i gubitka", pd: "Prijava poreza na dobit", "pd-izracun": "Izračun poreza na dobit", "gfi-pod": "Obrazac GFI-POD", pdv: "Prijave PDV-a", "pdv-knjige": "PDV u knjigama", zbirne: "Zbirna prijava i PDV-S",
  ira: "Knjiga izlaznih računa", ura: "Knjiga ulaznih računa", joppd: "Izvješća JOPPD",
} as const;
type Kljuc = keyof typeof NAZIVI_PRENESENIH | `rgfi:${VrstaRgfi}`;
export interface DokumentGodine {
  kljuc: Kljuc;
  naziv: string;
  stanje: StanjeDokumenta;
  poruke: { poruka: string }[];
  datoteka: boolean;
  ekran?: string;
}
export interface GodinaPrijenosa { godina: number; zavrsena: boolean; dokumenti: DokumentGodine[] }
export interface PregledPrijenosa {
  izvori: { program: string; od: string; do: string; temeljnica: number }[];
  podaciTvrtke: boolean;
  imovina: { ukupno: number; nepotvrdeno: number } | null;
  napomene: string[];
  provjereno: string[];
  godine: GodinaPrijenosa[];
}
interface Kontekst { knjige: Knjige; tvrtka: Tvrtka; nedostupni: Modul[]; danas: string; sastavio: string }
type Izrada = () => Promise<{ naziv: string; sadrzaj: Uint8Array }>;
type Slozeno = DokumentGodine & { izradi?: Izrada };

export const PORUKE_DOKUMENATA = {
  obrazacOd2025: "Aldo ima taj obrazac od 2025. godine. Bilanca i račun dobiti i gubitka vrijede i za ranije",
  dopunaRgfi: "Dio podataka nije u knjigama, pa ih osoba upisuje na ekranu RGFI",
  pdvRazlike: "Dio razdoblja ne slaže se s knjigama. Usporedite ih s predanim prijavama",
  traje: "Godina još traje, pa se iznosi mogu promijeniti",
  zbirneNepoznato: "Iz knjiga se ne vidi koji su računi bili za EU",
  bezPozicije: "Neka konta nemaju poziciju u izvještaju",
  nepoznataPolja: "Neka polja starog programa nisu prepoznata i u ispisu su označena",
  samoIzracun: "Obrazac za tu godinu imao je drukčije retke, pa je ovo samo izračun",
  pdvSlaze: "Porez i pretporez slažu se s knjigama",
  pdProvjera: "Povećanja i smanjenja dobiti predložena su iz knjiga, a predana prijava ih je mogla imati više",
  gubici: "Preneseni gubici izračunati su iz knjiga prošlih godina",
  bezPrijava: "U starom programu nema prijava, pa su ovdje samo porez i pretporez po mjesecima, bez osnovica",
  joppdZbrojevi: "U knjigama su samo zbrojevi plaća i honorara, a izvješće traži podatke po osobi. Preuzmite ga iz ePorezne",
  bezPlaca: "U knjigama te godine nema plaća ni honorara",
  bezPdv: "U knjigama te godine nema poreza ni pretporeza",
  bezEu: "U prijavama PDV-a nema prometa s EU",
} as const;

const poruka = (...x: (string | false | undefined)[]) => x.flatMap((t) => (t ? [{ poruka: t }] : []));

function zaglavlje(postavke: Postavke | null, stara: StaraTvrtka | undefined, t: Tvrtka): Postavke {
  return postavke ?? { naziv: t.naziv, oib: t.oib ?? stara?.oib ?? "", adresa: stara?.adresa ?? "", postanskiBroj: stara?.postanskiBroj ?? "", mjesto: stara?.mjesto ?? "", iban: stara?.iban ?? "", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15, konta: { kupci: "", dobavljaci: "", prihod: "", banka: "" } };
}

async function sloziGodinu(o: Kontekst, sve: Preneseno[], godina: number): Promise<Slozeno[]> {
  const { knjige, danas, sastavio } = o, ima = (m: Modul) => !o.nedostupni.includes(m), r: Slozeno[] = [], traje = godina >= Number(danas.slice(0, 4)), program = (v: Preneseno["vrsta"]) => sve.find((x) => x.vrsta === v && x.godina === godina)?.program ?? "";
  const x = await ucitaj(knjige, godina), z = zaglavlje(x.d.postavke, odabrano(sve, "tvrtka")[0], o.tvrtka), zaIspis: Godina = { ...x, d: { ...x.d, postavke: z } }, pdf = (naziv: string, f: () => Promise<Uint8Array>): Izrada => async () => ({ naziv: `${naziv}.pdf`, sadrzaj: await f() });
  const dodaj = (kljuc: Kljuc, naziv: string, stanje: StanjeDokumenta, poruke: { poruka: string }[], izradi?: Izrada, ekran?: string) => r.push({ kljuc, naziv, stanje, poruke, datoteka: !!izradi, ekran, izradi });
  const svoj = (kljuc: keyof typeof NAZIVI_PRENESENIH, ...ostalo: [StanjeDokumenta, { poruka: string }[], Izrada?, string?]) => dodaj(kljuc, NAZIVI_PRENESENIH[kljuc], ...ostalo);

  if (ima("financijsko") && o.tvrtka.vrsta === "tvrtka" && x.p.uKnjigama) {
    const nerasporedena = x.d.g.nerasporedeno.length > 0, trajePoruka = traje && PORUKE_DOKUMENATA.traje;
    for (const v of ["bilanca", "rdg"] as const)
      svoj(v, nerasporedena ? "nacrt" : "sastavljeno", poruka(trajePoruka, nerasporedena && PORUKE_DOKUMENATA.bezPozicije), pdf(`${v === "bilanca" ? "Bilanca" : "Račun dobiti i gubitka"} ${godina}`, () => obrazacGfi(v, x.d.g, z, sastavio)), v === "bilanca" ? "godisnja-bilanca" : "rdg");
    const pd = await prijavaPd(knjige, godina, danas, x.d.g), obrazac = godina >= 2025 && godina <= ZADNJA_PD, gubitak = pd.unos.gubici.length > 0 && !pd.spremljeno;
    svoj(obrazac ? "pd" : "pd-izracun", pd.spremljeno ? "sastavljeno" : "nacrt",
      poruka(trajePoruka, !pd.spremljeno && PORUKE_DOKUMENATA.pdProvjera, gubitak && PORUKE_DOKUMENATA.gubici, !obrazac && PORUKE_DOKUMENATA.samoIzracun),
      obrazac ? pdf(`Prijava poreza na dobit ${godina}`, () => obrazacPd(pd, z, !pd.spremljeno)) : pdf(`Izračun poreza na dobit ${godina}`, () => izracunPd(pd, z)), "porez-na-dobit");
    if (!traje) {
      for (const v of x.p.potrebno.filter((y) => slazeAldo(y) && y !== "bilanca" && y !== "rdg")) {
        const spremno = gotov(x.p, v);
        dodaj(`rgfi:${v}`, DOKUMENTI_RGFI[v].naziv, spremno ? "sastavljeno" : "nacrt", poruka(!spremno && PORUKE_DOKUMENATA.dopunaRgfi), pdf(ime(v, x.p), () => nacrtaj(zaIspis, v, sastavio)), `rgfi/${godina}`);
      }
      const svrha = zadanaSvrha(x, await knjige.predajeRgfi()), pod = await pregledPod(knjige, x, svrha);
      if (pod.dostupan) svoj("gfi-pod", pod.nedostaje.length ? "nacrt" : "sastavljeno", poruka(pod.nedostaje.length > 0 && PORUKE_DOKUMENATA.dopunaRgfi),
        async () => ({ naziv: imeGfiPod(godina, svrha), sadrzaj: popuniGfiPod(x.d.g, z, x.p, pod.unos, svrha) }), `rgfi/${godina}`);
      else svoj("gfi-pod", "nedostaje", poruka(PORUKE_DOKUMENATA.obrazacOd2025), undefined, `rgfi/${godina}`);
    }
  }

  const razdoblje = { od: `${godina}-01-01`, do: `${godina}-12-31` };
  if (ima("porezi") && o.tvrtka.vrsta !== "pojedinac") {
    const prijave = odabrano(sve, "pdv", godina).sort((a, b) => a.od.localeCompare(b.od)), uKnjigama = pdvIzKnjiga(godina, await knjige.dnevnik(razdoblje), await knjige.konta());
    if (prijave.length) {
      const razlike = razlikePdv(prijave, uKnjigama);
      svoj("pdv", "preneseno", [...poruka(!razlike.length && PORUKE_DOKUMENATA.pdvSlaze, razlike.length > 0 && PORUKE_DOKUMENATA.pdvRazlike), ...razlike.map((t) => ({ poruka: t })),
        ...poruka(prijave.some((p) => p.ostalo?.length) && PORUKE_DOKUMENATA.nepoznataPolja)], pdf(`Prijave PDV-a ${godina}`, () => pdvIzPrograma(godina, program("pdv"), prijave, z)));
    }
    if (imaPdv(uKnjigama)) svoj("pdv-knjige", "sastavljeno", poruka(!prijave.length && PORUKE_DOKUMENATA.bezPrijava), pdf(`PDV u knjigama ${godina}`, () => pdvPoKnjigama(godina, uKnjigama, z)));
    else if (!prijave.length) svoj("pdv-knjige", "nema", poruka(PORUKE_DOKUMENATA.bezPdv));
    for (const v of ["ira", "ura"] as const) {
      const redovi = odabrano(sve, v, godina).flat();
      if (redovi.length) svoj(v, "preneseno", [], pdf(`${NAZIVI_PRENESENIH[v]} ${godina}`, () => knjigaRacuna(v, godina, program(v), redovi, z)));
    }
    const eu = euPromet(prijave);
    if (eu) svoj("zbirne", "nedostaje", [{ poruka: `U prijavama PDV-a ima prometa s EU, ukupno ${ispisi(eu)} EUR. Zbirne prijave i PDV-S preuzmite iz ePorezne` }]);
    else if (prijave.length) svoj("zbirne", "nema", poruka(PORUKE_DOKUMENATA.bezEu));
    else if (imaPdv(uKnjigama)) svoj("zbirne", "nedostaje", poruka(PORUKE_DOKUMENATA.zbirneNepoznato));
  }

  if (ima("place")) {
    const izvjesca = odabrano(sve, "joppd", godina).sort((a, b) => a.datum.localeCompare(b.datum) || a.oznaka.localeCompare(b.oznaka));
    if (izvjesca.length) svoj("joppd", "preneseno", [], pdf(`Izvješća JOPPD ${godina}`, () => joppdIzPrograma(godina, program("joppd"), izvjesca, z)));
    else {
      const place = (await knjige.brutoBilanca(razdoblje, true)).filter((k) => k.konto.startsWith("4") && /plać|honorar|o djelu|autorsk/i.test(k.naziv)).reduce((a, k) => a + k.duguje - k.potrazuje, 0);
      if (place) svoj("joppd", "nedostaje", poruka(PORUKE_DOKUMENATA.joppdZbrojevi));
      else svoj("joppd", "nema", poruka(PORUKE_DOKUMENATA.bezPlaca));
    }
  }
  return r;
}

async function godinePrijenosa(knjige: Knjige, sve: Preneseno[]): Promise<number[]> {
  const g = new Set(sve.flatMap((x) => x.godina ?? []));
  for (const i of await knjige.izvoriKnjiga()) for (let n = Number(i.od.slice(0, 4)); n <= Number(i.do.slice(0, 4)); n++) g.add(n);
  return [...g].sort((a, b) => b - a);
}

export async function pregledPrijenosa(o: Kontekst): Promise<PregledPrijenosa> {
  const { knjige } = o, sve = await knjige.preneseno(), zapisi = odabrano(sve, "prijenos"), sredstva = o.nedostupni.includes("imovina") ? null : await knjige.sredstva(), godine: GodinaPrijenosa[] = [];
  for (const godina of await godinePrijenosa(knjige, sve)) godine.push({ godina, zavrsena: godina < Number(o.danas.slice(0, 4)), dokumenti: (await sloziGodinu(o, sve, godina)).map(({ izradi: _, ...d }) => d) });
  return {
    izvori: await knjige.izvoriKnjiga(), podaciTvrtke: !!(await knjige.postavke()), godine, napomene: zapisi.flatMap((z) => z.napomene), provjereno: zapisi.flatMap((z) => z.provjereno),
    imovina: sredstva && { ukupno: sredstva.length, nepotvrdeno: sredstva.filter((s) => !s.potvrdeno).length },
  };
}

export async function izradiPreneseni(o: Kontekst, godina: number, kljuc: string): Promise<{ naziv: string; sadrzaj: Uint8Array }> {
  const d = (await sloziGodinu(o, await o.knjige.preneseno(), godina)).find((x) => x.kljuc === kljuc);
  if (!d?.izradi) throw new Prekrsaj("KN007", "Taj se dokument za tu godinu ne može složiti");
  return d.izradi();
}

export async function sviPreneseni(o: Kontekst): Promise<Uint8Array> {
  const sve = await o.knjige.preneseno(), datoteke: Record<string, Uint8Array> = {}, popis = [`Dokumenti iz prijenosa, ${o.tvrtka.naziv}`, "", "Ovo nisu potvrde o predaji. Dokazi o predaji su u ePoreznoj i na Fininu servisu e-RGFI."];
  for (const godina of await godinePrijenosa(o.knjige, sve)) {
    popis.push("", `${godina}.`);
    for (const d of await sloziGodinu(o, sve, godina)) {
      popis.push(`- ${d.naziv}: ${STANJA_DOKUMENTA[d.stanje].toLowerCase()}${d.poruke.map((p) => `. ${p.poruka}`).join("")}`);
      if (d.izradi) { const f = await d.izradi(); datoteke[`${godina}/${f.naziv.replace(/[\\/:*?"<>|]+/g, " ")}`] = f.sadrzaj; }
    }
  }
  const napomene = odabrano(sve, "prijenos").flatMap((z) => z.napomene);
  if (napomene.length) popis.push("", "Napomene prijenosa:", ...napomene.map((n) => `- ${n}`));
  return zipSync({ "00 Popis.txt": strToU8(`\ufeff${popis.join("\r\n")}\r\n`), ...datoteke });
}
