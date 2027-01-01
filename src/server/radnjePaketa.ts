import { z } from "zod";
import type { Dokument, Knjige, Paket } from "../knjige.ts";
import { Prekrsaj } from "../knjige.ts";
import { type NoviPrijedlog, type PaketNaProvjeri, pregledajPaket, type PrijedlogPartnera, type PrijedlogTemeljnice, sadrzajPaketa } from "../paket.ts";
import { pravilaUvoza, primijeniPravila } from "../uvoz/pravila.ts";
import { KODIRANJA, procitajTablicu } from "../uvoz/tablica.ts";
import { uzOtpremu } from "../racuni.ts";
import { otpremaZa, otpremi } from "./otprema.ts";
import { iban, oblikRacuna } from "./radnjeRacuna.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { alat, centi, datum, eposta, eura as centiIzEura, konto, oib, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const eura = centiIzEura.describe("U eurima, na primjer 1250.5");
const neobvezno = (n: number) => z.string().trim().max(n).optional();
const uz = {
  dokumentId: z.uuid().optional().describe("Dokument u Aldu iz kojeg je podatak"),
  izvor: neobvezno(200).describe("Mjesto u dokumentu, na primjer 'stranica 2' ili 'redak 14'"),
  pitanje: neobvezno(500).describe("Što niste mogli sami odlučiti. Osoba to vidi istaknuto prije odobrenja"),
};
const partner = z.object({
  oznaka: tekst(60).describe("Šifra pod kojom ga spominju temeljnice u ovom paketu"), naziv: tekst(200), oib: oib.optional(), straniPorezniBroj: neobvezno(30),
  adresa: neobvezno(200), postanskiBroj: neobvezno(12), mjesto: neobvezno(100), drzava: z.string().trim().regex(/^[A-Z]{2}$/).optional(), email: eposta.optional(),
  iban: iban.optional(), potrosac: z.boolean().optional().describe("true za građanina koji kupuje za sebe. Njemu se račun fiskalizira"), ...uz,
});
const temeljnica = z.object({
  datum: datum.describe("Datum knjiženja. Određuje razdoblje i mora biti u otvorenom"),
  datumDokumenta: datum.optional().describe("Datum koji piše na dokumentu, i kad je iz ranijeg ili zaključenog razdoblja. Izostavite ga kad je isti kao datum knjiženja"), opis: tekst(500), isprava: tekst(100).describe("Broj računa, izvoda ili druge isprave"), izvorniBroj: neobvezno(60),
  prilozi: z.array(z.uuid()).min(1).max(100).optional().describe("Ostali dokumenti u Aldu koji se vežu uz temeljnicu, na primjer odluka ili ugovor. Dokument iz kojeg je knjiženje ide u dokumentId"),
  stavke: z.array(z.object({
    konto: konto.shape.broj, duguje: eura.optional(), potrazuje: eura.optional(),
    partner: neobvezno(60).describe("Oznaka partnera iz paketa, njegov OIB ili id iz partneri_popis"),
    veza: neobvezno(100).describe("Broj računa koji stavka otvara ili zatvara"), datumRacuna: datum.optional(), dospijece: datum.optional(),
    razlog: neobvezno(500).describe("Zašto taj konto"),
  })).min(2).max(1000), ...uz,
});

const uCijeli = (decimala: number, najvise: number, opis: string) => {
  const m = 10 ** decimala;
  return z.number().min(-najvise).max(najvise).refine((x) => Math.abs(x * m - Math.round(x * m)) < 1e-3, `Najviše ${decimala} decimale`).describe(opis).transform((x) => Math.round(x * m));
};
const racun = oblikRacuna({
  kolicina: uCijeli(3, 1e9, "Najviše tri decimale"), cijena: uCijeli(4, 1e8, "U eurima, najviše četiri decimale"), popust: uCijeli(2, 100, "Na primjer 10 za 10 %"), iznos: uCijeli(2, 1e10, "U eurima"),
});
const zaRacun = { partner: tekst(60).describe("Oznaka partnera iz paketa, njegov OIB ili id iz partneri_popis"), ...uz };

const ulazni = z.object({ ...racun.ulazni, ...zaRacun }), izlazni = z.object({ ...racun.izlazni, ...zaRacun });

const P = `${T}/paketi/:paketId`;
const paketId = z.uuid();
const uPaketu = { tvrtkaId, paketId };

async function nadji(knjige: Knjige, id: string): Promise<Paket> {
  const p = await knjige.paket(id);
  if (!p) throw new Prekrsaj("KN007", "Paket ne postoji");
  return p;
}

async function poznatiPartneri(knjige: Knjige, paket: Paket, novi: PrijedlogPartnera[]) {
  const postojeci = new Map((await knjige.partneri()).flatMap((x) => [x.id, x.oib].flatMap((o) => (o ? [[o, x] as const] : []))));
  const uPaketu = new Map([...paket.prijedlozi.flatMap((p) => (p.vrsta === "partner" ? [p.podaci] : [])), ...novi].flatMap((x) => [x.oznaka, x.oib].flatMap((o) => (o ? [[o, x] as const] : []))));
  return (oznaka: string | undefined) => {
    if (!oznaka) return {};
    const { naziv = oznaka, oib, adresa, postanskiBroj, mjesto, drzava, iban: racun, email } = uPaketu.get(oznaka) ?? {}, ima = postojeci.get(oznaka) ?? (oib && postojeci.get(oib));
    return ima ? { partnerId: ima.id, partnerNaziv: ima.naziv } : { partnerNaziv: naziv, noviPartner: { naziv, oib, adresa, postanskiBroj, mjesto, drzava, iban: racun, email } };
  };
}

async function zaIzmjenu(knjige: Knjige, paketId: string, rb: number) {
  const paket = await nadji(knjige, paketId), u = paket.prijedlozi.filter((p) => !p.izostavljen), t = paket.prijedlozi.find((p) => p.rb === rb);
  if (t?.vrsta !== "temeljnica") throw new Prekrsaj("KN007", "Temeljnica ne postoji");
  const postojeci = await knjige.partneri(), oznake = new Map<string, string>(postojeci.flatMap((x) => [[x.id, x.id], ...(x.oib ? [[x.oib, x.id]] : [])] as [string, string][]));
  const partneri: { id: string; naziv: string; oib?: string }[] = [], imaKonto = new Set((await knjige.konta()).map((k) => k.broj));
  for (const p of u) if (p.vrsta === "partner") {
    const { oznaka, naziv, oib } = p.podaci, ima = oib && oznake.get(oib);
    if (!ima) partneri.push({ id: oznaka, naziv, oib });
    oznake.set(oznaka, ima || oznaka);
    if (oib) oznake.set(oib, ima || oznaka);
  }
  return {
    temeljnica: { ...t.podaci, stavke: t.podaci.stavke.map((s) => ({ ...s, partner: s.partner && oznake.get(s.partner) })) }, partneri,
    konta: u.flatMap((p) => (p.vrsta === "konto" && !imaKonto.has(p.podaci.broj) ? [p.podaci] : [])),
  };
}

const NAJVISE_ZA_POPIS = 300;
export async function paketiNaProvjeri(knjige: Knjige): Promise<PaketNaProvjeri[]> {
  const paketi = (await knjige.paketi()).filter((p) => p.stanje === "predan" || (p.stanje === "priprema" && p.prijedloga)), partneri = paketi.length ? await knjige.partneri() : [], postavke = paketi.length ? await knjige.postavke() : null;
  return Promise.all(paketi.map(async (p) => {
    const cijeli = p.prijedloga <= NAJVISE_ZA_POPIS ? await knjige.paket(p.id) : null;
    return { ...p, ...(cijeli ? sadrzajPaketa(cijeli, partneri, postavke) : { jedini: null, iznos: null, pitanje: null }) };
  }));
}

async function sazetak(knjige: Knjige, id: string) {
  const { prijedlozi, ...paket } = await nadji(knjige, id), odluceno = paket.stanje === "odobren" || paket.stanje === "odbacen";
  const p = odluceno ? null : (await pregledajPaket(knjige, { ...paket, prijedlozi })).pregled;
  const dokumenti = new Map((await knjige.dokumenti()).map((d) => [d.id, d.naziv]));
  return {
    ...paket, ...sadrzajPaketa({ ...paket, prijedlozi }, await knjige.partneri(), await knjige.postavke()),
    dokumenti: [...new Set(prijedlozi.flatMap((x) => x.dokumentId ?? []))].map((d) => ({ id: d, naziv: dokumenti.get(d) })),
    pregled: p && {
      ...p, brojGresaka: p.greske.length, brojUpozorenja: p.upozorenja.length, brojRazlika: p.salda.length,
      greske: p.greske.slice(0, 50), upozorenja: p.upozorenja.slice(0, 50), salda: p.salda.slice(0, 200),
    },
  };
}

export const radnjePaketa: Radnja[] = [
  alat("dokument_pregledaj", "Prvih nekoliko redaka tablice iz dokumenta (.xlsx, .csv, .txt, .dbf), da se vidi što je u kojem stupcu. Tražite samo koliko treba za pravila uvoza", "GET",
    `${T}/dokumenti/:dokumentId/pregled`, "cita",
    z.object({
      tvrtkaId, dokumentId: z.uuid(), list: neobvezno(200), od: z.coerce.number().int().min(1).default(1).describe("Broj prvog retka"),
      koliko: z.coerce.number().int().min(1).max(100).default(15), kodiranje: z.enum(KODIRANJA).optional().describe("Ako su č, ć, š, ž krivi. Stari DOS programi koriste cp852"),
      razdjelnik: z.string().min(1).max(3).optional(),
    }),
    async ({ knjige }, u) => {
      const d = await knjige.dokument(u.dokumentId);
      if (!d) throw new Prekrsaj("KN007", "Dokument ne postoji");
      const listovi = await procitajTablicu(d.naziv, d.sadrzaj, u), l = u.list ? listovi.find((x) => x.naziv === u.list) : listovi[0];
      if (!l) throw new Prekrsaj("KN007", `Nema tog lista. Postoje: ${listovi.map((x) => x.naziv).join(", ")}`);
      return {
        naziv: d.naziv, listovi: listovi.map((x) => ({ naziv: x.naziv, redaka: x.redovi.length })), list: l.naziv,
        redovi: l.redovi.slice(u.od - 1, u.od - 1 + u.koliko).map((celije, i) => ({ redak: u.od + i, celije })),
      };
    }),

  alat("paketi_popis", "Paketi prijedloga i njihovo stanje: priprema, predan, odobren ili odbacen", "GET", `${T}/paketi`, "cita", z.object({ tvrtkaId }),
    ({ knjige }) => knjige.paketi()),
  alat("paket_pregledaj", "Stanje paketa: zbrojevi, greške, upozorenja, razlike prema kontrolnim saldima i komentar osobe", "GET", P, "cita", z.object(uPaketu),
    ({ knjige }, u) => sazetak(knjige, u.paketId)),
  alat("paket_prijedlozi", "Sadržaj paketa po stranicama", "GET", `${P}/prijedlozi`, "cita",
    z.object({
      ...uPaketu, vrsta: z.enum(["konto", "partner", "temeljnica", "racun", "saldo"]).default("temeljnica"), samo: z.enum(["sve", "pitanja", "greske", "izostavljeno"]).default("sve"),
      preskoci: z.coerce.number().int().min(0).default(0), koliko: z.coerce.number().int().min(1).max(100).default(25),
    }),
    async ({ knjige }, u) => {
      const p = await nadji(knjige, u.paketId);
      const nalazi = new Map<number, string[]>();
      if (p.stanje === "priprema" || p.stanje === "predan") {
        const { pregled } = await pregledajPaket(knjige, p);
        for (const g of pregled.greske) if (g.rb !== undefined) nalazi.set(g.rb, [...(nalazi.get(g.rb) ?? []), g.poruka]);
      }
      const svi = p.prijedlozi.filter((x) => x.vrsta === u.vrsta
        && (u.samo === "sve" || (u.samo === "pitanja" ? !!x.pitanje : u.samo === "greske" ? nalazi.has(x.rb) : x.izostavljen)));
      const prijedlozi = svi.slice(u.preskoci, u.preskoci + u.koliko).map((x) => ({ ...x, greske: nalazi.get(x.rb) ?? [] }));
      const spomenuti = new Set(prijedlozi.flatMap((x) => (x.vrsta === "racun" ? [x.podaci.partner] : x.vrsta === "temeljnica" ? x.podaci.stavke.flatMap((s) => s.partner ?? []) : [])));
      const nazivi = new Map<string, string>();
      if (spomenuti.size) {
        for (const x of await knjige.partneri()) for (const o of [x.id, x.oib]) if (o) nazivi.set(o, x.naziv);
        for (const x of p.prijedlozi) if (x.vrsta === "partner") for (const o of [x.podaci.oznaka, x.podaci.oib]) if (o) nazivi.set(o, x.podaci.naziv);
      }
      return { ukupno: svi.length, prijedlozi, partneri: Object.fromEntries([...spomenuti].map((o) => [o, nazivi.get(o) ?? o])) };
    }),
  alat("paket_otvori", "Otvara novi paket prijedloga. Jedan posao je jedan paket, na primjer jedan prijenos ili jedna hrpa računa", "POST", `${T}/paketi`, "predlaze",
    z.object({
      tvrtkaId, naziv: tekst(200), napomena: neobvezno(2000).describe("Što ste napravili i na što osoba treba paziti"),
      program: neobvezno(60).describe("Samo kod prijenosa knjiga iz drugog programa: naziv programa. Tada su dopušteni negativni iznosi"),
    }),
    async ({ knjige, korisnik }, u) => ({ paketId: await knjige.otvoriPaket({ naziv: u.naziv, napomena: u.napomena || undefined, program: u.program || undefined }, korisnik.id) })),
  alat("paket_dodaj", "Dodaje prijedloge u paket koji je u pripremi. Za tablice s mnogo redaka koristite paket_uvezi. " + UZ_DOPUNU + ". Takav račun ili temeljnica čeka zasebno, a ostalo iz paketa može dalje", "POST", `${P}/dodaj`, "predlaze",
    z.object({
      ...uPaketu, konta: z.array(konto.extend(uz)).max(500).default([]), partneri: z.array(partner).max(200).default([]), temeljnice: z.array(opusti(temeljnica).extend({ dopunaId })).max(200).default([]),
      ulazniRacuni: z.array(opusti(ulazni).extend({ dopunaId })).max(200).default([]).describe("Računi dobavljača. Aldo ih sam knjiži, pa za njih ne dodajte temeljnicu"),
      izlazniRacuni: z.array(opusti(izlazni).extend({ dopunaId })).max(200).default([]).describe("Računi kupcima. Broj dobiju kad ih osoba odobri. Aldo ih sam knjiži"),
      salda: z.array(z.object({ naDan: datum, konto: konto.shape.broj, saldo: eura, ...uz })).max(500).default([]).describe("Kontrolna salda iz starog programa. Dugovni saldo je pozitivan"),
    }),
    async ({ knjige, korisnik }, u) => {
      const paket = await nadji(knjige, u.paketId), partneri = await poznatiPartneri(knjige, paket, u.partneri);
      const opis = (x: { pitanje?: string; dokumentId?: string; partner?: string }) => ({ podaci: { ...x, ...partneri(x.partner) }, pitanje: x.pitanje || undefined, dokumentId: x.dokumentId });
      const ulazniRacuni = await razvrstaj(knjige, korisnik.id, "ulazni", ulazni, u.ulazniRacuni, { opis }), izlazniRacuni = await razvrstaj(knjige, korisnik.id, "izlazni", izlazni, u.izlazniRacuni, { opis });
      const temeljnice = await razvrstaj(knjige, korisnik.id, "temeljnica", temeljnica, u.temeljnice, {
        jos: (t) => (t.stavke ?? []).flatMap((y, i) => (y.duguje === undefined && y.potrazuje === undefined ? [`stavke.${i + 1}.iznos`] : [])),
        opis: (t) => ({ podaci: { ...t, stavke: (t.stavke ?? []).map((y) => ({ ...y, ...partneri(y.partner) })) }, pitanje: t.pitanje || undefined, dokumentId: t.dokumentId }),
      });
      const s = <V>({ dokumentId, izvor, pitanje, ...podaci }: V & { dokumentId?: string; izvor?: string; pitanje?: string }) =>
        ({ podaci, dokumentId, izvor: izvor || undefined, pitanje: pitanje || undefined });
      const p = [
        ...u.konta.map((x) => ({ vrsta: "konto", ...s(x) })),
        ...u.partneri.map((x) => ({ vrsta: "partner", ...s(x) })),
        ...temeljnice.puni.map((x) => ({ vrsta: "temeljnica", ...s(x) })),
        ...ulazniRacuni.puni.map((x) => ({ vrsta: "racun", ...s({ ...x, smjer: "ulazni" }) })),
        ...izlazniRacuni.puni.map((x) => ({ vrsta: "racun", ...s({ ...x, smjer: "izlazni" }) })),
        ...u.salda.map((x) => ({ vrsta: "saldo", ...s(x) })),
      ] as NoviPrijedlog[];
      const nepotpunih = u.temeljnice.length + u.ulazniRacuni.length + u.izlazniRacuni.length - temeljnice.puni.length - ulazniRacuni.puni.length - izlazniRacuni.puni.length;
      if (!p.length && !nepotpunih) throw new Prekrsaj("KN004", "Nema ništa za dodati");
      if (nepotpunih && paket.program) throw new Prekrsaj("KN004", `Prijenos iz drugog programa mora biti potpun, a nepotpunih zapisa ima ${nepotpunih}`);
      const prilozi = new Set(u.temeljnice.flatMap((t) => t.prilozi ?? [])), svi = prilozi.size ? new Map((await knjige.dokumenti()).map((d) => [d.id, d])) : new Map<string, Dokument>();
      if ([...prilozi].some((d) => !svi.has(d))) throw new Prekrsaj("KN007", "Dokument ne postoji");
      if (p.length) await knjige.dodajUPaket(u.paketId, p);
      for (const d of prilozi) if (["ceka", "pitanje"].includes(svi.get(d)!.stanje)) await knjige.oznaciDokument(d, { stanje: "spremljen", biljeska: "Priloženo uz prijedlog temeljnice" });
      const zaDopunu = [...await ulazniRacuni.spremi(), ...await izlazniRacuni.spremi(), ...await temeljnice.spremi()];
      return uzDopune(await sazetak(knjige, u.paketId), zaDopunu);
    }),
  alat("paket_uvezi", "Prenosi sve retke tablice iz dokumenta u paket prema pravilima. Prvo pozovite s proba: true i provjerite primjere", "POST", `${P}/uvezi`, "predlaze",
    z.object({ ...uPaketu, dokumentId: z.uuid(), kodiranje: z.enum(KODIRANJA).optional(), razdjelnik: z.string().min(1).max(3).optional(), pravila: pravilaUvoza, proba: z.boolean().describe("true ništa ne sprema") }),
    async ({ knjige }, u) => {
      await nadji(knjige, u.paketId);
      const d = await knjige.dokument(u.dokumentId);
      if (!d) throw new Prekrsaj("KN007", "Dokument ne postoji");
      const tablica = await procitajTablicu(d.naziv, d.sadrzaj, u);
      let i;
      try {
        i = primijeniPravila(tablica, u.pravila, { id: u.dokumentId });
      } catch (e) {
        throw new Prekrsaj("KN004", (e as Error).message, { cause: e });
      }
      const ishod = { redaka: i.redaka, preskoceno: i.preskoceno, prijedloga: i.prijedlozi.length, brojGresaka: i.greske.length, greske: i.greske.slice(0, 20) };
      if (u.proba) return { ...ishod, spremljeno: false, primjeri: i.prijedlozi.slice(0, 3) };
      if (i.greske.length || !i.prijedlozi.length) return { ...ishod, spremljeno: false, poruka: i.greske.length ? "Ništa nije spremljeno dok ima redaka s greškom" : "Nema redaka za prijenos" };
      await knjige.dodajUPaket(u.paketId, i.prijedlozi);
      return { ...ishod, spremljeno: true, paket: await sazetak(knjige, u.paketId) };
    }),
  alat("paket_ukloni", "Uklanja prijedloge iz paketa u pripremi: zadane redne brojeve, sve iz jednog dokumenta ili sve", "POST", `${P}/ukloni`, "predlaze",
    z.object({ ...uPaketu, rb: z.array(z.int().min(1)).max(10_000).optional(), dokumentId: z.uuid().optional(), sve: z.boolean().default(false) }),
    async ({ knjige }, u) => {
      const p = await nadji(knjige, u.paketId);
      if (!u.sve && !u.rb && !u.dokumentId) throw new Prekrsaj("KN004", "Zadajte rb, dokumentId ili sve");
      const rb = u.sve ? undefined : [...(u.rb ?? []), ...p.prijedlozi.filter((x) => u.dokumentId && x.dokumentId === u.dokumentId).map((x) => x.rb)];
      return { uklonjeno: await knjige.ukloniIzPaketa(u.paketId, rb) };
    }),
  alat("paket_predaj", "Predaje paket osobi na provjeru u Aldu. Prije toga ispravite greške iz paket_pregledaj. Nakon predaje paket se ne mijenja dok ga osoba ne vrati", "POST", `${P}/predaj`, "predlaze",
    z.object(uPaketu),
    async ({ knjige }, u) => {
      await knjige.predajPaket(u.paketId);
      return sazetak(knjige, u.paketId);
    }),

  radnja("paket_izostavi", "Osoba izostavlja ili vraća jedan prijedlog", "POST", `${P}/izostavi`, "knjizi", z.object({ ...uPaketu, rb: z.int(), izostavi: z.boolean() }),
    ({ knjige }, u) => knjige.izostaviPrijedlog(u.paketId, u.rb, u.izostavi)),
  radnja("paket_temeljnica", "Predložena temeljnica s kontima i partnerima iz paketa, za izmjenu", "GET", `${P}/temeljnice/:rb`, "knjizi", z.object({ ...uPaketu, rb: z.coerce.number().int().min(1) }),
    ({ knjige }, u) => zaIzmjenu(knjige, u.paketId, u.rb)),
  radnja("paket_temeljnica_spremi", "Osoba mijenja predloženu temeljnicu prije odobrenja", "POST", `${P}/temeljnice/:rb`, "knjizi",
    z.object({
      ...uPaketu, rb: z.coerce.number().int().min(1), datum, datumDokumenta: datum.optional(), opis: tekst(500), isprava: tekst(100),
      stavke: z.array(z.object({ konto: konto.shape.broj, duguje: centi.optional(), potrazuje: centi.optional(), partner: tekst(60).optional(), veza: tekst(200).optional(), datumRacuna: datum.optional(), dospijece: datum.optional(), razlog: tekst(500).optional() })).min(2).max(1000),
    }),
    async ({ knjige }, { tvrtkaId: _, paketId, rb, ...n }) => {
      const p = (await nadji(knjige, paketId)).prijedlozi.find((x) => x.rb === rb);
      if (p?.vrsta !== "temeljnica") throw new Prekrsaj("KN007", "Temeljnica ne postoji");
      await knjige.izmijeniPrijedlog(paketId, rb, { ...p.podaci, ...n, datumDokumenta: n.datumDokumenta } satisfies PrijedlogTemeljnice);
    }),
  radnja("paket_vrati", "Vraća paket agentu s komentarom", "POST", `${P}/vrati`, "knjizi", z.object({ ...uPaketu, komentar: tekst(2000) }),
    ({ knjige }, u) => knjige.vratiPaket(u.paketId, u.komentar)),
  radnja("paket_odbaci", "Odbacuje paket. U knjige ne ulazi ništa", "POST", `${P}/odbaci`, "knjizi", z.object(uPaketu),
    ({ knjige, korisnik }, u) => knjige.odbaciPaket(u.paketId, korisnik.id)),
  radnja("paket_odobri", "Knjiži cijeli paket", "POST", `${P}/odobri`, "knjizi", z.object(uPaketu),
    async ({ ured, knjige, korisnik }, u) => {
      const { pregled, zaUpis } = await pregledajPaket(knjige, await nadji(knjige, u.paketId));
      if (pregled.greske.length) throw new Prekrsaj("KN004", `Paket ima grešku: ${pregled.greske[0]!.poruka}`);
      const otprema = await otpremaZa(ured, u.tvrtkaId, korisnik);
      await knjige.odobriPaket(u.paketId, korisnik.id, { ...zaUpis, racuni: zaUpis.racuni.map((r) => uzOtpremu(r, otprema)) });
      const novi = [...await knjige.bezJira(), ...(await knjige.otvoreniERacuni()).filter((x) => x.stanje === "ceka").map((x) => ({ ...x, greska: x.opis }))].filter((x) => !x.greska);
      for (const r of novi.slice(0, 20)) if (!(await otpremi(ured, u.tvrtkaId, r.id))) break;
    }),
];
