import { z } from "zod";
import { dodajIzvod, izdajNalog, kontoRacuna, type NoviIzvod, predloziPonovno, pregledajBlagajnu, pregledajIzvod, proknjiziIzvod, rasporedi, stornirajNalog } from "../izvodi.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { procitajCamt } from "../uvoz/izvod.ts";
import { alat, centi, datum, eura, konto, neobvezno, type Radnja, radnja, razdoblje, T, tekst, tvrtkaId } from "./radnja.ts";
import { iban } from "./radnjeRacuna.ts";

const I = `${T}/izvodi/:izvodId`, naIzvodu = { tvrtkaId, izvodId: z.uuid() }, brojKonta = konto.shape.broj;
const dijelovi = (iznos: z.ZodType<number>) => z.array(z.object({
  konto: brojKonta.describe("Protukonto, a ne račun u banci"), partnerId: z.uuid().optional(), veza: neobvezno(200).describe("Račun koji se zatvara, točno kao veza u otvorene_stavke"),
  iznos: iznos.describe("Predznak kao na izvodu: priljev je pozitivan, odljev negativan"),
}));
const raspored = (iznos: z.ZodType<number>) => z.array(z.object({
  rb: z.int().min(1), dijelovi: dijelovi(iznos).max(200).describe("Zbroj mora biti jednak iznosu stavke. Prazno briše raspored"),
  temeljnicaId: z.uuid().optional().describe("Temeljnica kojom je stavka već proknjižena. Tada su dijelovi prazni i stavka se ne knjiži ponovno"), razlog: neobvezno(300).describe("Kratko, zašto baš tako"),
  provjeri: z.boolean().optional().describe("true ako niste sigurni, pa osoba treba pogledati"),
})).min(1).max(2000);
const kontoBanke = brojKonta.optional().describe("Konto na kojem se vodi račun u banci. Treba samo kad ishod vrati IBAN u trebaKonto");

async function dodajSve(knjige: Knjige, korisnikId: string, izvodi: NoviIzvod[], uz: { konto?: string; dokumentId?: string }) {
  const postoje = new Set((await knjige.izvodi()).map(oznaka)), novi = izvodi.filter((i) => !postoje.has(oznaka(i))).sort((a, b) => a.do.localeCompare(b.do));
  const dodani = [], konta = new Map<string, string | undefined>();
  for (const { iban } of novi) if (!konta.has(iban)) konta.set(iban, await kontoRacuna(knjige, iban));
  const nepoznat = novi.find((i) => !konta.get(i.iban))?.iban;
  if (nepoznat && uz.konto) konta.set(nepoznat, uz.konto);
  for (const i of novi) {
    const konto = konta.get(i.iban);
    if (!konto) continue;
    const id = await dodajIzvod(knjige, korisnikId, i, { konto, dokumentId: uz.dokumentId }), { stavaka, bezKonta, zaProvjeru, vecProknjizeno } = (await knjige.izvod(id))!;
    dodani.push({ id, broj: i.broj, iban: i.iban, stavaka, bezKonta, zaProvjeru, vecProknjizeno });
  }
  return { dodani, vecPostoji: izvodi.length - novi.length, trebaKonto: [...konta].filter(([, k]) => !k).map(([iban]) => iban) };
}
const oznaka = (i: { iban: string; broj: string; do: string }) => `${i.iban}/${i.do.slice(0, 4)}/${i.broj}`;

export const radnjeIzvoda: Radnja[] = [
  alat("izvodi_popis", "Izvodi banke, najnoviji prvi: koliko stavki još nema konto, koliko ih treba provjeriti i koliko ih je već u knjigama. Izvodu koji je gotov ne treba ništa", "GET", `${T}/izvodi`, "cita", z.object({ tvrtkaId }),
    ({ knjige }) => knjige.izvodi()),
  alat("izvod_pregledaj", "Jedan izvod sa svim stavkama, predloženim kontima i upozorenjima. Stavka s temeljnicom već je u knjigama. Ako prepoznato nije prazno, pozovite izvod_predlozi", "GET", I, "cita",
    z.object({ ...naIzvodu, samo: z.enum(["nerijeseno"]).optional().describe("Vraća samo stavke bez konta i one za provjeru") }),
    async ({ knjige }, u) => {
      const i = await pregledajIzvod(knjige, u.izvodId);
      return u.samo ? { ...i, stavke: i.stavke.filter((s) => !s.raspored || s.raspored.provjeri) } : i;
    }),
  alat("izvod_ucitaj", "Čita izvod banke u formatu camt.053 (XML) iz dokumenta u Aldu i predlaže knjiženje. Izvod u drugom obliku pročitajte sami i pošaljite kroz izvod_dodaj", "POST", `${T}/izvodi/ucitaj`, "predlaze",
    z.object({ tvrtkaId, dokumentId: z.uuid(), konto: kontoBanke }),
    async ({ knjige, korisnik }, u) => {
      const d = await knjige.dokument(u.dokumentId);
      if (!d) throw new Prekrsaj("KN007", "Dokument ne postoji");
      return dodajSve(knjige, korisnik.id, procitajCamt(d.sadrzaj), u);
    }),
  alat("izvod_dodaj", "Upisuje izvod koji ste pročitali iz PDF-a, tablice ili drugog oblika. Početno stanje i sve stavke moraju dati završno stanje. Aldo sam predloži konta, a ništa se ne knjiži", "POST", `${T}/izvodi`, "predlaze",
    z.object({
      tvrtkaId, konto: kontoBanke, dokumentId: z.uuid().optional().describe("Izvorni dokument u Aldu"), iban, broj: tekst(50).describe("Redni broj izvoda"), od: datum, do: datum, pocetno: eura, zavrsno: eura,
      stavke: z.array(z.object({
        datum, iznos: eura.describe("Priljev je pozitivan, odljev negativan"), partner: neobvezno(200), iban: neobvezno(40).describe("Račun druge strane"), poziv: neobvezno(50).describe("Poziv na broj"),
        opis: neobvezno(500), referenca: neobvezno(100),
      })).max(5000),
    }),
    async ({ knjige, korisnik }, { tvrtkaId: _, konto, dokumentId, ...i }) => dodajSve(knjige, korisnik.id, [i], { konto, dokumentId })),
  alat("izvod_rasporedi", "Zadaje konto, partnera i račun za stavke izvoda. Osoba to vidi i knjiži", "POST", `${I}/raspored-eura`, "predlaze", z.object({ ...naIzvodu, stavke: raspored(eura) }),
    async ({ knjige }, u) => {
      await rasporedi(knjige, u.izvodId, "agent", u.stavke);
      const { bezKonta, zaProvjeru } = (await knjige.izvod(u.izvodId))!;
      return { bezKonta, zaProvjeru };
    }),
  alat("izvod_predlozi", "Aldo označava stavke koje su već u knjigama i ponovno predlaže one bez konta, na primjer nakon što su upisani računi", "POST", `${I}/predlozi`, "predlaze", z.object(naIzvodu),
    async ({ knjige }, u) => ({ predlozeno: await predloziPonovno(knjige, u.izvodId) })),
  radnja("izvod_raspored", "Sprema raspored koji je unijela ili potvrdila osoba", "POST", `${I}/raspored`, "knjizi", z.object({ ...naIzvodu, stavke: raspored(centi) }),
    ({ knjige }, u) => rasporedi(knjige, u.izvodId, "osoba", u.stavke)),
  radnja("izvod_proknjizi", "Knjiži cijeli izvod", "POST", `${I}/proknjizi`, "knjizi", z.object(naIzvodu), ({ knjige, korisnik }, u) => proknjiziIzvod(knjige, korisnik.id, u.izvodId)),
  radnja("izvod_ponisti", "Stornira knjiženje izvoda i vraća ga na uređivanje", "POST", `${I}/ponisti`, "knjizi", z.object({ ...naIzvodu, razlog: tekst(300), datum: datum.optional() }),
    ({ knjige, korisnik }, u) => knjige.ponistiIzvod(u.izvodId, korisnik.id, u.razlog, u.datum)),
  radnja("izvod_obrisi", "Briše izvod koji nikad nije proknjižen", "POST", `${I}/obrisi`, "knjizi", z.object(naIzvodu), ({ knjige }, u) => knjige.obrisiIzvod(u.izvodId)),

  alat("blagajna_pregled", "Blagajnički izvještaj: uplate, isplate i stanje, s upozorenjem na blagajnički maksimum", "GET", `${T}/blagajna`, "cita", z.object(razdoblje), ({ knjige }, u) => pregledajBlagajnu(knjige, u)),
  alat("nalog_pregledaj", "Jedna uplatnica ili isplatnica", "GET", `${T}/nalozi/:nalogId`, "cita", z.object({ tvrtkaId, nalogId: z.uuid() }),
    async ({ knjige }, u) => {
      const n = await knjige.nalog(u.nalogId);
      if (!n) throw new Prekrsaj("KN007", "Nalog ne postoji");
      return n;
    }),
  radnja("nalog_izdaj", "Izdaje uplatnicu ili isplatnicu, dodjeljuje joj broj i knjiži je", "POST", `${T}/nalozi`, "knjizi",
    z.object({ tvrtkaId, vrsta: z.enum(["uplatnica", "isplatnica"]), datum, osoba: tekst(200), svrha: tekst(300), dijelovi: dijelovi(centi).min(1).max(100) }),
    ({ knjige, korisnik }, { tvrtkaId: _, ...n }) => izdajNalog(knjige, korisnik.id, n)),
  radnja("nalog_storniraj", "Stornira uplatnicu ili isplatnicu", "POST", `${T}/nalozi/:nalogId/storno`, "knjizi", z.object({ tvrtkaId, nalogId: z.uuid(), datum, razlog: tekst(300) }),
    ({ knjige, korisnik }, u) => stornirajNalog(knjige, korisnik.id, u.nalogId, u.datum, u.razlog)),
];
