import { PRAZAN_DOHODAK, type Primitak } from "./dohodak.ts";
import { type ObracunPuta, POCETNE, type PodaciNaloga } from "./putni.ts";
import type { Centi, Knjige, Konto, Stavka } from "./knjige.ts";
import { pripremiAmortizaciju, proknjiziAmortizaciju, zadnjiDan } from "./imovina.ts";
import { obradi, prepoznaj } from "./dokumenti.ts";
import { dodajIzvod, izdajNalog, type NovaStavkaIzvoda } from "./izvodi.ts";
import { plusDana, PRAZNI, type VrstaOdsutnosti } from "./kadrovska.ts";
import { izracunajObracun, PRAZNA_PLACA, PROPISI, proknjiziPlacu, uobicajeno, zbrojevi } from "./place.ts";
import { proknjiziRobni } from "./roba.ts";
import { rasporediPoPravilima, spremiPlan } from "./proracun.ts";
import type { NoviPrimitak, VrstaPrimitka } from "./primici.ts";
import type { ZapisNajma } from "./najam.ts";
import type { NovoUlaganje } from "./ulaganja.ts";
import { dodajIzvodBudzeta, pomakniMjesec, rasporediPonovno, ZADANE_KATEGORIJE } from "./budzet.ts";
import { izdajRacun, proknjiziUplatu, zaprimiRacun } from "./racuni.ts";

const KONTA: [string, string][] = [
  ["0310", "Računalna oprema"], ["0319", "Ispravak vrijednosti opreme"], ["1000", "Žiro račun"], ["1020", "Blagajna"], ["1201", "Kupci u zemlji"],
  ["1400", "Pretporez"], ["2200", "Dobavljači u zemlji"], ["2300", "Obveze za neto plaće"], ["2400", "Obveza za PDV"],
  ["2410", "Obveza za uplatu PDV-a"], ["2420", "Obveze za porez i doprinose"], ["4010", "Uredski materijal"], ["4100", "Internet i telefon"], ["4120", "Najam ureda"],
  ["4200", "Bruto plaće"], ["4210", "Doprinosi na plaće"], ["4220", "Neoporezivi primici radnika"], ["4400", "Dnevnice i kilometri"], ["4410", "Drugi troškovi službenog puta"], ["1240", "Predujmovi za službeni put"], ["2310", "Obustave iz plaća"], ["6500", "Obračun nabave robe"], ["6600", "Roba na skladištu"], ["7100", "Nabavna vrijednost prodane robe"], ["7110", "Manjkovi robe"], ["7600", "Prihodi od prodaje robe"], ["7800", "Viškovi robe"], ["4300", "Amortizacija"], ["4650", "Bankovne naknade"],
  ["9400", "Zadržana dobit"], ["1312", "Predujam dobiti članovima"], ["2040", "Obveze za isplatu dobiti"], ["2330", "Obveze po ugovorima o djelu"], ["2331", "Obveze za autorske naknade"], ["2323", "Obveze za nagrade, regres i božićnicu"], ["2329", "Ostale obveze prema zaposlenicima"], ["2334", "Obveze za naknade nadzornom odboru"],
  ["2421", "Porez iz drugog dohotka"], ["2422", "Porez na dohodak od kapitala"], ["2433", "Doprinosi iz drugog dohotka"], ["2434", "Doprinosi na drugi dohodak"], ["4620", "Troškovi ugovora o djelu"], ["4621", "Troškovi autorskih naknada"], ["4622", "Naknade nadzornom odboru"], ["4624", "Troškovi doprinosa na drugi dohodak"],
  ["7510", "Prihodi od usluga"], ["9000", "Temeljni kapital"], ["9500", "Dobit godine"], ["9600", "Gubitak godine"],
];

async function putniProbe(knjige: Knjige, korisnikId: string, danas: string): Promise<void> {
  const [iva, marko] = (await knjige.radnici()).map((r) => r.id) as [string, string], prije = (n: number) => plusDana(danas, -n);
  await knjige.spremiPostavkePutnih({ konta: { dnevnice: "4400", kilometri: "4400", prijevoz: "4410", nocenje: "4410", ostalo: "4410", obveza: "2300", predujam: "1240" }, ...POCETNE });
  const izdaj = async (radnikId: string, nalog: PodaciNaloga, obracun?: ObracunPuta) => {
    const id = await knjige.spremiPutni({ radnikId, nalog }, korisnikId);
    await knjige.izdajPutni(id, 1, korisnikId);
    if (obracun) await knjige.spremiObracunPuta(id, obracun, korisnikId);
  };
  await izdaj(iva, { datum: prije(14), odrediste: "Ljubljana i Beč", svrha: "Sajam dizajna", od: prije(12), do: prije(10), vozilo: "privatni", automobil: "Škoda Fabia, ZG 0000-AA", predujam: 0 }, {
    datum: prije(9), datumIsplate: prije(9), polazak: `${prije(12)}T06:00`, povratak: `${prije(10)}T21:30`, granica: `${prije(10)}T20:30`, drzave: [{ drzava: "Slovenija", od: `${prije(12)}T06:45` }, { drzava: "Austrija", od: `${prije(12)}T10:00` }], udaljeno: true, obroci: [1, 0, 0],
    automobil: { brojiloOd: 48_210, brojiloDo: 48_990, kilometara: 760, relacija: "Zagreb, Ljubljana, Beč, Zagreb" }, predujam: 0, izvjesce: "Obišli smo sajam i razgovarali s dva moguća kupca.",
    troskovi: [{ vrsta: "nocenje", opis: "Hotel, dva noćenja", iznos: 21_800, platio: "tvrtka" }, { vrsta: "prijevoz", opis: "Vinjete i cestarina", iznos: 4_260, platio: "radnik" }, { vrsta: "ostalo", opis: "Parkiranje", iznos: 1_800, platio: "radnik" }],
  });
  await izdaj(marko, { datum: danas, odrediste: "Split", svrha: "Primopredaja projekta", od: plusDana(danas, 3), do: plusDana(danas, 4), vozilo: "javni", predujam: 0 });
}

async function kadrovskaProbe(knjige: Knjige, korisnikId: string, danas: string): Promise<void> {
  const [iva, marko] = (await knjige.radnici()).map((r) => r.id) as [string, string], g = Number(danas.slice(0, 4)), prosli = plusDana(`${danas.slice(0, 7)}-01`, -1).slice(0, 7);
  await knjige.spremiKadrovske(iva, {
    ...PRAZNI, spol: "Ž", drzavljanstvo: "Hrvatska", obrazovanje: "Magistra dizajna", mjestoRada: "Zagreb", datumUgovora: `${g - 1}-01-01`, prijavaMirovinsko: `${g - 1}-01-01`, prijavaZdravstveno: `${g - 1}-01-01`, odmorDana: 24, prijenos: { [g]: 4 },
    uvjerenja: [{ naziv: "Rad na siguran način", datum: `${g - 1}-01-10` }, { naziv: "Pregled vida za rad s računalom", datum: `${g - 1}-01-12`, vrijediDo: plusDana(danas, 21) }],
  });
  await knjige.spremiKadrovske(marko, { ...PRAZNI, spol: "M", drzavljanstvo: "Hrvatska", ugovor: "odredeno", datumUgovora: `${g - 1}-01-01`, ugovorDo: plusDana(danas, 40), odmorDana: 21 });
  const odsutnost = (radnikId: string, vrsta: VrstaOdsutnosti, od: string, dana: number) => ({ radnikId, vrsta, od, do: plusDana(od, dana - 1) });
  await knjige.dodajOdsutnosti([
    odsutnost(iva, "godisnji", `${g - 1}-07-14`, 12), odsutnost(marko, "godisnji", `${g - 1}-08-04`, 12), odsutnost(iva, "godisnji", `${g}-03-02`, 5), odsutnost(iva, "godisnji", `${g}-07-13`, 12), odsutnost(marko, "bolovanje", `${g}-02-09`, 5),
    odsutnost(marko, "godisnji", `${g}-08-03`, 12), odsutnost(marko, "godisnji", `${prosli}-10`, 1),
  ].filter((o, i, sve) => o.do < danas && !sve.slice(0, i).some((x) => x.radnikId === o.radnikId && x.od <= o.do && x.do >= o.od)), korisnikId, korisnikId);
  await knjige.dodajOdsutnosti([odsutnost(iva, "godisnji", plusDana(danas, 7), 5)], korisnikId);
  await knjige.upisiDane([{ radnikId: iva, dan: `${prosli}-17`, pocetak: "08:00", kraj: "19:00", redovni: 8, prekovremeni: 2.5, nocni: 0, teren: 0, pripravnost: 0, zastoj: 0 }], korisnikId);
}

type Zapis = [number, (datum: string) => () => Promise<unknown>];
export type DatiraniPosao = [datum: string, upisi: () => Promise<unknown>];

export async function napuniProbu(knjige: Knjige, korisnikId: string, naziv: string, danas: string, dodatno?: () => Promise<DatiraniPosao[]>): Promise<void> {
  await knjige.dodajKonta(KONTA.map(([broj, naziv]): Konto => ({ broj, naziv })));
  await knjige.spremiRasporedIzvjestaja([{ konto: "421", pozicija: "rdg:II.3.c" }, { konto: "422", pozicija: "rdg:II.5" }, { konto: "44", pozicija: "rdg:II.5" }]);
  const d = (konto: string, duguje: Centi): Stavka => ({ konto, duguje });
  const p = (konto: string, potrazuje: Centi): Stavka => ({ konto, potrazuje });
  await knjige.spremiPostavke({
    naziv, oib: "12345678903", adresa: "Izmišljena ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", email: "racuni@example.com",
    uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
    konta: {
      kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2400", 13: "2400", 5: "2400" }, pretporez: { 25: "1400", 13: "1400", 5: "1400" },
      pdvPrijenos: "2400", pretporezPrijenos: "1400", pdvObracun: "2410", blagajna: "1020",
    },
    blagajnickiMaksimum: 200_000,
  });
  await knjige.spremiArtikl({ naziv: "Usluga dizajna", jm: "sat", cijena: 500_000, pdv: "25", kpd: "74.12.11", aktivan: true, zaliha: false });
  const partner = (n: string, mjesto: string) => knjige.dodajPartnera({ naziv: n, adresa: "Izmišljena ulica 2", postanskiBroj: "10000", mjesto });
  const kupci = [await partner("Izmišljeni kupac d.o.o.", "Zagreb"), await partner("Drugi kupac d.o.o.", "Zagreb")];
  const najam = await partner("Najam prostora d.o.o.", "Zagreb"), internet = await partner("Mreža d.o.o.", "Zagreb"), oprema = await partner("Računala d.o.o.", "Zagreb");
  await knjige.spremiPostavkePlaca({
    konta: { bruto: "4200", zdravstvenoTrosak: "4210", neoporezivoTrosak: "4220", neto: "2300", neoporezivo: "2300", mio1: "2420", mio2: "2420", porez: "2420", zdravstveno: "2420", obustave: "2310" },
    podnositelj: { oznaka: 1, mjesto: "Zagreb", ulica: "Izmišljena ulica", kucniBroj: "1", email: "racuni@example.com" },
  });
  const zaposleni = { opcina: "01333", opcinaRada: "01333", nizaStopa: 2300, visaStopa: 3300, tjedniSati: 40, drugiStup: true, porezna: true, uzdrzavanih: 0, invalidnost: "ne", polaPoreza: false, obustave: [], neoporezivo: [{ sifra: "65", iznos: 10_000 }] } as const;
  await knjige.spremiRadnike([
    { ...zaposleni, sifra: "1", ime: "Iva", prezime: "Izmišljena", oib: "11111111119", datumRodenja: "1991-04-12", adresa: "Izmišljena ulica 7, Zagreb", iban: "HR1210010051863000160", radnoMjesto: "Dizajnerica", zaposlenOd: `${Number(danas.slice(0, 4)) - 1}-01-01`, bruto: 145_000, djece: 1 },
    { ...zaposleni, sifra: "2", ime: "Marko", prezime: "Probni", oib: "22222222226", iban: "HR1210010051863000160", radnoMjesto: "Pomoćnik u uredu", zaposlenOd: `${Number(danas.slice(0, 4)) - 1}-01-01`, bruto: 115_000, djece: 0 },
  ].map((r) => ({ ...r, neoporezivo: [...r.neoporezivo], obustave: [] })), korisnikId, korisnikId);
  await knjige.spremiRadnike([{ ...PRAZNA_PLACA, sifra: "3", ime: "Petra", prezime: "Primjer", oib: "33333333335", email: "petra@example.com", adresa: "Izmišljena ulica 9, Zagreb", opcina: "01333", iban: "HR1210010051863000160", uloge: ["uprava", "vlasnik"] }], korisnikId, korisnikId);
  await kadrovskaProbe(knjige, korisnikId, danas);
  await putniProbe(knjige, korisnikId, danas);
  const nacrtPlace = async (mjesec: string) => {
    const [g, m] = [Number(mjesec.slice(0, 4)), Number(mjesec.slice(5))];
    const n = { mjesec, datumIsplate: m === 12 ? `${g + 1}-01-10` : `${g}-${String(m + 1).padStart(2, "0")}-10`, radnici: (await knjige.radnici()).flatMap((r) => uobicajeno(r, mjesec) ?? []) };
    return { id: await knjige.spremiPlacu(n, korisnikId), ...zbrojevi(await izracunajObracun(knjige, n)) };
  };
  const knjizi = (datum: string, opis: string, isprava: string, stavke: Stavka[]) => () => knjige.proknjizi({ datum, opis, isprava, stavke, predlozioId: korisnikId, odobrioId: korisnikId });
  const ulazni = (partnerId: string, datum: string, oznaka: string, opis: string, konto: string, osnovica: Centi) => () =>
    zaprimiRacun(knjige, korisnikId, { partnerId, oznaka, datum, datumKnjizenja: datum, dospijece: `${datum.slice(0, 8)}20`, stavke: [{ opis, konto, osnovica, pdv: "25", pdvIznos: osnovica / 4, odbitakPosto: 100 }] });
  const zatvori = (partnerId: string, datum: string, isprava: string) => async () => {
    const o = (await knjige.otvoreneStavke(datum)).filter((x) => x.partnerId === partnerId);
    if (o.length) await proknjiziUplatu(knjige, korisnikId, { partnerId, datum, isprava, stavke: o.map((x) => ({ konto: x.konto, veza: x.veza, iznos: x.saldo })) });
  };
  const placenoDo = new Date(Date.parse(danas) - 45 * 86_400_000).toISOString().slice(0, 10);
  const kraj = Number(danas.slice(0, 4)), zapisi: DatiraniPosao[] = [
    [`${kraj - 1}-01-02`, knjizi(`${kraj - 1}-01-02`, "Uplata temeljnog kapitala", "Izvod 1", [d("1000", 1_500_000), p("9000", 1_500_000)])],
    [`${kraj - 1}-01-15`, ulazni(oprema, `${kraj - 1}-01-15`, "R-118", "Kupnja računala", "0310", 240_000)],
    [`${kraj - 1}-01-15`, async () => knjige.spremiSredstva([{
      racunId: (await knjige.racuni("ulazni", { od: `${kraj - 1}-01-15`, do: `${kraj - 1}-01-15` }))[0]!.id, stavkaRacuna: 1,
      inventarniBroj: "0001", naziv: "Prijenosna računala", skupina: "racunala", datumNabave: `${kraj - 1}-01-15`, datumUporabe: `${kraj - 1}-01-15`, nabavna: 240_000, godisnjaStopa: 5000,
      konto: "0310", kontoIspravka: "0319", kontoAmortizacije: "4300", mjesto: "Ured",
    }], korisnikId, korisnikId)],
    [`${kraj - 1}-01-30`, zatvori(oprema, `${kraj - 1}-01-30`, "Izvod 3")],
  ];
  for (let g = kraj - 1; g <= kraj; g++)
    for (let m = 1; m <= 12; m++) {
      const dan = (n: number) => `${g}-${String(m).padStart(2, "0")}-${String(n).padStart(2, "0")}`;
      const sati = 124 + ((m * 7 + g) % 5) * 9, kupac = kupci[m % 2]!, bruto = 260_000, izPlace = 78_000, naPlacu = 42_900, modul = `${g}` in PROPISI;
      const redom: Zapis[] = [
        [1, (x) => ulazni(najam, x, `N-${m}`, "Najam ureda", "4120", 60_000)],
        [5, (x) => () => izdajRacun(knjige, korisnikId, {
          partnerId: kupac, datum: x, dospijece: dan(20), stavke: [{ naziv: "Usluga dizajna", jm: "sat", kolicina: sati * 1000, cijena: 500_000, pdv: "25", kpd: "74.12.11" }],
        })],
        [8, (x) => ulazni(internet, x, `T-${g}${m}`, "Internet i telefon", "4100", 5_200)],
        [10, (x) => async () => {
          const dug = (await knjige.brutoBilanca({ od: x, do: x })).filter((k) => ["2300", "2420"].includes(k.konto) && k.saldo < 0);
          if (dug.length) await knjizi(x, "Isplata plaće", `Izvod ${m * 2 - 1}`, [...dug.map((k) => d(k.konto, -k.saldo)), p("1000", -dug.reduce((a, k) => a + k.saldo, 0))])();
        }],
        [14, (x) => (x > placenoDo ? async () => {} : zatvori(kupac, x, `Izvod ${m * 2}`))],
        [18, (x) => zatvori(najam, x, `Izvod ${m * 2}`)],
        [18, (x) => zatvori(internet, x, `Izvod ${m * 2}`)],
        [18, (x) => knjizi(x, "Bankovna naknada", `Izvod ${m * 2}`, [d("4650", 450), p("1000", 450)])],
        ...(modul ? [] : [
          [27, (x) => knjizi(x, "Obračun plaće", `Plaća ${m}`, [d("4200", bruto), d("4210", naPlacu), p("2300", bruto - izPlace), p("2420", izPlace + naPlacu)])],
          [28, (x) => knjizi(x, "Isplata plaće", `Izvod ${m * 2 + 1}`, [d("2300", bruto - izPlace), d("2420", izPlace + naPlacu), p("1000", bruto + naPlacu)])],
        ] satisfies Zapis[]),
      ];
      zapisi.push(...redom.map(([n, f]): DatiraniPosao => [dan(n), f(dan(n))]));
      const mjesec = dan(1).slice(0, 7);
      zapisi.push([zadnjiDan(mjesec), async () => {
        const { ukupno } = await pripremiAmortizaciju(knjige, mjesec);
        if (ukupno) await proknjiziAmortizaciju(knjige, korisnikId, mjesec, ukupno);
        if (!modul) return;
        const { id, ...z } = await nacrtPlace(mjesec);
        await proknjiziPlacu(knjige, korisnikId, id, z);
      }]);
    }
  if (dodatno) zapisi.splice(0, Infinity, ...[...zapisi, ...await dodatno()].sort(([a], [b]) => a.localeCompare(b)));
  for (const [datum, upisi] of zapisi) if (datum <= danas) await upisi();

  if (danas < zadnjiDan(danas.slice(0, 7)) && danas.slice(0, 4) in PROPISI) await nacrtPlace(danas.slice(0, 7));
  if (danas.slice(0, 4) in PROPISI) await knjige.spremiIsplatu({ podaci: { vrsta: "predujam", datum: danas, datumIsplate: danas, osnova: "Odluka skupštine o isplati predujma dobiti", redovi: [{ radnikId: (await knjige.osobe()).find((o) => o.sifra === "3")!.id, iznos: 500_000, unos: "bruto" }] } }, korisnikId);

  const prije = (n: number) => new Date(Date.parse(danas) - n * 86_400_000).toISOString().slice(0, 10);
  const skladisteId = await knjige.spremiSkladiste({ naziv: "Glavno skladište", konto: "6600", kontoNabave: "6500", kontoTroska: "7100", kontoManjka: "7110", kontoViska: "7800" });
  const artikl = (naziv: string, cijena: number) => knjige.spremiArtikl({ naziv, jm: "kom", cijena, pdv: "25", kpd: "17.23.13", konto: "7600", aktivan: true, zaliha: true });
  const biljeznica = await artikl("Bilježnica s tvrdim koricama", 145_000), planer = await artikl("Stolni planer", 220_000), tiskara = await partner("Tiskara d.o.o.", "Zagreb");
  const nabava = await zaprimiRacun(knjige, korisnikId, { partnerId: tiskara, oznaka: "TI-77", datum: prije(20), datumKnjizenja: prije(20), dospijece: danas, stavke: [
    { opis: "Bilježnice, 200 kom", konto: "6500", osnovica: 120_000, pdv: "25", pdvIznos: 30_000, odbitakPosto: 100 }, { opis: "Stolni planeri, 80 kom", konto: "6500", osnovica: 76_000, pdv: "25", pdvIznos: 19_000, odbitakPosto: 100 }, { opis: "Dostava", konto: "6500", osnovica: 4_900, pdv: "25", pdvIznos: 1_225, odbitakPosto: 100 }] });
  await proknjiziRobni(knjige, korisnikId, { vrsta: "primka", datum: prije(20), skladisteId, racunId: nabava.id, zavisni: 4_900, stavke: [{ artiklId: biljeznica, kolicina: 200_000, vrijednost: 120_000 }, { artiklId: planer, kolicina: 80_000, vrijednost: 76_000 }] });
  const prodaj = (kolicina: number) => izdajRacun(knjige, korisnikId, { partnerId: kupci[1]!, datum: danas, dospijece: prije(-15), stavke: [{ naziv: "Bilježnica s tvrdim koricama", jm: "kom", kolicina, cijena: 145_000, pdv: "25", kpd: "17.23.13", konto: "7600", artiklId: biljeznica }] });
  const prodano = await prodaj(35_000);
  await proknjiziRobni(knjige, korisnikId, { vrsta: "izdatnica", datum: danas, skladisteId, racunId: prodano.id, stavke: [{ artiklId: biljeznica, kolicina: 35_000 }] });
  await prodaj(12_000);

  const nalog = (vrsta: "uplatnica" | "isplatnica", osoba: string, svrha: string, konto: string, iznos: Centi) => izdajNalog(knjige, korisnikId, { vrsta, datum: danas, osoba, svrha, dijelovi: [{ konto, iznos }] });
  await nalog("uplatnica", "Ana Primjer", "Podignuta gotovina", "1000", 20_000);
  await nalog("isplatnica", "Papirnica Primjer", "Papir i toner", "4010", -3_580);

  const pocetno = (await knjige.brutoBilanca({ od: danas, do: danas })).find((k) => k.konto === "1000")!.saldo, racun = (await knjige.otvoreneStavke(danas)).find((o) => o.konto === "1201");
  const stavke = [
    ...(racun ? [{ datum: danas, iznos: racun.saldo, partner: racun.partner, poziv: racun.veza, opis: `Plaćanje računa ${racun.veza}` }] : []),
    { datum: danas, iznos: -450, partner: "Banka", opis: "Naknada za vođenje računa" },
    { datum: danas, iznos: -12_900, partner: "Knjižara Primjer", opis: "Kupnja karticom" },
  ];
  await dokumentiZaProbu(knjige, korisnikId, danas);
  await dodajIzvod(knjige, korisnikId, { iban: "HR1210010051863000160", broj: "100", od: danas, do: danas, pocetno, zavrsno: pocetno + stavke.reduce((a, s) => a + s.iznos, 0), stavke });
}

async function dokumentiZaProbu(knjige: Knjige, korisnikId: string, danas: string): Promise<void> {
  const dodaj = async (naziv: string, s: Uint8Array) => (await knjige.dodajDokument(naziv, s, korisnikId, prepoznaj(naziv, s))).id;
  const poznat = await dodaj("eracun-papirnica.xml", eRacun("Papirnica Izmišljena d.o.o.", "22222222226", "P-208", "Papir A4 i registratori", [4_800, 1_200], danas));
  await obradi(knjige, korisnikId, { dokumentIds: [poznat], konto: "4010", danas, nedostupni: [] });
  await dodaj("eracun-ciscenje.xml", eRacun("Čisto i uredno d.o.o.", "33333333335", "511/1/1", "Čišćenje ureda", [12_000, 3_000], danas));
  await obradi(knjige, korisnikId, { danas, nedostupni: [] });
  const slika = await dodaj("racun-rucak.png", await slikaRacuna(danas));
  await knjige.oznaciDokument(slika, { stanje: "pitanje", biljeska: "Ručak za četiri osobe. Je li to reprezentacija ili privatni trošak?" });
}
const eRacun = (naziv: string, oib: string, broj: string, stavka: string, [osnovica, pdv]: [Centi, Centi], datum: string) => {
  const e = (c: Centi) => (c / 100).toFixed(2), strana = (n: string, o: string) => `<cac:Party><cac:PostalAddress><cbc:StreetName>Izmišljena 9</cbc:StreetName><cbc:CityName>Zagreb</cbc:CityName><cbc:PostalZone>10000</cbc:PostalZone><cac:Country><cbc:IdentificationCode>HR</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>HR${o}</cbc:CompanyID></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>${n}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party>`;
  return new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
<cbc:ID>${broj}</cbc:ID><cbc:IssueDate>${datum}</cbc:IssueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
<cac:AccountingSupplierParty>${strana(naziv, oib)}</cac:AccountingSupplierParty><cac:AccountingCustomerParty>${strana("Primjer", "12345678903")}</cac:AccountingCustomerParty>
<cac:TaxTotal><cac:TaxSubtotal><cbc:TaxableAmount>${e(osnovica)}</cbc:TaxableAmount><cbc:TaxAmount>${e(pdv)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>25</cbc:Percent></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:TaxInclusiveAmount>${e(osnovica + pdv)}</cbc:TaxInclusiveAmount></cac:LegalMonetaryTotal><cac:InvoiceLine><cac:Item><cbc:Name>${stavka}</cbc:Name></cac:Item></cac:InvoiceLine></Invoice>`);
};
const slikaRacuna = (datum: string) => slikaDokumenta(["IZMISLJENI RESTORAN", "Primjer za probu", "", datum, "", "4 x dnevni meni    60,00", "4 x voda            8,00", "", "UKUPNO EUR         68,00", "", "PDV 13 %            7,82"]);
async function slikaDokumenta(redovi: string[]): Promise<Uint8Array> {
  const { createCanvas } = await import("@napi-rs/canvas"), c = createCanvas(520, 700), x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, 520, 700);
  x.fillStyle = "#222";
  x.font = "24px monospace";
  redovi.forEach((r, i) => x.fillText(r, 50, 80 + i * 44));
  return c.encode("png");
}

export async function napuniPojedinca(knjige: Knjige, korisnikId: string, naziv: string, danas: string): Promise<void> {
  const g = Number(danas.slice(0, 4)), [ime, ...prezime] = naziv.split(" ");
  await knjige.spremiOsobnePodatke({ ime: ime!, prezime: prezime.join(" ") || "Primjer", oib: "11111111119", opcina: "01333", ulica: "Izmišljena ulica", kucniBroj: "1", mjesto: "Zagreb", email: "osoba@example.com" });
  const u = (datum: string, vrsta: NovoUlaganje["vrsta"], oznaka: string, ime: string, komada: number, valuta: string, iznos: number, trosak: number, tecaj = 1): NovoUlaganje =>
    ({ datum, vrsta, oznaka, naziv: ime, komada: komada * 1e8, valuta, iznos: iznos * 100, trosak: trosak * 100, tecaj: tecaj * 1e6 });
  const sve = [
    u(`${g - 4}-03-10`, "kupnja", "PRVA", "Prva izmišljena d.d.", 100, "EUR", 2_000, 5),
    u(`${g - 2}-10-05`, "kupnja", "PRVA", "Prva izmišljena d.d.", 50, "EUR", 1_400, 5),
    u(`${g - 2}-11-15`, "kupnja", "ACMQ", "Acme Example Inc.", 20, "USD", 3_300, 2, 1.1),
    u(`${g - 1}-02-20`, "kupnja", "FOND", "Izmišljeni ETF", 12.5, "EUR", 1_250, 0),
    u(`${g - 1}-06-12`, "prodaja", "PRVA", "Prva izmišljena d.d.", 120, "EUR", 4_200, 8),
    u(`${g - 1}-09-01`, "prodaja", "ACMQ", "Acme Example Inc.", 8, "USD", 1_800, 2, 1.2),
    u(`${g - 1}-11-03`, "prodaja", "FOND", "Izmišljeni ETF", 5, "EUR", 460, 0),
    u(`${g}-01-15`, "prodaja", "ACMQ", "Acme Example Inc.", 4, "USD", 960, 2, 1.2),
  ].filter((x) => x.datum <= danas);
  await knjige.spremiUlaganja(sve, korisnikId, korisnikId);
  const k = (datum: string, vrsta: VrstaPrimitka, naziv: string, drzava: string, valuta: string, primljeno: number, porezVan: number | null, tecaj = 1): NoviPrimitak => ({ datum, vrsta, naziv, drzava, valuta, primljeno, porezVan, tecaj: tecaj * 1e6 });
  const primici = [
    k(`${g - 1}-05-20`, "dividenda", "Acme Example Inc.", "US", "USD", 2_550, 450, 1.1), k(`${g - 1}-12-31`, "kamata", "Kamata na novac", "DE", "EUR", 1_840, 0),
    k(`${g}-02-10`, "dividenda", "Izmišljeni ETF", "IE", "EUR", 6_200, 0), k(`${g}-05-20`, "dividenda", "Acme Example Inc.", "US", "USD", 2_040, 360, 1.2),
    k(plusDana(danas, -12), "dividenda", "Izmišljeni ETF", "IE", "EUR", 7_150, 0), k(plusDana(danas, -12), "kamata", "Kamata na novac", "DE", "EUR", 1_265, 0),
  ].filter((x) => x.datum <= danas);
  await knjige.spremiPrimitkeKapitala(primici, korisnikId, korisnikId);
  await napuniNajam(knjige, korisnikId, danas);
  const p = (vrsta: Primitak["vrsta"], isplatitelj: string, primitak: number, doprinosi: number, porez: number, ino?: Primitak["ino"]): Primitak => ({ vrsta, isplatitelj, primitak: primitak * 100, doprinosi: doprinosi * 100, porez: porez * 100, ...(ino && { ino }) });
  const dijete = (ime: string, udio: number) => ({ tko: "dijete" as const, ime, srodstvo: "dijete", odMjeseca: 1, doMjeseca: 12, udio, invalidnost: "ne" as const });
  for (const godina of [g - 1, g]) await knjige.spremiGodisnjiDohodak(godina, {
    ...PRAZAN_DOHODAK, datumRodenja: "1988-04-12", darovano: 20_000, uzdrzavani: [dijete("Iva Primjer", 100), dijete("Luka Primjer", 50)],
    primici: [p("placa", "Izmišljeno poduzeće d.o.o.", 31_200, 6_240, 4_085), p("autor", "Izmišljena izdavačka kuća", 2_400, 168, 347), p("placa", "Izmišljeni institut, Ljubljana", 6_500, 1_430, 0, { drzava: "SI", valuta: "EUR", tecaj: 1_000_000, porezVani: 81_120, potvrda: "ima", metoda: "U" })],
  }, korisnikId);
  await napuniOsobneFinancije(knjige, korisnikId, danas);
}

async function napuniOsobneFinancije(knjige: Knjige, korisnikId: string, danas: string): Promise<void> {
  const mjesec = danas.slice(0, 7), promet = (m: string, i: number): NovaStavkaIzvoda[] => {
    const s = (dan: number, partner: string, iznos: number, opis?: string): NovaStavkaIzvoda => ({ datum: `${m}-${String(dan).padStart(2, "0")}`, iznos: Math.round(iznos * 100), partner, opis });
    return [
      s(1, "Izmišljeni poslodavac d.o.o.", 1_850, "Plaća"), s(2, "Lidl Hrvatska", -(64.2 + 3 * i)), s(3, "Primjer banka d.d.", -520, "Rata kredita"), s(5, "HEP Elektra", -(48.3 + 4 * i), "Električna energija"), s(6, "Hrvatski Telekom", -39.9), s(9, "Konzum", -(71.15 + 5 * i)),
      s(11, "Petrol", -60), s(13, "Restoran Primjer", -(34 + 2 * i)), s(15, "Vlastita štednja", -200, "Štednja"), s(17, "Kaufland", -(82.4 - 3 * i)), s(19, "Ljekarna Primjer", -18.6), s(21, "Izmišljeni sport", -45, "Članarina"), s(24, "Bankomat", -100, "Podizanje gotovine"),
    ].filter((x) => x.datum <= danas);
  };
  let stanje = 240_000;
  for (const [i, m] of [-3, -2, -1, 0].map((n) => pomakniMjesec(mjesec, n)).entries()) {
    const stavke = promet(m, i), pocetno = stanje;
    stanje += stavke.reduce((a, s) => a + s.iznos, 0);
    await dodajIzvodBudzeta(knjige, korisnikId, { iban: "HR1210010051863000160", od: `${m}-01`, do: m === mjesec ? danas : plusDana(`${pomakniMjesec(m, 1)}-01`, -1), pocetno, zavrsno: stanje, stavke }, { noviRacun: "Tekući račun" });
  }
  const planovi: Record<string, number> = { namirnice: 25_000, rezije: 7_000, prijevoz: 8_000, restorani: 4_000 };
  await knjige.spremiPostavkeBudzeta({ kategorije: ZADANE_KATEGORIJE.map((k) => (planovi[k.id] ? { ...k, plan: planovi[k.id] } : k)), pravila: [{ tekst: "Vlastita štednja", kategorija: "prijenos" }] });
  await rasporediPonovno(knjige);

  const slika = async (naziv: string, redovi: string[]) => (await knjige.dodajDokument(naziv, await slikaDokumenta(redovi), korisnikId, "slika")).id;
  await knjige.spremiUArhiv({ vrsta: "polica", naziv: "Kasko za automobil", strana: "Izmišljeno osiguranje d.d.", broj: "K-1001", datum: plusDana(danas, -347), vrijediDo: plusDana(danas, 18), iznos: 42_050, dokumenti: [await slika("kasko-polica.png", ["IZMISLJENO OSIGURANJE", "Primjer za probu", "", "Polica K-1001", "Kasko osiguranje"])] }, korisnikId);
  await knjige.spremiUArhiv({ vrsta: "jamstvo", naziv: "Perilica rublja", strana: "Izmišljena tehnika d.o.o.", broj: "R-2210", datum: plusDana(danas, -300), vrijediDo: plusDana(danas, 430), iznos: 54_900, dokumenti: [] }, korisnikId);
  await knjige.spremiUArhiv({ vrsta: "ugovor", naziv: "Internet i televizija", strana: "Izmišljeni operater d.o.o.", datum: plusDana(danas, -600), vrijediDo: plusDana(danas, 130), podsjetiPrije: 45, napomena: "Sam se produljuje, otkazati do ovog dana", dokumenti: [] }, korisnikId);
  await knjige.spremiUArhiv({ vrsta: "rjesenje", naziv: "Rješenje o porezu na dohodak", strana: "Porezna uprava", broj: "UP/I-0001", datum: plusDana(danas, -190), dokumenti: [] }, korisnikId);

  const g = Number(danas.slice(0, 4));
  await knjige.spremiImovinuOsobe({ vrsta: "nekretnina", naziv: "Stan, Izmišljena ulica 1", vrijednosti: [{ datum: `${g - 2}-05-15`, iznos: 14_200_000 }, { datum: plusDana(danas, -80), iznos: 15_500_000 }] }, korisnikId);
  await knjige.spremiImovinuOsobe({ vrsta: "vozilo", naziv: "Automobil", vrijednosti: [{ datum: plusDana(danas, -200), iznos: 1_150_000 }] }, korisnikId);
  await knjige.spremiImovinuOsobe({ vrsta: "stednja", naziv: "Treći mirovinski stup", vrijednosti: [{ datum: plusDana(danas, -150), iznos: 610_000 }, { datum: plusDana(danas, -20), iznos: 648_000 }] }, korisnikId);
  await knjige.spremiImovinuOsobe({ vrsta: "kredit", naziv: "Stambeni kredit", vrijednosti: [], kredit: { iznos: 9_600_000, kamata: 290, prvaRata: `${g - 2}-06-03`, brojRata: 240 } }, korisnikId);
}

async function napuniNajam(knjige: Knjige, korisnikId: string, danas: string): Promise<void> {
  const g = Number(danas.slice(0, 4)), spremi = (z: ZapisNajma[]) => knjige.spremiNajam(z, korisnikId, korisnikId);
  const [stan, apartman] = await spremi([
    { vrsta: "nekretnina", podaci: { naziv: "Stan Trešnjevka", vrsta: "stan", adresa: "Izmišljena ulica 5", mjesto: "Zagreb", mojUdio: 10_000 } },
    { vrsta: "nekretnina", podaci: { naziv: "Apartman More", vrsta: "stan", adresa: "Izmišljena obala 2", mjesto: "Split", mojUdio: 10_000, turizam: { odobreno: `${g - 2}-04-15`, jedinica: "krevet", kategorija: "I", obroci: true, godine: [{ godina: g - 2, kreveti: 4, pomocni: 2, pausal: 20_000, pristojba: 750 }] } } }]);
  const [ugovor] = await spremi([{ vrsta: "ugovor", podaci: { nekretninaId: stan!, najmoprimac: "Izmišljeni Stanar", sklopljen: `${g - 1}-06-25`, od: `${g - 1}-07-01`, najamnina: 65_000, danPlacanja: 5, polog: 65_000, ovjeren: false, promjene: [{ od: `${g}-07-01`, iznos: 70_000 }] } }]);
  const mjeseci = Array.from({ length: 18 }, (_, i) => new Date(Date.UTC(g - 1, 6 + i, 4)).toISOString().slice(0, 10)).filter((d) => d <= danas).slice(0, -1);
  const gosti: [string, number, string][] = [["05-28", 36_000, "Tri noćenja"], ["06-19", 72_000, "Šest noćenja"], ["07-11", 105_000, "Sedam noćenja"], ["08-02", 112_000, "Sedam noćenja"], ["08-23", 98_000, "Sedam noćenja"], ["09-12", 48_000, "Četiri noćenja"]];
  await spremi([
    ...mjeseci.map((datum): ZapisNajma => ({ vrsta: "primitak", podaci: { vrsta: "najamnina", zaId: ugovor!, datum, iznos: datum < `${g}-07-01` ? 65_000 : 70_000, opis: "Uplata na račun" } })),
    ...gosti.flatMap(([dan, iznos, opis], i): ZapisNajma[] => [
      { vrsta: "primitak", podaci: { vrsta: "gost", zaId: apartman!, datum: `${g}-${dan}`, iznos, oznaka: `${i + 1}/${g}`, opis } },
      { vrsta: "primitak", podaci: { vrsta: "provizija", zaId: apartman!, datum: `${g}-${dan}`, iznos: iznos * 15 / 100, oznaka: `P-${i + 1}`, opis: "Izmišljena platforma" } }]).filter((z) => z.vrsta === "primitak" && z.podaci.datum <= danas),
  ]);
}

export async function napuniProracunskog(knjige: Knjige, korisnikId: string, naziv: string, danas: string): Promise<void> {
  await knjige.dodajKonta([
    ["1112", "Novac na računu"], ["1671", "Potraživanja iz nadležnog proračuna"], ["2311", "Obveze za zaposlene"], ["2322", "Obveze za materijalne rashode"], ["2422", "Obveze za opremu"], ["2314", "Obveze za porez na dohodak iz plaća"], ["2315", "Obveze za doprinose iz plaća"], ["2316", "Obveze za doprinose na plaće"], ["2317", "Ostale obveze za zaposlene"], ["3111", "Bruto plaće"], ["3113", "Plaće za prekovremeni rad"], ["3121", "Ostali rashodi za zaposlene"], ["3212", "Naknade za prijevoz, za rad na terenu i odvojeni život"], ["3132", "Doprinosi za zdravstveno osiguranje"],
    ["322", "Rashodi za materijal i energiju"], ["3221", "Uredski materijal"], ["3223", "Energija"], ["3231", "Usluge telefona, pošte i prijevoza"], ["4221", "Uredska oprema i namještaj"], ["6615", "Prihodi od pruženih usluga"], ["6711", "Prihodi iz nadležnog proračuna"],
    ["92211", "Višak prihoda poslovanja"], ["92221", "Manjak prihoda poslovanja"],
  ].map(([broj, n]) => ({ broj: broj!, naziv: n! })));
  await knjige.spremiPostavkeProracuna({
    izvori: [{ sifra: "11", naziv: "Opći prihodi i primici" }, { sifra: "31", naziv: "Vlastiti prihodi" }], aktivnosti: [{ sifra: "A100001", naziv: "Redovna djelatnost" }, { sifra: "K100002", naziv: "Opremanje" }],
    pravila: [{ konto: "31", izvor: "11", aktivnost: "A100001" }, { konto: "671", izvor: "11", aktivnost: "A100001" }, { konto: "661", izvor: "31", aktivnost: "A100001" }, { konto: "322", izvor: "11", aktivnost: "A100001" }],
  });
  const g = Number(danas.slice(0, 4)), r = (izvor: string, aktivnost: string, konto: string, iznos: number) => ({ izvor, aktivnost, konto, iznos: iznos * 100 });
  await knjige.donesiPlan(await spremiPlan(knjige, { godina: g, naziv: `Financijski plan ${g}.`, redovi: [
    r("11", "A100001", "671", 98_000), r("31", "A100001", "661", 9_000), r("11", "A100001", "311", 72_000), r("11", "A100001", "313", 12_000), r("11", "A100001", "322", 10_500), r("31", "A100001", "323", 3_000), r("31", "K100002", "422", 5_000)] }, korisnikId), korisnikId);
  const knjizi = (datum: string, opis: string, isprava: string, duguje: string, potrazuje: string, iznos: number) => datum <= danas
    ? knjige.proknjizi({ datum, opis, isprava, predlozioId: korisnikId, odobrioId: korisnikId, stavke: [{ konto: duguje, duguje: iznos * 100 }, { konto: potrazuje, potrazuje: iznos * 100 }] }) : undefined;
  for (let m = 1; m <= 12; m++) {
    const d = (n: number) => `${g}-${String(m).padStart(2, "0")}-${String(n).padStart(2, "0")}`;
    await knjizi(d(5), "Doznaka iz nadležnog proračuna", `Doznaka ${m}`, "1112", "6711", 7_900);
    await knjizi(d(8), "Bruto plaće", `Plaća ${m}`, "3111", "2311", 5_900);
    await knjizi(d(8), "Doprinosi na plaće", `Plaća ${m}`, "3132", "2311", 974);
    await knjizi(d(12), m % 2 ? "Uredski materijal" : "Električna energija", `Račun ${m}`, m % 2 ? "3221" : "3223", "2322", m % 2 ? 610 : 890);
    await knjizi(d(15), "Usluge telefona", `Telefon ${m}`, "3231", "2322", 190);
    if (m % 3 === 0) await knjizi(d(20), "Uplata za najam dvorane", `Izvod ${m}`, "1112", "6615", 2_100);
  }
  await knjizi(`${g}-04-22`, "Stolice i stolovi", "Račun O-1", "4221", "2422", 3_400);
  await rasporediPoPravilima(knjige, g, korisnikId);
}
