import { createHash } from "node:crypto";
import { strToU8, zipSync } from "fflate";
import { z } from "zod";
import { AUTONOMNOST, MISLJENJA, NAZIV_DODATNOG, provjeriPod, STANDARDI, VLASNISTVO, type UnosPod } from "../gfiPod.ts";
import { ispisi } from "../iznos.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { obrazacGfi } from "../obrasci/gfi.ts";
import { popuniGfiPod, sifrePod } from "../obrasci/gfiPod.ts";
import { biljeskePdf, odlukaPdf } from "../obrasci/rgfi.ts";
import {
  DOKUMENTI_RGFI, type DokumentRgfi, DONOSI, gotov, KATEGORIJE, NAMJENE, nazivOdluke, odjeljciBiljeski, odluka, podaciZaRgfi, popisRgfi, type PredajaRgfi, type PregledRgfi, type Svrha, provjeriPredaju, provjeriUnos,
  slazeAldo, slozi, smijeVise, STANJA_DRUSTVA, SVE_SEKCIJE, SVE_VRSTE, SVRHE, type UnosRgfi, type VrstaRgfi,
} from "../rgfi.ts";
import { pregledPod, zadanaSvrha } from "./pregledPod.ts";
import { alat, centi, danas, datum, neobvezno, oib, pdf, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const R = `${T}/rgfi`, G = `${R}/:godina`, godina = z.coerce.number().int().min(2000).max(2100), uGodini = { tvrtkaId, godina };
const izbor = <K extends string>(o: Record<K, unknown>, poruka?: string) => z.enum(Object.keys(o) as [K, ...K[]], poruka);
const vrsta = z.enum(SVE_VRSTE as [VrstaRgfi, ...VrstaRgfi[]]), sekcija = z.enum(SVE_SEKCIJE as [string, ...string[]]), radnika = z.int().min(0).max(999_999).nullable();

const uPopisu = (popis: "gradovi" | "zemlje") => z.int().refine((n) => sifrePod()[popis].some((s) => s.id === String(n)), "Šifra ne postoji").nullable();
const dodatni = z.record(z.string().regex(/^2\d\d$/), centi);

export type Godina = Awaited<ReturnType<typeof ucitaj>>;
export async function ucitaj(knjige: Knjige, g: number) {
  const d = await podaciZaRgfi(knjige, g, danas()), dokumenti = (await knjige.dokumentiRgfi()).filter((x) => x.godina === g), p = slozi(d, g, danas(), new Set(dokumenti.map((x) => x.vrsta)));
  return { d, p, dokumenti };
}
function otisak({ d, p }: Pick<Godina, "d" | "p">, v: VrstaRgfi): string {
  const t = d.postavke, tvrtka = [t?.naziv, t?.oib, t?.adresa, t?.postanskiBroj, t?.mjesto];
  const iz = v === "bilanca" || v === "rdg" ? [p.zavrsena, d.g.tekuca, d.g.prethodna] : v === "biljeske" ? [odjeljciBiljeski(d, p), d.unos.sastavljeno, d.unos.zastupnik] : odluka(v as "odluka-gfi", d, p);
  return createHash("sha256").update(JSON.stringify([v, tvrtka, iz])).digest("hex").slice(0, 32);
}
export const ime = (v: VrstaRgfi, p: PregledRgfi) => `${nazivOdluke(v, p.rezultat)} ${p.godina}${v.startsWith("odluka") && p.unos.odluka.prijedlog ? " prijedlog" : ""}`;
export async function nacrtaj({ d, p }: Pick<Godina, "d" | "p">, v: VrstaRgfi, sastavio: string): Promise<Uint8Array> {
  if (!slazeAldo(v)) throw new Prekrsaj("KN004", "Taj dokument Aldo ne slaže. Priložite ga");
  if (v === "bilanca" || v === "rdg") return obrazacGfi(v, d.g, d.postavke ?? (() => { throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke"); })(), sastavio);
  if (v === "biljeske") return biljeskePdf(p.godina, odjeljciBiljeski(d, p), d.postavke, d.unos.sastavljeno, d.unos.zastupnik);
  return odlukaPdf(odluka(v as "odluka-gfi", d, p), d.postavke);
}
async function spremiDokumente(knjige: Knjige, x: Godina, korisnik: { id: string; ime: string }, samo?: VrstaRgfi[]) {
  const spremljeno: string[] = [], preskoceno: string[] = [];
  for (const v of x.p.potrebno.filter((v) => slazeAldo(v) && (!samo || samo.includes(v)))) {
    const ima = x.dokumenti.filter((y) => y.vrsta === v), o = otisak(x, v);
    if (ima.some((y) => !y.otisak || y.otisak === o)) continue;
    if (!gotov(x.p, v)) { preskoceno.push(DOKUMENTI_RGFI[v].naziv); continue; }
    const { id } = await knjige.dodajDokument(`${ime(v, x.p)}.pdf`, await nacrtaj(x, v, korisnik.ime), korisnik.id, "pdf");
    await knjige.dodajDokumentRgfi({ godina: x.p.godina, vrsta: v, dokumentId: id, otisak: o, umjesto: true }, korisnik.id);
    spremljeno.push(DOKUMENTI_RGFI[v].naziv);
  }
  return { spremljeno, preskoceno };
}
const zastario = (x: Godina, y: DokumentRgfi) => !!y.otisak && slazeAldo(y.vrsta) && y.otisak !== otisak(x, y.vrsta);
const promijenjeno = (x: PregledRgfi, p: PredajaRgfi) => p.stanje.aktiva !== null && (p.stanje.aktiva !== x.aktiva || p.stanje.rezultat !== x.rezultat);
const zaStatistiku: VrstaRgfi[] = ["bilanca", "rdg", "neaktivnost"];

const POSTUPAK = (g: number) => `Predaja kroz e-RGFI (https://e-rgfi.fina.hr/FinCollect/) ili u poslovnici Fine:
1. Do 30.4.${g + 1}. za statistiku: obrazac GFI-POD s bilancom, računom dobiti i gubitka i dodatnim podacima.
2. Do 30.6.${g + 1}. za javnu objavu: isti obrazac te bilješke, odluke i ostali dokumenti iz ove mape kao PDF.
Predaje mogu ići i zajedno, do 30.4.
Obrazac GFI-POD (.xls) otvorite u Excelu, na listu Kont provjerite da nema pogrešaka i spremite ga u istom obliku. Tek se tada izračunaju zbrojevi, a bez toga ga Fina ne može učitati.`;

export const imeGfiPod = (g: number, s: Svrha) => `GFI-POD ${g}${s === "oboje" ? "" : ` ${SVRHE[s].toLowerCase()}`}.xls`;

export const radnjeRgfi: Radnja[] = [
  alat("rgfi_popis", "Godišnji financijski izvještaji za Finu (RGFI) po godinama: kad je što predano, koliko je dokumenata spremljeno i koji su rokovi", "GET", R, "cita", z.object({ tvrtkaId }), ({ knjige }) => popisRgfi(knjige, danas())),
  alat("rgfi_pregledaj", "RGFI jedne godine: što nedostaje za bilješke, odluke i predaju, upisani tekstovi, prijedlozi, prošlogodišnji odgovori, naznake iz knjiga, dokumenti i predaje. Pod je ono što treba za Finin obrazac GFI-POD: izKnjiga su prijedlozi iz knjiga. Ono što nedostaje predložite alatom izmjena_predlozi, radnja rgfi_spremi ili rgfi_pod_spremi. Da nečega nema smije potvrditi samo osoba, pa je prije toga pitajte", "GET", G, "cita", z.object({ ...uGodini, svrha: izbor(SVRHE).optional().describe("Za što se provjerava obrazac GFI-POD. Bez toga za ono što još nije predano"), nkd: neobvezno(5).describe("Djelatnost za prijedlog prihoda po djelatnostima, dok nije spremljena") }), async ({ knjige }, u) => {
    const x = await ucitaj(knjige, u.godina);
    return {
      ...x.p, pod: await pregledPod(knjige, x, u.svrha ?? zadanaSvrha(x, await knjige.predajeRgfi()), u.nkd),
      dokumenti: x.dokumenti.map((y) => ({ ...y, zastario: zastario(x, y) })), gotovi: x.p.potrebno.filter((v) => gotov(x.p, v)),
      predaje: (await knjige.predajeRgfi()).filter((p) => p.godina === u.godina).map((p) => ({ ...p, promijenjeno: promijenjeno(x.p, p) })),
    };
  }),
  radnja("rgfi_spremi", "Sprema podatke o društvu, bilješke i odluke za godinu", "POST", G, "knjizi", z.object({
    ...uGodini,
    drustvo: z.object({ pravniOblik: neobvezno(100), drzava: neobvezno(100), mb: neobvezno(20), mbs: neobvezno(20), sud: neobvezno(200), stanje: izbor(STANJA_DRUSTVA) }),
    zastupnik: neobvezno(200), sastavljeno: datum.optional(), zaposlenih: radnika.describe("Prosječan broj radnika tijekom godine"), zaposlenihPrije: radnika.describe("Prosječan broj radnika prethodne godine"),
    kategorija: izbor(KATEGORIJE).nullable().describe("Samo kad se razlikuje od izračunate"), revizija: z.boolean(), neaktivan: z.boolean(), rasclamba: z.boolean().describe("U bilješke dodaje popis konta s iznosima. Bilješke su javne"),
    biljeske: z.partialRecord(sekcija, z.string().trim().max(10_000)).describe("Tekst po sekciji bilješki"), nema: z.array(sekcija).max(SVE_SEKCIJE.length).describe("Pitanja za koja je osoba potvrdila da toga nema. Ne pretpostavljajte"),
    odluka: z.object({ datum: datum.optional(), donosi: izbor(DONOSI), potpisuje: neobvezno(200), prijedlog: z.boolean(), raspodjela: z.array(z.object({ namjena: izbor(NAMJENE), iznos: centi.min(1, "Iznos mora biti veći od nule") })).max(10) }),
  }), async ({ knjige, korisnik }, { tvrtkaId: _, godina: g, ...u }) => {
    const unos = { ...u, biljeske: Object.fromEntries(Object.entries(u.biljeske).filter(([, t]) => t)) } as UnosRgfi;
    provjeriUnos(unos, g);
    await knjige.spremiUnosRgfi(g, unos, korisnik.id);
  }),

  radnja("rgfi_dokument_dodaj", "Dodaje spremljeni dokument uz godinu RGFI-ja", "POST", `${G}/dokumenti`, "knjizi", z.object({ ...uGodini, vrsta, dokumentId: z.uuid() }), async ({ knjige, korisnik }, u) =>
    ({ id: await knjige.dodajDokumentRgfi({ godina: u.godina, vrsta: u.vrsta, dokumentId: u.dokumentId, umjesto: !smijeVise(u.vrsta) }, korisnik.id) })),
  radnja("rgfi_dokument_makni", "Miče dokument s godine RGFI-ja. Dokument ostaje spremljen", "POST", `${R}/dokumenti/:zapisId/makni`, "knjizi", z.object({ tvrtkaId, zapisId: z.uuid() }), ({ knjige }, u) => knjige.makniDokumentRgfi(u.zapisId)),
  radnja("rgfi_dokumenti_spremi", "Slaže bilancu, račun dobiti i gubitka, bilješke i odluke i sprema ih kao PDF uz godinu", "POST", `${G}/spremi`, "knjizi", z.object(uGodini), async ({ knjige, korisnik }, u) =>
    spremiDokumente(knjige, await ucitaj(knjige, u.godina), korisnik)),

  radnja("rgfi_predaja_upisi", "Upisuje da je RGFI predan Fini. Aldo ništa ne šalje", "POST", `${G}/predaje`, "knjizi", z.object({ ...uGodini, datum, svrha: izbor(SVRHE), oznaka: neobvezno(100), spremi: z.boolean().default(true).describe("Prije upisa slaže i sprema dokumente koje slaže Aldo") }), async ({ knjige, korisnik }, u) => {
    provjeriPredaju(u, danas());
    let x = await ucitaj(knjige, u.godina);
    if (u.spremi && x.p.potrebno.length) {
      const samo = u.svrha === "statistika" ? zaStatistiku : undefined, { preskoceno } = await spremiDokumente(knjige, x, korisnik, samo);
      if (preskoceno.length) throw new Prekrsaj("KN004", `Još nije gotovo: ${preskoceno.join(", ")}`);
      if (!samo && x.p.nedostaje.some((n) => n.uz === "prilozi")) throw new Prekrsaj("KN004", "Priložite sve dokumente koji nedostaju");
      x = await ucitaj(knjige, u.godina);
    }
    const id = await knjige.upisiPredajuRgfi({
      godina: u.godina, svrha: u.svrha, datum: u.datum, oznaka: u.oznaka,
      stanje: { aktiva: x.p.uKnjigama ? x.p.aktiva : null, rezultat: x.p.uKnjigama ? x.p.rezultat : null, dokumenti: x.dokumenti.map((d) => ({ vrsta: d.vrsta, dokumentId: d.dokumentId, naziv: d.naziv })) },
    }, korisnik.id);
    for (const s of ["statistika", "objava"] as const) if (u.svrha === s || u.svrha === "oboje") await knjige.oznaciRok(`gfi-${s}:${u.godina}`, korisnik.id);
    return { id };
  }),
  radnja("rgfi_predaja_ukloni", "Uklanja zapis o predaji", "POST", `${R}/predaje/:predajaId/ukloni`, "knjizi", z.object({ tvrtkaId, predajaId: z.uuid() }), async ({ knjige }, u) => {
    const sve = await knjige.predajeRgfi(), p = sve.find((x) => x.id === u.predajaId);
    await knjige.ukloniPredajuRgfi(u.predajaId);
    const ostale = sve.filter((x) => x.id !== u.predajaId && x.godina === p!.godina);
    for (const s of ["statistika", "objava"] as const) if ((p!.svrha === s || p!.svrha === "oboje") && !ostale.some((x) => x.svrha === s || x.svrha === "oboje")) await knjige.oznaciRok(`gfi-${s}:${p!.godina}`, null);
  }),

  radnja("rgfi_obrazac", "Dokument RGFI-ja koji slaže Aldo, kao PDF", "GET", `${G}/obrazac`, "cita", z.object({ ...uGodini, vrsta }), async ({ knjige, korisnik }, u) => {
    const x = await ucitaj(knjige, u.godina);
    return pdf(ime(u.vrsta, x.p), await nacrtaj(x, u.vrsta, korisnik.ime));
  }),
  alat("rgfi_sifre", "Šifre gradova, djelatnosti (NKD 2025) i zemalja za obrazac GFI-POD. Uz trazi vraća samo one koje sadrže taj tekst", "GET", `${T}/rgfi-sifre`, "cita", z.object({ tvrtkaId, trazi: neobvezno(100) }), async (_, u) => {
    const s = sifrePod(), t = u.trazi?.toLocaleLowerCase("hr"), uzmi = (x: typeof s.nkd) => (t ? x.filter((y) => y.id === t || y.naziv.toLocaleLowerCase("hr").includes(t)) : x);
    return { gradovi: uzmi(s.gradovi), nkd: uzmi(s.nkd), zemlje: uzmi(s.zemlje) };
  }),
  radnja("rgfi_pod_spremi", "Sprema podatke za Finin obrazac GFI-POD: opće podatke i dodatne podatke za statistiku", "POST", `${G}/pod`, "knjizi", z.object({
    ...uGodini,
    nkd: z.string().refine((x) => sifrePod().nkd.some((s) => s.id === x), "Šifra djelatnosti nije u NKD-u 2025.").optional(), grad: uPopisu("gradovi").describe("Šifra grada ili općine iz rgfi_sifre"),
    autonomnost: izbor(AUTONOMNOST).nullable().describe(`Položaj u grupi: ${JSON.stringify(AUTONOMNOST)}`), matica: neobvezno(30).describe("Matični broj ili strani identifikator nadređenog društva"), zemljaMatice: uPopisu("zemlje"),
    vlasnistvo: izbor(VLASNISTVO).nullable().describe(`Vrsta vlasništva: ${JSON.stringify(VLASNISTVO)}`), domaci: z.int().min(0).max(100).nullable().describe("Postotak domaćeg kapitala"), standard: izbor(STANDARDI),
    pocetak: datum.optional().describe("Samo kad je društvo osnovano tijekom te godine"), mjeseciPrije: z.int().min(0).max(12).nullable().describe("Broj mjeseci poslovanja u prethodnoj godini"),
    sati: radnika.describe("Broj zaposlenih prema satima rada"), satiPrije: radnika.describe("Isto za prethodnu godinu"), neplacenih: radnika.describe("Broj osoba koje u društvu rade bez plaće"), neplacenihPrije: radnika.describe("Isto za prethodnu godinu"), oibRevizora: oib.optional(), misljenje: izbor(MISLJENJA).nullable().describe(`Mišljenje revizora: ${JSON.stringify(MISLJENJA)}`), web: neobvezno(200),
    kontakt: z.object({ osoba: neobvezno(100), telefon: neobvezno(30), email: neobvezno(100) }), servis: z.object({ mb: neobvezno(20), naziv: neobvezno(200) }).describe("Vanjsko računovodstvo, ako ono sastavlja izvještaj"),
    dodatni: dodatni.describe(`Dodatni podaci po AOP oznaci: ${JSON.stringify(Object.fromEntries(NAZIV_DODATNOG))}`), dodatniPrije: dodatni.describe("Isto za prethodnu godinu"),
  }), async ({ knjige, korisnik }, { tvrtkaId: _, godina: g, ...u }) => {
    const bezNula = (d: Record<string, number>) => Object.fromEntries(Object.entries(d).filter(([, c]) => c)), unos = { ...u, dodatni: bezNula(u.dodatni), dodatniPrije: bezNula(u.dodatniPrije) } as UnosPod;
    provjeriPod(unos, g);
    await knjige.spremiUnosPod(g, unos, korisnik.id);
  }),
  radnja("rgfi_pod_obrazac", "Finin obrazac GFI-POD popunjen iz knjiga. Uz noviju verziju obrasca popunjava nju", "POST", `${G}/pod/obrazac`, "cita", z.object({ ...uGodini, svrha: izbor(SVRHE), noviji: z.base64().max(8_000_000).optional() }), async ({ knjige }, u) => {
    const x = await ucitaj(knjige, u.godina), pod = await pregledPod(knjige, x, u.svrha);
    if (!pod.dostupan) throw new Prekrsaj("KN004", "Za tu godinu Aldo nema obrazac GFI-POD");
    if (!x.d.postavke) throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke");
    return { naziv: imeGfiPod(u.godina, u.svrha), sadrzaj: Buffer.from(popuniGfiPod(x.d.g, x.d.postavke, x.p, pod.unos, u.svrha, u.noviji ? Buffer.from(u.noviji, "base64") : undefined)).toString("base64") };
  }),
  radnja("rgfi_paket", "Svi dokumenti godine za predaju Fini u jednoj ZIP datoteci", "GET", `${G}/paket`, "cita", z.object(uGodini), async ({ knjige, korisnik }, u) => {
    const x = await ucitaj(knjige, u.godina), datoteke: Record<string, Uint8Array> = {}, redci: string[] = [];
    let n = 0;
    const dodaj = (naziv: string, sadrzaj: Uint8Array, opis: string) => { const puni = `${String(++n).padStart(2, "0")} ${naziv.replace(/[\\/:*?"<>|]+/g, " ")}`; datoteke[puni] = sadrzaj; redci.push(`${puni}${opis}`); };
    for (const v of SVE_VRSTE) {
      const spremljeni = x.dokumenti.filter((y) => y.vrsta === v);
      for (const y of spremljeni) dodaj(y.naziv, (await knjige.dokument(y.dokumentId))!.sadrzaj, zastario(x, y) ? " (knjige ili podaci su se otad promijenili)" : y.potpisao ? ` (potpisao: ${y.potpisao})` : "");
      if (!spremljeni.length && x.p.potrebno.includes(v) && slazeAldo(v) && x.d.postavke) dodaj(`${ime(v, x.p)}.pdf`, await nacrtaj(x, v, korisnik.ime), gotov(x.p, v) ? "" : " (nije dovršeno)");
    }
    if (!x.dokumenti.some((y) => y.vrsta === "gfi-pod")) {
      const svrha = zadanaSvrha(x, await knjige.predajeRgfi()), pod = await pregledPod(knjige, x, svrha);
      if (pod.dostupan && pod.spremljeno && x.d.postavke) dodaj(imeGfiPod(u.godina, svrha), popuniGfiPod(x.d.g, x.d.postavke, x.p, pod.unos, svrha), pod.nedostaje.length ? " (nije dovršeno)" : " (otvorite u Excelu i spremite prije predaje)");
    }
    if (!n) throw new Prekrsaj("KN007", "Za tu godinu nema dokumenata");
    const popis = [`RGFI ${u.godina}, ${x.d.postavke?.naziv ?? ""}`, "", ...redci, ...(x.p.uKnjigama ? ["", `Aktiva: ${ispisi(x.p.aktiva)} EUR, rezultat: ${ispisi(x.p.rezultat)} EUR`] : []), ...(x.p.nedostaje.length ? ["", "Nedostaje:", ...x.p.nedostaje.map((y) => `- ${y.poruka}`)] : []), "", POSTUPAK(u.godina), ""].join("\r\n");
    return { naziv: `RGFI-${u.godina}.zip`, sadrzaj: Buffer.from(zipSync({ "00 Popis.txt": strToU8(`\ufeff${popis}`), ...datoteke })).toString("base64") };
  }),
];
