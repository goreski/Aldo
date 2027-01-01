import { ispisiDatum } from "../datum.ts";
import { GOTOVI_PLANOVI, gotoviPlan, ucitajPlan, type GotoviPlan } from "../kontniPlan.ts";
import { AUTONOMNOST, MISLJENJA, STANDARDI, VLASNISTVO } from "../gfiPod.ts";
import { sifrePod } from "../obrasci/gfiPod.ts";
import { METODE, POTVRDE_POREZA, PRAZAN_DOHODAK, UZDRZAVANI, VRSTE_PRIMITAKA } from "../dohodak.ts";
import { pripremiAmortizaciju, RAZLOZI, SKUPINE } from "../imovina.ts";
import { NACINI_PLACANJA } from "../fiskal.ts";
import { ispisi } from "../iznos.ts";
import { PRAZNI, VRSTE_UGOVORA } from "../kadrovska.ts";
import { Prekrsaj } from "../knjige.ts";
import { prijavaPd } from "../pd.ts";
import { INVALIDNOST, NEOPOREZIVO, ULOGE } from "../place.ts";
import { VRSTE_PDV } from "../racuni.ts";
import { DODATNE, OBLICI, postavkeKalendara } from "../rokovi.ts";
import { DOKUMENTI_RGFI, DONOSI, KATEGORIJE, NAMJENE, podaciZaRgfi, pregledRgfi, SEKCIJE, slozi, STANJA_DRUSTVA, SVE_SEKCIJE, SVRHE } from "../rgfi.ts";
import { NACINI_ISPRAVKA, UMJESTO_IZNOSA, zaIspravak, zaprekaIznosa } from "../saldakonti.ts";
import { VRSTE_PRIMITAKA as VRSTE_KAPITALA } from "../primici.ts";
import { JEDINICE, KATEGORIJE_TURIZMA, VRSTE_NEKRETNINA, VRSTE_PRIMITAKA_NAJMA } from "../najam.ts";
import { VRSTE_ULAGANJA } from "../ulaganja.ts";
import { VRSTE_ARHIVA } from "../arhiv.ts";
import { postavkeBudzeta, VRSTE_KATEGORIJA } from "../budzet.ts";
import { VRSTE_IMOVINE } from "../netoImovina.ts";
import { MODULI } from "../moduli.ts";
import { POCETNE } from "../putni.ts";
import { VRSTE_ISPLATA } from "../isplate.ts";
import { ZADANA_ISPLATA, ZADANA_PLACE, ZADANA_PUTNIH, ZADANA_ROBE, ZADANA_TVRTKE, zadanaKonta } from "../zadanaKonta.ts";
import type { Tvrtka } from "../ured.ts";
import type { NaziviIzbora } from "./oblikIzmjene.ts";
import { pregledPod } from "./pregledPod.ts";
import { danas, type Okolnosti } from "./radnja.ts";

type Zapis = Record<string, any>;
export interface UIzmjeni extends Okolnosti { tvrtka: Tvrtka }

export interface Predlozivo {
  uputa?: string;
  sada?: (k: UIzmjeni, ulaz: Zapis) => Promise<Zapis | null>;
  pocetno?: (k: UIzmjeni, ulaz: Zapis) => Promise<Zapis>;
  kljuc?: string[];
  novi?: string;
  fiksno?: Zapis;
  bez?: string[];
  uredi?: (ulaz: Zapis) => Zapis;
  predmet?: (k: UIzmjeni, ulaz: Zapis) => Promise<string | undefined>;
  napomene?: (k: UIzmjeni, ulaz: Zapis) => Promise<string[]>;
  osobno?: boolean;
  trajno?: boolean;
}

export const uobicajena = async <K extends string>({ knjige, tvrtka }: UIzmjeni, popis: Parameters<typeof zadanaKonta<K>>[1]): Promise<Partial<Record<K, string>>> =>
  (tvrtka.vrsta === "proracunski" ? {} : zadanaKonta(await knjige.konta(), popis));
export async function kontaTvrtke(k: UIzmjeni): Promise<Zapis> {
  const { pdv25, pdv13, pdv5, pretporez25, pretporez13, pretporez5, ...ostala } = await uobicajena(k, ZADANA_TVRTKE);
  return { ...ostala, ...(pdv25 && { pdv: { 25: pdv25, 13: pdv13, 5: pdv5 } }), ...(pretporez25 && { pretporez: { 25: pretporez25, 13: pretporez13, 5: pretporez5 } }) };
}
const pdvKonta = ["pdv", "pretporez", "pdvPrijenos", "pretporezPrijenos", "pdvObracun"];

export const PREDLOZIVO: Record<string, Predlozivo> = {
  postavke_spremi: {
    uputa: "Podaci tvrtke za račune i zadana konta za knjiženje računa, uplata i PDV-a. Pošaljite samo ono što se mijenja",
    sada: ({ knjige }) => knjige.postavke(),
    pocetno: async (k) => ({ naziv: k.tvrtka.naziv, oib: k.tvrtka.oib ?? undefined, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15, konta: await kontaTvrtke(k) }),
    uredi: (u) => (u.uSustavuPdv === false && u.konta ? { ...u, konta: Object.fromEntries(Object.entries(u.konta).filter(([k]) => !pdvKonta.includes(k))) } : u.uSustavuPdv ? { ...u, konta: { pdv: {}, pretporez: {}, ...u.konta } } : u),
    napomene: async ({ tvrtka }, u) => (u.naziv && u.naziv !== tvrtka.naziv ? [`Klijent će se i na popisu klijenata zvati ${u.naziv}`] : []),
  },
  place_postavke_spremi: {
    uputa: "Zadana konta za plaće i podnositelj JOPPD-a. Pošaljite samo ono što se mijenja",
    sada: async ({ knjige }) => await knjige.postavkePlaca() as Zapis | null, pocetno: async (k) => ({ konta: await uobicajena(k, ZADANA_PLACE) }),
  },
  isplate_postavke_spremi: {
    uputa: "Zadana konta za isplate dobiti, honorara i ugovora o djelu. Pošaljite samo ono što se mijenja",
    sada: async ({ knjige }) => { const konta = await knjige.postavkeIsplata(); return konta && { konta }; }, pocetno: async (k) => ({ konta: await uobicajena(k, ZADANA_ISPLATA) }),
  },
  putni_postavke_spremi: {
    uputa: "Zadana konta za putne naloge te iznos dnevnice i kilometra. Pošaljite samo ono što se mijenja",
    sada: async ({ knjige }) => await knjige.postavkePutnih() as Zapis | null, pocetno: async (k) => ({ konta: await uobicajena(k, ZADANA_PUTNIH), ...POCETNE }),
  },
  skladiste_spremi: {
    uputa: "Novo skladište, ili uz id iz skladista_popis izmjena postojećeg i njegovih zadanih konta",
    kljuc: ["id"], sada: async ({ knjige }, u) => (u.id ? postoji((await knjige.skladista()).find((s) => s.id === u.id)) : null), pocetno: (k) => uobicajena(k, ZADANA_ROBE),
    predmet: async ({ knjige }, u) => (await knjige.skladista()).find((s) => s.id === u.id)?.naziv,
  },
  kontni_plan_ucitaj: {
    uputa: "Dodaje konta iz gotovog plana kojih klijent još nema. Vlastiti plan iz datoteke šalje se kroz paket_uvezi, a pojedina konta kroz paket_dodaj",
    bez: ["datoteka"], fiksno: { samoPregled: false },
    napomene: async ({ knjige }, u) => {
      if (!u.plan) return [];
      const p = await ucitajPlan(knjige, gotoviPlan(u.plan as GotoviPlan), true), upozorenja: string[] = [];
      upozorenja.push(`Novih konta: ${p.novih}. Već postoji: ${p.postojecih}`);
      return upozorenja;
    },
  },
  tvrtka_izmijeni: {
    uputa: "Isključeni moduli, a naziv i OIB samo dok podaci tvrtke ili osobe nisu ispunjeni. Poslije se mijenjaju radnjom postavke_spremi, a kod pojedinca osobni_podaci_spremi. iskljuceni zamjenjuje cijeli popis, pa pošaljite sve koji trebaju ostati isključeni",
    sada: async ({ tvrtka: t }) => ({ naziv: t.naziv, oib: t.oib ?? undefined, iskljuceni: t.iskljuceni }),
  },

  temeljnica_ispravi: {
    uputa: "Ispravlja temeljnicu. Pošaljite temeljnicaId, razlog i samo ono što se mijenja. Popis stavke zamjenjuje se cijeli. Uz nacin storno stara se stornira, a ispravna knjiži kao nova. Uz nacin iznosi mijenjaju se samo iznosi iste temeljnice, i to u tekućoj godini. Način na kraju bira osoba",
    kljuc: ["temeljnicaId"], bez: ["prilozi", "verzija"], predmet: temeljnica, uredi: (u) => ({ nacin: "storno", ...u }),
    napomene: async ({ knjige }, u) => {
      const zapreka = u.nacin === "iznosi" ? await zaprekaIznosa(knjige, await zaIspravak(knjige, u.temeljnicaId), danas()) : null;
      return zapreka ? [zapreka + UMJESTO_IZNOSA] : [];
    },
    sada: async (k, u) => {
      const t = await zaIspravak(k.knjige, u.temeljnicaId);
      return { datum: t.datum, datumDokumenta: t.datumDokumenta ?? t.datum, opis: t.opis, isprava: t.isprava, stavke: t.stavke.map((s) => bezNista({ konto: s.konto, duguje: s.duguje || null, potrazuje: s.potrazuje || null, razlog: s.razlog, partnerId: s.partnerId, veza: s.veza, datumRacuna: s.datumRacuna, dospijece: s.dospijece })) };
    },
  },
  temeljnica_storniraj: {
    uputa: "Poništava temeljnicu storno knjiženjem na zadani datum, uz razlog", kljuc: ["temeljnicaId"], predmet: temeljnica, trajno: true,
    napomene: async (k, u) => { await zaIspravak(k.knjige, u.temeljnicaId); return []; },
  },
  temeljnica_prilozi: {
    uputa: "Veže dokument uz već proknjiženu temeljnicu, na primjer odluku ili ugovor: temeljnicaId iz temeljnice_popis i dokumentId iz dokumenti_popis. Uz novu temeljnicu ide u polje prilozi u paket_dodaj",
    kljuc: ["temeljnicaId", "dokumentId"], predmet: prilog,
  },
  temeljnica_makni_prilog: { uputa: "Razvezuje dokument od temeljnice. Dokument ostaje spremljen", kljuc: ["temeljnicaId", "dokumentId"], predmet: prilog },
  razdoblje_zakljuci: { uputa: "Zaključava sva knjiženja do datuma. Nakon toga se u to razdoblje više ne može knjižiti", trajno: true },
  izvjestaj_raspored_spremi: {
    uputa: "Klijentove izmjene rasporeda konta po pozicijama bilance i RDG-a. Popis raspored zamjenjuje se cijeli", sada: async ({ knjige }) => ({ raspored: await knjige.rasporedIzvjestaja() }),
  },
  pd_spremi: {
    uputa: "Ručni podaci prijave poreza na dobit za godinu. Pošaljite godinu i samo ono što se mijenja. Izračun daje pd_prijava", kljuc: ["godina"], predmet: async (_, u) => String(u.godina),
    sada: async ({ knjige }, u) => (u.godina ? await knjige.unosPd(u.godina) as Zapis | null : null), pocetno: async ({ knjige }, u) => (u.godina ? (await prijavaPd(knjige, u.godina, danas())).unos as unknown as Zapis : {}),
  },

  rgfi_spremi: {
    uputa: "Bilješke, podaci o društvu i odluke za RGFI. Pošaljite godinu i samo ono što se mijenja: tekstovi idu u biljeske po sekciji, a nema je cijeli popis pitanja za koja je osoba potvrdila da toga nema. Što nedostaje i na što treba pitati osobu pokazuje rgfi_pregledaj", kljuc: ["godina"], predmet: async (_, u) => String(u.godina),
    sada: async ({ knjige }, u) => (u.godina ? await knjige.unosRgfi(u.godina) as unknown as Zapis | null : null),
    pocetno: async ({ knjige }, u) => { if (!u.godina) return {}; const p = await pregledRgfi(knjige, u.godina, danas()); return { ...p.unos, biljeske: { ...Object.fromEntries(Object.entries(p.prijedlozi).filter(([s]) => !u.nema?.includes(s))), ...p.unos.biljeske } }; },
    napomene: async (_, u) => {
      const bez = SVE_SEKCIJE.filter((s) => SEKCIJE[s].vrsta === "pitanje" && !u.biljeske?.[s] && !u.nema?.includes(s)).length;
      return bez ? [`Broj pitanja u bilješkama bez odgovora: ${bez}. Prijedlog možete odobriti, a na pitanja zatim odgovorite na ekranu RGFI`] : [];
    },
    uredi: (u) => (u.nema && u.biljeske ? { ...u, nema: u.nema.filter((s: string) => !u.biljeske[s]) } : u),
  },
  rgfi_pod_spremi: {
    uputa: "Podaci za Finin obrazac GFI-POD koje knjige ne znaju. Pošaljite godinu i samo ono što se mijenja. Šifre daje rgfi_sifre, a što nedostaje i što predlažu knjige pokazuje pod u rgfi_pregledaj. Položaj u grupi, vlasništvo i kapital ne pretpostavljajte, nego pitajte osobu", kljuc: ["godina"], predmet: async (_, u) => String(u.godina),
    sada: async ({ knjige }, u) => (u.godina ? await knjige.unosPod(u.godina) as unknown as Zapis | null : null),
    pocetno: async ({ knjige }, u) => {
      if (!u.godina) return {};
      const d = await podaciZaRgfi(knjige, u.godina, danas()), { unos, izKnjiga, izKnjigaPrije } = await pregledPod(knjige, { d, p: slozi(d, u.godina, danas(), new Set()) }, "oboje", u.nkd);
      return { ...unos, dodatni: izKnjiga, dodatniPrije: { ...izKnjigaPrije, ...unos.dodatniPrije } };
    },
    napomene: async (_, u) => {
      const s = sifrePod(), naziv = (popis: { id: string; naziv: string }[], id: unknown) => popis.find((x) => x.id === String(id))?.naziv, imena = [naziv(s.gradovi, u.grad), naziv(s.nkd, u.nkd), naziv(s.zemlje, u.zemljaMatice)].filter(Boolean);
      return imena.length ? [`Odabrane šifre: ${imena.join(", ")}`] : [];
    },
  },
  rgfi_dokument_dodaj: { uputa: "Veže spremljeni dokument uz godinu RGFI-ja, na primjer potvrdu Fine ili izvještaj predan prije Alda: dokumentId iz dokumenti_popis", kljuc: ["godina", "dokumentId"], predmet: async ({ knjige }, u) => `${u.godina}: ${postoji((await knjige.dokumenti()).find((d) => d.id === u.dokumentId)).naziv}` },
  rgfi_dokument_makni: { uputa: "Miče dokument s godine RGFI-ja: zapisId je id iz popisa dokumenti u rgfi_pregledaj. Dokument ostaje spremljen", kljuc: ["zapisId"], predmet: async ({ knjige }, u) => { const d = postoji((await knjige.dokumentiRgfi()).find((x) => x.id === u.zapisId)); return `${d.godina}: ${d.naziv}`; } },
  rgfi_dokumenti_spremi: { uputa: "Slaže gotove dokumente RGFI-ja i sprema ih kao PDF uz godinu", kljuc: ["godina"], predmet: async (_, u) => String(u.godina) },
  rgfi_predaja_upisi: { uputa: "Upisuje da je RGFI već predan Fini, na koji dan i u koju svrhu. Aldo ništa ne šalje", kljuc: ["godina"], predmet: async (_, u) => String(u.godina), pocetno: async () => ({ spremi: true }) },
  rgfi_predaja_ukloni: { uputa: "Uklanja pogrešno upisanu predaju: predajaId je id iz popisa predaje u rgfi_pregledaj", kljuc: ["predajaId"], predmet: async ({ knjige }, u) => { const p = postoji((await knjige.predajeRgfi()).find((x) => x.id === u.predajaId)); return `${p.godina}, ${SVRHE[p.svrha]}, ${p.datum}`; } },

  partner_izmijeni: {
    uputa: "Mijenja podatke partnera: partnerId iz partneri_popis i samo ono što se mijenja. Novi partner ide kroz paket_dodaj", kljuc: ["partnerId"], predmet: partner,
    sada: async ({ knjige }, u) => postoji((await knjige.partneri()).find((p) => p.id === u.partnerId)),
  },
  artikl_spremi: {
    uputa: "Nova stavka cjenika, ili uz id iz artikli_popis izmjena postojeće", kljuc: ["id"], pocetno: async () => ({ aktivan: true, zaliha: false }),
    sada: async ({ knjige }, u) => (u.id ? postoji((await knjige.artikli()).find((a) => a.id === u.id)) : null), predmet: async ({ knjige }, u) => (await knjige.artikli()).find((a) => a.id === u.id)?.naziv ?? u.naziv,
  },
  napojnica_upisi: {
    uputa: "Napojnica uz račun fiskaliziran prije najviše dva dana: racunId iz racuni_popis, cijeli iznos i način plaćanja. Nije stavka računa ni prihod. Kad je osoba odobri, Aldo je knjiži i prijavljuje Poreznoj upravi", kljuc: ["racunId"],
    predmet: async ({ knjige }, u) => { const r = postoji(await knjige.racun(u.racunId)); return `${r.oznaka}, ${r.partner}`; }, sada: async ({ knjige }, u) => (u.racunId ? (await knjige.racun(u.racunId))?.napojnica as Zapis | null ?? null : null),
  },
  uplata_proknjizi: { uputa: "Zatvara otvorene račune jednog partnera. Stavke uzmite iz otvorene_stavke", predmet: partner },
  izvod_ponisti: { uputa: "Stornira proknjiženi izvod i vraća ga na uređivanje, uz razlog", kljuc: ["izvodId"], predmet: izvod },
  izvod_obrisi: { uputa: "Briše izvod koji nikad nije proknjižen", kljuc: ["izvodId"], predmet: izvod, trajno: true },
  nalog_izdaj: { uputa: "Izdaje blagajničku uplatnicu ili isplatnicu i knjiži je" },
  nalog_storniraj: {
    uputa: "Stornira uplatnicu ili isplatnicu na zadani datum, uz razlog", kljuc: ["nalogId"], trajno: true,
    predmet: async ({ knjige }, u) => { const n = postoji(await knjige.nalog(u.nalogId)); return `${n.vrsta} ${n.broj}, ${ispisi(n.iznos)}`; },
  },
  eracuni_preuzmi: { uputa: "Preuzima nove eRačune dobavljača od posrednika među dokumente. Ništa ne šalje" },

  sredstvo_spremi: {
    uputa: "Mijenja sredstvo: id iz imovina_popis i samo ono što se mijenja. Nova sredstva predlaže sredstva_predlozi", kljuc: ["id"], novi: "sredstva_predlozi", predmet: sredstvo,
    sada: async ({ knjige }, u) => postoji((await knjige.sredstva()).find((s) => s.id === u.id)),
  },
  sredstvo_obrisi: { uputa: "Briše sredstvo koje nema knjiženja", kljuc: ["sredstvoId"], predmet: sredstvo, trajno: true },
  amortizacija_proknjizi: {
    uputa: "Knjiži amortizaciju do kraja zadanog mjeseca. Izračun prije toga pokazuje amortizacija_pripremi", bez: ["ukupno"],
    pocetno: async ({ knjige }, u) => (u.mjesec ? { ukupno: (await pripremiAmortizaciju(knjige, u.mjesec)).ukupno } : {}),
    napomene: async (_, u) => { const upozorenja: string[] = []; upozorenja.push(`Ukupno se knjiži ${ispisi(u.ukupno ?? 0)} EUR`); return upozorenja; },
  },
  izlaz_proknjizi: { uputa: "Isknjižava sredstvo zbog prodaje, rashoda, darovanja ili manjka. Knjiženje prije toga pokazuje izlaz_pripremi", kljuc: ["sredstvoId"], predmet: sredstvo },
  roba_ponisti: {
    uputa: "Poništava dokument skladišta iza kojeg nema novijih za istu robu, uz datum i razlog", kljuc: ["dokumentId"], trajno: true, predmet: async ({ knjige }, u) => postoji(await knjige.robni(u.dokumentId)).oznaka,
  },

  radnik_spremi: {
    uputa: "Mijenja podatke osobe: id iz radnici_popis ili osobe_popis i samo ono što se mijenja. Podaci za obračun idu u placa, a za osobu koja nije zaposlena u isplata. Nove osobe predlažu radnici_predlozi i osobe_predlozi",
    kljuc: ["id"], novi: "radnici_predlozi ili osobe_predlozi", osobno: true, predmet: osoba,
    sada: async ({ knjige }, u) => {
      const o = postoji((await knjige.osobe()).find((x) => x.id === u.id));
      return { ...o, ...(u.placa && { placa: o }), ...(u.isplata && { isplata: o }), ...(u.kadrovski && { kadrovski: (await knjige.kadrovski()).find((x) => x.radnikId === u.id)?.podaci ?? PRAZNI }) };
    },
  },
  radnik_obrisi: { uputa: "Briše osobu koja nije ni u jednom obračunu ni evidenciji", kljuc: ["radnikId"], osobno: true, trajno: true, predmet: osoba },
  kadrovski_spremi: {
    uputa: "Kadrovska evidencija radnika: radnikId iz radnici_popis i samo ono što se mijenja. Što nedostaje pokazuje kadrovska_pregled", kljuc: ["radnikId"], osobno: true, predmet: osoba,
    sada: async ({ knjige }, u) => { postoji((await knjige.radnici()).find((r) => r.id === u.radnikId)); return ((await knjige.kadrovski()).find((x) => x.radnikId === u.radnikId)?.podaci ?? PRAZNI) as unknown as Zapis; },
  },
  odsutnost_obrisi: {
    uputa: "Briše odsutnost: odsutnostId iz odsutnosti_popis", kljuc: ["odsutnostId"], osobno: true, trajno: true,
    predmet: async (k, u) => { const o = postoji((await k.knjige.odsutnosti()).find((x) => x.id === u.odsutnostId)); return `${await osoba(k, { radnikId: o.radnikId })}, ${ispisiDatum(o.od)} – ${ispisiDatum(o.do)}`; },
  },
  radni_mjesec_otvori: { uputa: "Ponovno otvara potvrđenu evidenciju radnog vremena jednog radnika radi ispravka", kljuc: ["radnikId"], osobno: true, predmet: osoba },
  placa_obrisi: { uputa: "Briše nacrt obračuna plaće: placaId iz place_popis", kljuc: ["placaId"], trajno: true, predmet: async ({ knjige }, u) => postoji((await knjige.place()).find((p) => p.id === u.placaId)).mjesec },
  isplata_obrisi: {
    uputa: "Briše nacrt isplate dobiti ili honorara: isplataId iz isplate_popis", kljuc: ["isplataId"], trajno: true,
    predmet: async ({ knjige }, u) => { const { podaci: p } = postoji((await knjige.isplate()).find((i) => i.id === u.isplataId)); return `${VRSTE_ISPLATA[p.vrsta].naziv}, ${ispisiDatum(p.datumIsplate)}`; },
  },
  osobni_podaci_spremi: { uputa: "Osobni podaci pojedinca. Ime i OIB vrijede i na popisu klijenata, a ostalo ide na JOPPD i godišnji porez. Pošaljite samo ono što se mijenja", osobno: true, sada: async ({ knjige }) => await knjige.osobniPodaci() as Zapis | null },
  dohodak_spremi: {
    uputa: "Primici, uzdržavani članovi i olakšice za godišnji porez na dohodak. Pošaljite godinu i samo ono što se mijenja. Popisi primici i uzdrzavani zamjenjuju se cijeli, pa prvo pročitajte dohodak_godina i pošaljite i ono što ostaje. Domaće iznose uzmite iz potvrde isplatitelja ili iz ePorezne, a ne iz neta",
    kljuc: ["godina"], osobno: true, predmet: async (_, u) => String(u.godina), sada: async ({ knjige }, u) => (u.godina ? await knjige.godisnjiDohodak(u.godina) as Zapis | null : null), pocetno: async () => ({ ...PRAZAN_DOHODAK }),
  },

  putni_ponisti: { uputa: "Poništava izdan putni nalog, uz razlog. Broj ostaje u nizu", kljuc: ["nalogId"], predmet: putni, trajno: true },
  putni_obrisi: { uputa: "Briše nacrt putnog naloga", kljuc: ["nalogId"], predmet: putni, trajno: true },
  kalendar_postavke_spremi: { uputa: "Način oporezivanja i dodatne obveze po kojima se računaju rokovi. Popis dodatne zamjenjuje se cijeli", sada: async ({ knjige }) => (await postavkeKalendara(knjige)).postavke },
  rok_oznaci: { uputa: "Označava da je obveza iz kalendara obavljena, ili to poništava. kljuc je iz alata kalendar, a za podsjetnik podsjetnik: i njegov id. Ništa ne predaje" },
  podsjetnik_spremi: { uputa: "Novi podsjetnik u kalendaru klijenta" },
  podsjetnik_obrisi: { uputa: "Briše podsjetnik: podsjetnikId iz alata kalendar", kljuc: ["podsjetnikId"], predmet: async ({ knjige }, u) => postoji((await knjige.podsjetnici({ od: "0001-01-01", do: "9999-12-31" })).find((p) => p.id === u.podsjetnikId)).tekst },
  proracun_oznake_spremi: { uputa: "Izvori, aktivnosti i pravila rasporeda. Svaki popis koji pošaljete zamjenjuje se cijeli", sada: async ({ knjige }) => await knjige.postavkeProracuna() as unknown as Zapis },
  raspored_po_pravilima: { uputa: "Raspoređuje sve stavke godine za koje postoji pravilo iz proracun_oznake" },
  plan_obrisi: { uputa: "Briše prijedlog financijskog plana koji nije donesen: planId iz planovi_popis", kljuc: ["planId"], trajno: true },
  ulaganje_spremi: {
    uputa: "Mijenja kupnju ili prodaju: id iz ulaganja_popis i samo ono što se mijenja. Nove predlaže ulaganja_predlozi", kljuc: ["id"], novi: "ulaganja_predlozi", predmet: ulaganje,
    sada: async ({ knjige }, u) => postoji((await knjige.ulaganja()).find((x) => x.id === u.id)),
  },
  primitak_spremi: {
    uputa: "Mijenja dividendu ili kamatu: id iz primici_godina i samo ono što se mijenja. Nove predlaže primici_predlozi", kljuc: ["id"], novi: "primici_predlozi", predmet: primitak,
    sada: async ({ knjige }, u) => postoji((await knjige.primiciKapitala()).find((x) => x.id === u.id)),
  },
  primitak_obrisi: { uputa: "Briše dividendu ili kamatu", kljuc: ["primitakId"], predmet: primitak, trajno: true },
  ulaganje_obrisi: { uputa: "Briše kupnju ili prodaju", kljuc: ["ulaganjeId"], predmet: ulaganje, trajno: true },
  nekretnina_spremi: { uputa: "Mijenja nekretninu: id iz najam_popis i samo ono što se mijenja. Popis turizam.godine zamjenjuje se cijeli. Nove predlaže nekretnine_predlozi", kljuc: ["id"], novi: "nekretnine_predlozi", predmet: najam, sada: zapisNajma },
  ugovor_najma_spremi: { uputa: "Mijenja ugovor o najmu: id iz najam_popis i samo ono što se mijenja. Popis promjene zamjenjuje se cijeli. Nove predlaže ugovori_najma_predlozi", kljuc: ["id"], novi: "ugovori_najma_predlozi", osobno: true, predmet: najam, sada: zapisNajma },
  najamnina_spremi: { uputa: "Mijenja uplaćenu najamninu: id iz najam_popis i samo ono što se mijenja. Nove predlaže najamnine_predlozi", kljuc: ["id"], novi: "najamnine_predlozi", predmet: najam, sada: zapisNajma },
  gost_spremi: { uputa: "Mijenja račun gostu ili proviziju platforme: id iz najam_popis i samo ono što se mijenja. Nove predlaže gosti_predlozi", kljuc: ["id"], novi: "gosti_predlozi", predmet: najam, sada: zapisNajma },
  najam_obrisi: { uputa: "Briše nekretninu, ugovor o najmu ili primitak: zapisId iz najam_popis. Prvo se briše ono što pripada zapisu", kljuc: ["zapisId"], predmet: najam, trajno: true },

  budzet_postavke_spremi: {
    uputa: "Kategorije kućnog proračuna, mjesečni plan i pravila raspoređivanja. Svaki popis koji pošaljete zamjenjuje se cijeli, pa krenite od budzet_postavke i zadržite oznake kategorija. Obrisanoj kategoriji promet ostaje neraspoređen",
    sada: async ({ knjige }) => await postavkeBudzeta(knjige) as unknown as Zapis,
  },
  budzet_racun_spremi: { uputa: "Mijenja naziv računa: racunId iz budzet_pregled", kljuc: ["racunId"], sada: racunBudzeta, predmet: async (k, u) => (await racunBudzeta(k, u)).naziv },
  budzet_stavka_dodaj: { uputa: "Trošak ili prihod kojeg nema na izvodu, na primjer plaćen gotovinom. Izvod dodajte s budzet_izvod_ucitaj ili budzet_izvod_dodaj" },
  budzet_stavka_obrisi: {
    uputa: "Briše stavku kućnog proračuna koju je osoba sama upisala: stavkaId iz budzet_stavke, s praznim izvodId", kljuc: ["stavkaId"], trajno: true,
    predmet: async ({ knjige }, u) => { const s = postoji((await knjige.stavkeBudzeta()).find((x) => x.id === u.stavkaId)); return `${s.opis ?? s.partner ?? ""}, ${ispisiDatum(s.datum)}, ${ispisi(s.iznos)}`; },
  },
  budzet_izvod_obrisi: {
    uputa: "Briše izvod iz kućnog proračuna i sav promet s njega: izvodId iz budzet_stavke", kljuc: ["izvodId"], trajno: true,
    predmet: async ({ knjige }, u) => { const i = postoji((await knjige.izvodiBudzeta()).find((x) => x.id === u.izvodId)); return `${postoji((await knjige.racuniBudzeta()).find((r) => r.id === i.racunId)).naziv}, ${ispisiDatum(i.od)} – ${ispisiDatum(i.do)}`; },
  },
  arhiv_spremi: {
    uputa: "Novi zapis u osobnom arhivu, ili uz id iz arhiv_popis izmjena postojećeg. Izvornik prvo spremite kao dokument, pa njegovu oznaku pošaljite u dokumenti. Iz ugovora i police upišite i zadnji dan za otkaz ili istek", kljuc: ["id"],
    sada: async ({ knjige }, u) => { if (!u.id) return null; const x = postoji((await knjige.arhiv()).find((y) => y.id === u.id)); return { ...x, dokumenti: x.dokumenti.map((d) => d.id) }; },
    predmet: async ({ knjige }, u) => (u.id ? postoji((await knjige.arhiv()).find((x) => x.id === u.id)).naziv : undefined),
    napomene: async ({ knjige }, u) => { const d = await knjige.dokumenti(); return ((u.dokumenti ?? []) as string[]).map((id) => `Izvornik: ${postoji(d.find((x) => x.id === id)).naziv}`); },
  },
  arhiv_obrisi: { uputa: "Briše zapis iz osobnog arhiva. Izvornici ostaju među dokumentima", kljuc: ["zapisId"], trajno: true, predmet: async ({ knjige }, u) => postoji((await knjige.arhiv()).find((x) => x.id === u.zapisId)).naziv },
  neto_imovina_spremi: {
    uputa: "Nova imovina ili dug, ili uz id iz neto_imovina izmjena. Popis vrijednosti zamjenjuje se cijeli, pa novu vrijednost dodajte uz ranije. Tržišnu vrijednost ulaganja upišite uz oznaku i broj komada", kljuc: ["id"],
    sada: async ({ knjige }, u) => (u.id ? postoji((await knjige.imovinaOsobe()).find((x) => x.id === u.id)) : null), predmet: async ({ knjige }, u) => (u.id ? postoji((await knjige.imovinaOsobe()).find((x) => x.id === u.id)).naziv : undefined),
  },
  neto_imovina_obrisi: { uputa: "Briše imovinu ili dug, sa svim ranijim vrijednostima", kljuc: ["imovinaId"], trajno: true, predmet: async ({ knjige }, u) => postoji((await knjige.imovinaOsobe()).find((x) => x.id === u.imovinaId)).naziv },
};

function postoji<X>(x: X | undefined | null): X & Zapis {
  if (!x) throw new Prekrsaj("KN007", "Zapis ne postoji");
  return x as X & Zapis;
}
const bezNista = (o: Zapis) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
async function temeljnica({ knjige }: UIzmjeni, u: Zapis) { const t = postoji(await knjige.temeljnica(u.temeljnicaId)); return `${t.broj}/${t.godina}, ${t.opis}`; }
async function prilog(k: UIzmjeni, u: Zapis) { return `${await temeljnica(k, u)}: ${postoji((await k.knjige.dokumenti()).find((d) => d.id === u.dokumentId)).naziv}`; }
async function partner({ knjige }: UIzmjeni, u: Zapis) { return postoji((await knjige.partneri()).find((p) => p.id === u.partnerId)).naziv; }
async function izvod({ knjige }: UIzmjeni, u: Zapis) { const i = postoji(await knjige.izvod(u.izvodId)); return `${i.broj}, ${ispisiDatum(i.od)} – ${ispisiDatum(i.do)}`; }
async function sredstvo({ knjige }: UIzmjeni, u: Zapis) { return postoji((await knjige.sredstva()).find((s) => s.id === (u.id ?? u.sredstvoId))).naziv; }
async function osoba({ knjige }: UIzmjeni, u: Zapis) { const o = postoji((await knjige.osobe()).find((x) => x.id === (u.id ?? u.radnikId))); return `${o.ime} ${o.prezime}`; }
async function putni({ knjige }: UIzmjeni, u: Zapis) { const p = postoji((await knjige.putni()).find((x) => x.id === u.nalogId)); return [p.oznaka, p.nalog.odrediste].filter(Boolean).join(", "); }
async function primitak({ knjige }: UIzmjeni, u: Zapis) { const x = postoji((await knjige.primiciKapitala()).find((y) => y.id === (u.id ?? u.primitakId))); return `${x.naziv ?? x.oznaka ?? VRSTE_KAPITALA[x.vrsta].naziv}, ${ispisiDatum(x.datum)}`; }
async function racunBudzeta({ knjige }: UIzmjeni, u: Zapis) { return postoji((await knjige.racuniBudzeta()).find((x) => x.id === u.racunId)); }
async function ulaganje({ knjige }: UIzmjeni, u: Zapis) { const x = postoji((await knjige.ulaganja()).find((y) => y.id === (u.id ?? u.ulaganjeId))); return `${x.oznaka}, ${ispisiDatum(x.datum)}`; }

async function zapisNajma({ knjige }: UIzmjeni, u: Zapis) { const n = await knjige.najam(); return postoji([...n.nekretnine, ...n.ugovori, ...n.primici.map((p) => ({ ...p, ugovorId: p.zaId, nekretninaId: p.zaId }))].find((x) => x.id === (u.id ?? u.zapisId))); }
async function najam(k: UIzmjeni, u: Zapis) { const x = await zapisNajma(k, u) as Zapis; return String(x.naziv ?? x.najmoprimac ?? [x.oznaka, ispisiDatum(x.datum as string)].filter(Boolean).join(", ")); }

const imena = (o: Record<string, { naziv: string }>) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x.naziv]));
export const NAZIVI_IZBORA: NaziviIzbora = {
  nacin: { ...NACINI_ISPRAVKA, ...NACINI_PLACANJA }, tko: UZDRZAVANI, metoda: METODE, potvrda: POTVRDE_POREZA,
  razdobljePdv: { mjesec: "Mjesečno", tromjesecje: "Tromjesečno" }, iskljuceni: MODULI, plan: imena(GOTOVI_PLANOVI), pdv: imena(VRSTE_PDV), skupina: imena(SKUPINE), razlog: RAZLOZI, uloge: ULOGE, invalidnost: imena(INVALIDNOST),
  vrsta: { ...VRSTE_ULAGANJA, ...VRSTE_KATEGORIJA, ...VRSTE_ARHIVA, ...imena(VRSTE_IMOVINE), ...VRSTE_NEKRETNINA, ...VRSTE_PRIMITAKA_NAJMA, ...imena(VRSTE_PRIMITAKA), ...imena(VRSTE_KAPITALA), uplatnica: "Uplatnica", isplatnica: "Isplatnica", ...imena(DOKUMENTI_RGFI) }, ugovor: VRSTE_UGOVORA, oblik: OBLICI, dodatne: DODATNE, sifra: imena(NEOPOREZIVO),
  stanje: STANJA_DRUSTVA, donosi: DONOSI, kategorija: { ...KATEGORIJE, ...KATEGORIJE_TURIZMA }, jedinica: JEDINICE, namjena: imena(NAMJENE), svrha: SVRHE, nema: imena(SEKCIJE), autonomnost: AUTONOMNOST, vlasnistvo: VLASNISTVO, misljenje: MISLJENJA, standard: STANDARDI,
};
