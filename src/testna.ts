import type { Centi, Knjige, NoviPartner } from "./knjige.ts";
import { plusDana } from "./kadrovska.ts";
import { type Obustava, PRAZNA_PLACA } from "./place.ts";
import { pregledajPrijavu, zakljuciPrijavu } from "./pdv.ts";
import { type DatiraniPosao, napuniProbu } from "./proba.ts";
import { izdajRacun, proknjiziUplatu, type StavkaIzlaznog, type StavkaUlaznog, zaprimiRacun } from "./racuni.ts";
import { proknjiziRobni } from "./roba.ts";
import type { Ured } from "./ured.ts";

export const NAZIV_TESTNE = "Testna tvrtka d.o.o.";

export async function dodajTestnu(ured: Ured, danas: string): Promise<void> {
  try {
    const administratori = (await ured.korisnici()).filter((k) => k.administrator), prvi = administratori[0];
    if (!prvi || !(await ured.trebaTestnu())) return;
    await ured.izbaciTestnu();
    const id = await ured.dodajTvrtku({ naziv: NAZIV_TESTNE, testna: true });
    await ured.dajPristup(prvi.id, id);
    await napuniTestnu(await ured.knjige(prvi.id, id, "knjizi"), prvi.id, danas);
    for (const a of administratori) await ured.dajPristup(a.id, id);
    await ured.testnaDodana();
  } catch (e) {
    console.error("Testna tvrtka nije dodana:", (e as Error).message);
  }
}

const KONTA: [string, string][] = [["0312", "Uredski namještaj"], ["4020", "Električna energija"], ["4130", "Oglašavanje"], ["4140", "Računovodstvene usluge"], ["4150", "Programska podrška"], ["4160", "Vanjski suradnici"]];

const KUPCI: NoviPartner[] = [
  { naziv: "Izmišljena pekara d.o.o.", oib: "44444444446", mjesto: "Zagreb", postanskiBroj: "10000" },
  { naziv: "Hotel Nigdje d.d.", oib: "55555555551", mjesto: "Split", postanskiBroj: "21000", rokPlacanja: 30 },
  { naziv: "Vinarija Primjer, obrt", oib: "66666666664", mjesto: "Osijek", postanskiBroj: "31000" },
  { naziv: "Probna škola jezika d.o.o.", oib: "77777777778", mjesto: "Rijeka", postanskiBroj: "51000" },
  { naziv: "Beispiel GmbH", straniPorezniBroj: "DE123456789", mjesto: "Berlin", postanskiBroj: "10115", drzava: "DE", rokPlacanja: 30 },
  { naziv: "Ivo Izmišljeni", mjesto: "Zadar", postanskiBroj: "23000", potrosac: true },
];
const POSLOVI: Pick<StavkaIzlaznog, "naziv" | "jm" | "cijena" | "kpd">[] = [
  { naziv: "Izrada web stranice", jm: "kom", cijena: 14_500_000, kpd: "62.10.11" }, { naziv: "Održavanje web stranice", jm: "mj", cijena: 1_800_000, kpd: "62.10.11" },
  { naziv: "Fotografiranje proizvoda", jm: "sat", cijena: 600_000, kpd: "74.20.21" }, { naziv: "Priprema za tisak", jm: "sat", cijena: 450_000, kpd: "74.12.11" },
];
const TROSKOVI: [NoviPartner, number, number, string, string, Centi][] = [
  [{ naziv: "Struja za probu d.o.o.", oib: "88888888880", mjesto: "Zagreb", postanskiBroj: "10000" }, 6, 1, "Električna energija", "4020", 9_200],
  [{ naziv: "Knjigovodstvo Primjer d.o.o.", oib: "99999999994", mjesto: "Zagreb", postanskiBroj: "10000" }, 7, 1, "Računovodstvene usluge", "4140", 25_000],
  [{ naziv: "Oglasi nigdje d.o.o.", mjesto: "Varaždin", postanskiBroj: "42000" }, 12, 2, "Oglašavanje na internetu", "4130", 38_000],
  [{ naziv: "Ana Suradnica, obrt", mjesto: "Pula", postanskiBroj: "52100" }, 16, 3, "Ilustracije", "4160", 64_000],
];

export async function napuniTestnu(knjige: Knjige, korisnikId: string, danas: string): Promise<void> {
  const g = Number(danas.slice(0, 4)), prije = (n: number) => plusDana(danas, -n), adresa = "Izmišljena ulica 4";
  const kupci: string[] = [], nabavljaci: string[] = [];

  const plati = (partnerId: string, datum: string, isprava: string, dio: (saldo: Centi) => Centi = (s) => s, dospjeloDo = datum) => async () => {
    const o = (await knjige.otvoreneStavke(datum)).filter((x) => x.partnerId === partnerId && (x.dospijece ?? datum) <= dospjeloDo && dio(x.saldo));
    if (o.length) await proknjiziUplatu(knjige, korisnikId, { partnerId, datum, isprava, stavke: o.map((x) => ({ konto: x.konto, veza: x.veza, iznos: dio(x.saldo) })) });
  };
  const podmiri = (konto: string, datum: string, opis: string, isprava: string) => async () => {
    const dug = -((await knjige.brutoBilanca({ od: datum, do: datum })).find((k) => k.konto === konto)?.saldo ?? 0);
    if (dug > 0) await knjige.proknjizi({ datum, opis, isprava, stavke: [{ konto, duguje: dug }, { konto: "1000", potrazuje: dug }], predlozioId: korisnikId, odobrioId: korisnikId });
  };
  const izdaj = (partnerId: string, datum: string, stavke: StavkaIzlaznog[], rok = 15) => izdajRacun(knjige, korisnikId, { partnerId, datum, dospijece: plusDana(datum, rok), stavke });
  const zaprimi = (partnerId: string, datum: string, oznaka: string, stavke: StavkaUlaznog[]) => zaprimiRacun(knjige, korisnikId, { partnerId, oznaka, datum, datumKnjizenja: datum, dospijece: plusDana(datum, 15), stavke });
  const uz25 = (opis: string, konto: string, osnovica: Centi): StavkaUlaznog => ({ opis, konto, osnovica, pdv: "25", pdvIznos: Math.round(osnovica / 4), odbitakPosto: 100 });

  await napuniProbu(knjige, korisnikId, NAZIV_TESTNE, danas, async () => {
    await knjige.dodajKonta(KONTA.map(([broj, naziv]) => ({ broj, naziv })));
    for (const k of KUPCI) kupci.push(await knjige.dodajPartnera({ adresa, ...k }));
    for (const [d] of TROSKOVI) nabavljaci.push(await knjige.dodajPartnera({ adresa, ...d }));
    const programi = await knjige.dodajPartnera({ naziv: "Example Software Ltd.", straniPorezniBroj: "IE1234567T", adresa: "Example Street 1", postanskiBroj: "D01", mjesto: "Dublin", drzava: "IE" });
    const namjestaj = await knjige.dodajPartnera({ naziv: "Stol i stolica d.o.o.", adresa, postanskiBroj: "10000", mjesto: "Zagreb" });
    for (const p of POSLOVI) await knjige.spremiArtikl({ ...p, pdv: "25", aktivan: true, zaliha: false });

    const radnik = { ...PRAZNA_PLACA, opcina: "01333", opcinaRada: "01333", nizaStopa: 2300, visaStopa: 3300, iban: "HR1210010051863000160", adresa: `${adresa}, Zagreb`, tjedniSati: 40 };
    const kredit: Obustava[] = [{ opis: "Rata kredita", iznos: 15_000 }];
    await knjige.spremiRadnike([
      { ...radnik, sifra: "4", ime: "Luka", prezime: "Testni", oib: "44444444446", radnoMjesto: "Programer", zaposlenOd: `${g - 1}-01-01`, bruto: 185_000, obustave: kredit },
      { ...radnik, sifra: "5", ime: "Maja", prezime: "Zamišljena", oib: "55555555551", radnoMjesto: "Voditeljica projekata", zaposlenOd: `${g - 1}-06-01`, bruto: 172_000, djece: 2, neoporezivo: [{ sifra: "65", iznos: 10_000 }] },
      { ...radnik, sifra: "6", ime: "Filip", prezime: "Pokusni", oib: "66666666664", radnoMjesto: "Fotograf, pola radnog vremena", zaposlenOd: `${g - 1}-09-01`, bruto: 70_000, tjedniSati: 20 },
    ], korisnikId, korisnikId);

    const poslovi: DatiraniPosao[] = [[`${g - 1}-03-10`, async () => {
      const r = await zaprimi(namjestaj, `${g - 1}-03-10`, "S-55", [uz25("Radni stolovi", "0312", 320_000), uz25("Mrežni poslužitelj", "0310", 180_000)]);
      await knjige.spremiSredstva([
        { racunId: r.id, stavkaRacuna: 1, inventarniBroj: "0002", naziv: "Radni stolovi", skupina: "ostalo", datumNabave: `${g - 1}-03-10`, datumUporabe: `${g - 1}-03-10`, nabavna: 320_000, godisnjaStopa: 1000, konto: "0312", kontoIspravka: "0319", kontoAmortizacije: "4300", mjesto: "Ured" },
        { racunId: r.id, stavkaRacuna: 2, inventarniBroj: "0003", naziv: "Mrežni poslužitelj", skupina: "racunala", datumNabave: `${g - 1}-03-10`, datumUporabe: `${g - 1}-03-10`, nabavna: 180_000, godisnjaStopa: 5000, konto: "0310", kontoIspravka: "0319", kontoAmortizacije: "4300", mjesto: "Ormar s opremom" },
      ], korisnikId, korisnikId);
    }], [`${g - 1}-03-26`, plati(namjestaj, `${g - 1}-03-26`, "Izvod 7")]];

    for (const godina of [g - 1, g])
      for (let m = 1; m <= 12; m++) {
        const dan = (n: number) => `${godina}-${String(m).padStart(2, "0")}-${String(n).padStart(2, "0")}`, mjesec = dan(1).slice(0, 7), prosli = plusDana(dan(1), -1).slice(0, 7);
        const izvod = (n: number) => `Izvod ${m * 2 + n}`;
        kupci.forEach((kupac, i) => {
          if (i && (m + i) % 2) return;
          const eu = !!KUPCI[i]!.straniPorezniBroj, rok = KUPCI[i]!.rokPlacanja ?? 15, posao = POSLOVI[i ? (m + i) % POSLOVI.length : 1]!, d = dan(3 + i * 3);
          const kolicina = posao.jm === "sat" ? 4 + ((m * 5 + i * 3) % 9) : 1;
          poslovi.push([d, () => izdaj(kupac, d, [
            { ...posao, kolicina: kolicina * 1000, pdv: eu ? "eu-usluge" : "25", ...(i === 1 ? { popust: 1000 } : {}) },
            ...(i === 2 ? [{ ...POSLOVI[3]!, kolicina: 2500, pdv: "25" as const }] : []),
          ], rok)]);
        });
        kupci.forEach((kupac, i) => {
          if (i === 1) return poslovi.push([dan(26), plati(kupac, dan(26), izvod(1), undefined, plusDana(dan(26), -45))]);
          poslovi.push([dan(22), plati(kupac, dan(22), izvod(0), i ? undefined : (s) => (s > 20_000 ? 12_500 : s))]);
        });
        TROSKOVI.forEach(([, d, svakih, opis, konto, osnovica], i) => {
          poslovi.push([dan(27), plati(nabavljaci[i]!, dan(27), izvod(1))]);
          if (m % svakih) return;
          const datum = dan(d), iznos = osnovica + ((m * 37 + i * 11) % 9) * 100 * (i === 1 ? 0 : 1);
          poslovi.push([datum, () => zaprimi(nabavljaci[i]!, datum, `${i + 1}${m}-${godina}`, [uz25(opis, konto, iznos)])]);
        });
        poslovi.push(
          [dan(9), () => zaprimi(programi, dan(9), `INV-${mjesec}`, [{ opis: "Pretplata na programe", konto: "4150", osnovica: 8_900, pdv: "eu-usluge", stopa: 25, pdvIznos: 0, odbitakPosto: 100 }])],
          [dan(27), plati(programi, dan(27), izvod(1))],
          [dan(25), async () => {
            if (`${prosli}-01` < `${g - 1}-01-01`) return;
            const { obrazac: { neto } } = await pregledajPrijavu(knjige, prosli, danas);
            await zakljuciPrijavu(knjige, korisnikId, { razdoblje: prosli, datumKnjizenja: plusDana(dan(1), -1), neto, verzija: 1 }, danas);
          }],
          [dan(11), podmiri("2310", dan(11), "Uplata obustava iz plaća", izvod(-1))],
          [dan(28), podmiri("2410", dan(28), "Uplata PDV-a", izvod(1))],
        );
      }
    poslovi.push([`${g - 1}-11-20`, async () => {
      const r = (await knjige.racuni("izlazni", { od: `${g - 1}-11-01`, do: `${g - 1}-11-19` })).find((x) => x.partner === KUPCI[2]!.naziv);
      if (r) await izdajRacun(knjige, korisnikId, { partnerId: kupci[2]!, datum: `${g - 1}-11-20`, dospijece: `${g - 1}-11-20`, ispravlja: r.id, stavke: [{ ...POSLOVI[3]!, kolicina: -1000, pdv: "25" }] });
    }]);
    return poslovi;
  });

  const skladisteId = (await knjige.skladista())[0]!.id, tiskara = (await knjige.partneri()).find((p) => p.naziv === "Tiskara d.o.o.")!.id;
  const artikl = (naziv: string, cijena: number) => knjige.spremiArtikl({ naziv, jm: "kom", cijena, pdv: "25", kpd: "17.23.13", konto: "7600", aktivan: true, zaliha: true });
  const kalendar = await artikl("Zidni kalendar", 98_000), razglednice = await artikl("Komplet razglednica", 62_500), torba = await artikl("Platnena torba", 118_000);
  const nabava = await zaprimi(tiskara, prije(16), "TI-91", [uz25("Kalendari, 150 kom", "6500", 67_500), uz25("Razglednice, 300 kompleta", "6500", 84_000), uz25("Torbe, 100 kom", "6500", 52_000)]);
  await proknjiziRobni(knjige, korisnikId, { vrsta: "primka", datum: prije(16), skladisteId, racunId: nabava.id, zavisni: 0, stavke: [{ artiklId: kalendar, kolicina: 150_000, vrijednost: 67_500 }, { artiklId: razglednice, kolicina: 300_000, vrijednost: 84_000 }, { artiklId: torba, kolicina: 100_000, vrijednost: 52_000 }] });
  for (const [i, artiklId, naziv, cijena, kolicina] of [[0, kalendar, "Zidni kalendar", 98_000, 40_000], [1, razglednice, "Komplet razglednica", 62_500, 120_000], [3, torba, "Platnena torba", 118_000, 25_000]] as const) {
    const r = await izdaj(kupci[i]!, danas, [{ naziv, jm: "kom", kolicina, cijena, pdv: "25", kpd: "17.23.13", konto: "7600", artiklId }]);
    await proknjiziRobni(knjige, korisnikId, { vrsta: "izdatnica", datum: danas, skladisteId, racunId: r.id, stavke: [{ artiklId, kolicina }] });
  }
}
