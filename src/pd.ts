import { el, eura, type Izdanje, metapodaci, niz, odbij, razdvojiAdresu, SHEME } from "./eporezna.ts";
import { type GodisnjiIzvjestaji, godisnjiIzvjestaji } from "./izvjestaji.ts";
import type { Centi, Knjige, Konto } from "./knjige.ts";
import { gubiciIzKnjiga } from "./preneseno.ts";
import type { Postavke } from "./racuni.ts";

export const RUCNI_PD = ["5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "27", "28", "29", "30", "31", "32", "33", "33.a", "34.1", "34.2",
  "46", "47", "49.1", "49.2", "49.3", "49.4", "50.1", "50.2", "50.3", "50.4", "54", "56"] as const;
export type RucniPd = (typeof RUCNI_PD)[number];

const PRAG = 100_000_000, NIZA = 1000, VISA = 1800;
export const ZADNJA_PD = 2026;
export const NOVI_PD = 2026;
export const rucniPd = (godina: number): RucniPd[] => RUCNI_PD.filter((r) => r !== (godina >= NOVI_PD ? "50.4" : "33.a"));
export const redomPd = (a: string, b: string): number => { const [x, y] = [a, b].map((r) => { const [cijelo, dio] = r.split("."); return Number(cijelo) * 10 + (dio === "a" ? 1 : Number(dio ?? 0)); }); return x! - y!; };
const PRVA_PD = 2025;

export interface UnosPd {
  sifraDjelatnosti: string;
  brojZaposlenih: number | null;
  iznosi: Partial<Record<RucniPd, Centi>>;
  konta: { redak: RucniPd; konto: string; posto: number }[];
  gubici: { godina: number; iznos: Centi }[];
  darovanja: { opca: Centi; hrana: Centi; primatelji: { naziv: string; oib: string; iznos: Centi }[]; priznato: Centi | null };
  povrat?: "racun" | "predujam" | null;
}

export interface RedGubitka { godina: number; preneseni: Centi; dobit: Centi; gubitak: Centi; prestaje: Centi; zaPrijenos: Centi }
export interface PrijavaPd {
  godina: number;
  od: string;
  do: string;
  unos: UnosPd;
  spremljeno: boolean;
  redci: Record<string, Centi>;
  izKnjiga: Partial<Record<RucniPd, Centi>>;
  gubici: RedGubitka[];
  darovanja: { opca: Centi; hrana: Centi; posebna: Centi; ukupno: Centi; priznato: Centi; udioPrethodne: number; udioTekuce: number };
  upozorenja: string[];
}

export const PRAZAN_PD: UnosPd = { sifraDjelatnosti: "", brojZaposlenih: null, iznosi: {}, konta: [], gubici: [], darovanja: { opca: 0, hrana: 0, primatelji: [], priznato: null } };

const jeSponzorstvo = (naziv: string) => /sponzorstv.*umanjuj/i.test(naziv);
export const predloziKonta = (konta: Konto[], godina: number): UnosPd["konta"] => konta.flatMap(({ broj, naziv }): UnosPd["konta"] =>
  !/^4/.test(broj) ? [] : /reprezentacij/i.test(naziv) ? [{ redak: "6", konto: broj, posto: 50 }] : /kazn/i.test(naziv) ? [{ redak: "11", konto: broj, posto: 100 }]
    : godina >= NOVI_PD && jeSponzorstvo(naziv) ? [{ redak: "33.a", konto: broj, posto: 100 }] : []);

const nepostojeci = (u: UnosPd, godina: number) => [...new Set([...(Object.keys(u.iznosi) as RucniPd[]).filter((r) => u.iznosi[r]), ...u.konta.map((k) => k.redak)])].filter((r) => !rucniPd(godina).includes(r));

export function provjeriPd(u: UnosPd, godina: number): void {
  for (const r of nepostojeci(u, godina)) odbij(`Redak ${r} ne postoji na obrascu za ${godina}. Odaberite drugi`);
  if (u.sifraDjelatnosti && !/^\d{5}$/.test(u.sifraDjelatnosti)) odbij("Šifra djelatnosti ima pet znamenki, bez točaka");
  if (new Set(u.gubici.map((g) => g.godina)).size !== u.gubici.length) odbij("Gubitak iste godine upisan je dvaput");
  if (u.gubici.some((g) => g.godina >= godina || g.godina < godina - 5)) odbij(`Gubitak se prenosi najviše pet godina, pa se za ${godina}. upisuju gubici od ${godina - 5}. do ${godina - 1}`);
}

const udio = (dio: Centi, cijelo: Centi) => (cijelo > 0 ? Math.round((dio * 10_000) / cijelo) : 0);

export function izracunajPd(godina: number, prihodi: Centi, rashodi: Centi, prihodiPrije: Centi, izKnjiga: PrijavaPd["izKnjiga"], u: UnosPd): Pick<PrijavaPd, "redci" | "gubici" | "darovanja"> {
  const posebna = u.darovanja.primatelji.reduce((a, p) => a + p.iznos, 0), ukupno = u.darovanja.opca + u.darovanja.hrana + posebna;
  const priznato = u.darovanja.priznato ?? Math.min(u.darovanja.opca, Math.floor(prihodiPrije * 0.02)) + u.darovanja.hrana + posebna;
  const v: Record<string, Centi> = {};
  for (const r of rucniPd(godina)) v[r] = (u.iznosi[r] ?? 0) + (izKnjiga[r] ?? 0);
  if (u.iznosi["14"] === undefined) v["14"] = Math.max(ukupno - priznato, 0);
  const zbroj = (...r: string[]) => r.reduce((a, x) => a + (v[x] ?? 0), 0), od = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
  v["1"] = prihodi; v["2"] = rashodi; v["3"] = Math.max(prihodi - rashodi, 0); v["4"] = Math.max(rashodi - prihodi, 0);
  v["26"] = zbroj(...od(5, 25)); v["34"] = zbroj("34.1", "34.2"); v["35"] = zbroj(...od(27, 34), "33.a");
  const rezultat = prihodi - rashodi + v["26"] - v["35"], preneseno = u.gubici.reduce((a, g) => a + g.iznos, 0), osnovica = Math.max(rezultat - preneseno, 0), zaPrijenos = rezultat < preneseno;
  Object.assign(v, { 36: zaPrijenos ? 0 : rezultat, 37: zaPrijenos ? 0 : preneseno, 38: osnovica, 39: zaPrijenos ? rezultat : 0, 40: zaPrijenos ? preneseno : 0, 41: zaPrijenos ? rezultat - preneseno : 0 });
  v["42"] = osnovica; v["43"] = prihodi > PRAG ? VISA : NIZA; v["44"] = Math.round((osnovica * v["43"]) / 10_000);
  v["45"] = zbroj("46", "47"); v["49"] = zbroj("49.1", "49.2", "49.3", "49.4"); v["50"] = zbroj("50.1", "50.2", "50.3", "50.4"); v["51"] = zbroj("49", "50"); v["52"] = zbroj("45", "51");
  v["53"] = Math.max(v["44"] - v["52"], 0); v["55"] = Math.max(v["53"] - v["54"]!, 0); v["57"] = Math.max(v["55"] - v["56"]!, 0); v["58"] = Math.max(v["56"]! - v["55"], 0); v["59"] = Math.round(v["55"] / 12);

  let dobit = Math.max(rezultat, 0);
  const po = new Map(u.gubici.map((g) => [g.godina, g.iznos])), gubici: RedGubitka[] = Array.from({ length: 10 }, (_, i) => {
    const g = godina - 10 + i, preneseni = po.get(g) ?? 0, iskoristeno = Math.min(preneseni, dobit), ostaje = preneseni - iskoristeno;
    dobit -= iskoristeno;
    return { godina: g, preneseni, dobit: 0, gubitak: 0, prestaje: g <= godina - 5 ? ostaje : 0, zaPrijenos: g <= godina - 5 ? 0 : ostaje };
  });
  gubici.push({ godina, preneseni: preneseno, dobit: Math.max(rezultat, 0), gubitak: Math.max(-rezultat, 0), prestaje: 0, zaPrijenos: Math.max(-rezultat, 0) });
  return { redci: v, gubici, darovanja: { ...u.darovanja, posebna, ukupno, priznato, udioPrethodne: udio(u.darovanja.opca, prihodiPrije), udioTekuce: udio(u.darovanja.opca, prihodi) } };
}

export async function prijavaPd(knjige: Knjige, godina: number, danas: string, izvjestaji?: GodisnjiIzvjestaji): Promise<PrijavaPd> {
  const g = izvjestaji ?? (await godisnjiIzvjestaji(knjige, godina, danas)), spremljen = await knjige.unosPd(godina), konta = await knjige.konta();
  const gubiciPrije = spremljen ? [] : await gubiciIzKnjiga(knjige, godina, danas), unos = spremljen ?? { ...PRAZAN_PD, konta: predloziKonta(konta, godina), gubici: gubiciPrije };
  const promet = await knjige.brutoBilanca({ od: `${godina}-01-01`, do: g.naDan }, true), izKnjiga: PrijavaPd["izKnjiga"] = {};
  const dodaj = (r: RucniPd, c: Centi) => { if (c) izKnjiga[r] = (izKnjiga[r] ?? 0) + c; };
  for (const k of unos.konta) dodaj(k.redak, Math.round((promet.filter((z) => z.konto.startsWith(k.konto)).reduce((a, z) => a + z.duguje - z.potrazuje, 0) * k.posto) / 100));
  dodaj("5", (await knjige.knjizenjaImovine()).filter((x) => x.mjesec.startsWith(String(godina)) && !x.storniran).reduce((a, x) => a + x.nepriznato, 0));
  const upozorenja = g.upozorenja.filter((x) => !x.startsWith("Aktiva")), i = izracunajPd(godina, g.tekuca["rdg:IX"]!, g.tekuca["rdg:X"]!, g.prethodna["rdg:IX"]!, izKnjiga, unos);
  if (!spremljen) upozorenja.push("Unos za ovu godinu još nije spremljen. Pregledajte povećanja i smanjenja dobiti, gubitke i uplaćene predujmove.");
  if (gubiciPrije.length) upozorenja.push("Preneseni gubici izračunati su iz knjiga prošlih godina. Usporedite ih s predanom prijavom poreza na dobit.");
  for (const r of nepostojeci(unos, godina)) upozorenja.push(`Redak ${r} ne postoji na obrascu za ${godina}., pa njegov iznos nije uračunat. Pregledajte i ostale olakšice iz retka 50.`);
  if (godina >= NOVI_PD && !unos.konta.some((k) => k.redak === "33.a") && !unos.iznosi["33.a"]) {
    const s = promet.filter((z) => z.duguje !== z.potrazuje && jeSponzorstvo(konta.find((k) => k.broj === z.konto)?.naziv ?? "")).map((z) => z.konto);
    if (s.length) upozorenja.push(`Na kontu ${s.join(", ")} ima sponzorstava koja umanjuju osnovicu, a redak 33.a je prazan.`);
  }
  if (i.redci["51"]! > i.redci["44"]!) upozorenja.push("Poticaji za ulaganja u retku 51. veći su od porezne obveze u retku 44.");
  if (godina >= NOVI_PD && i.redci["58"] && !unos.povrat) upozorenja.push("Odaberite hoće li se razlika za povrat vratiti na račun ili uračunati u sljedeće razdoblje.");
  if (unos.brojZaposlenih === null) upozorenja.push("Upišite broj zaposlenih na osnovi stvarnih sati rada.");
  if (i.darovanja.opca > 0 && !g.prethodna["rdg:IX"]) upozorenja.push("Za prethodnu godinu nema prihoda u knjigama, pa upišite porezno priznata darovanja.");
  return { godina, od: `${godina}-01-01`, do: `${godina}-12-31`, unos, spremljeno: !!spremljen, izKnjiga, ...i, upozorenja };
}

export function pdXml(d: PrijavaPd, p: Postavke, izdanje: Izdanje): string {
  if (d.godina > ZADNJA_PD) odbij(`Za razdoblja od ${ZADNJA_PD + 1}. program još nema provjeren obrazac PD`);
  if (d.godina < PRVA_PD) odbij(`Datoteka se može napraviti za razdoblja od ${PRVA_PD}., jer su raniji obrasci drukčiji`);
  if (d.unos.brojZaposlenih === null) odbij("Upišite broj zaposlenih na osnovi stvarnih sati rada");
  const { ulica, broj } = razdvojiAdresu(p.adresa), x = d.darovanja, polje = (redak: string) => el(`Podatak${redak.replace(".", "")}`, eura(d.redci[redak]!));
  const redci = Object.keys(d.redci).sort(redomPd), verzija = d.godina >= NOVI_PD ? 11 : 9, zaPovrat = verzija === 11 && d.unos.povrat === "racun" ? d.redci["58"]! : 0;
  const primatelji = d.unos.darovanja.primatelji.map((y) => el("Primatelj", [el("NazivPrimatelja", niz(y.naziv, "Naziv primatelja")), el("OibPrimatelja", y.oib), el("IznosDarovanja", eura(y.iznos))]));
  return `<?xml version="1.0" encoding="UTF-8"?>\n${el("ObrazacPD", [
    metapodaci("Prijava poreza na dobit", `ObrazacPD-v${verzija}-0`, izdanje),
    el("Zaglavlje", [
      el("Razdoblje", [el("DatumOd", d.od), el("DatumDo", d.do)]),
      el("Obveznik", [el("Naziv", niz(p.naziv, "Naziv tvrtke")), el("OIB", p.oib), el("SifraDjelatnosti", d.unos.sifraDjelatnosti), el("Adresa", [el("Mjesto", niz(p.mjesto, "Mjesto")), el("Ulica", niz(ulica, "Ulica")), el("Broj", broj)])]),
      el("BrojZaposlenih", String(d.unos.brojZaposlenih)), el("Racuni", ""),
    ]),
    el("Tijelo", [
      ...redci.map(polje),
      ...d.gubici.flatMap((g, i) => { const n = String(10 - i).padStart(2, "0"); return [el(`Godina${n}`, String(g.godina)), ...([["PG", g.preneseni], ["DO", g.dobit], ["GU", g.gubitak], ["GPPP", g.prestaje], ["GP", g.zaPrijenos]] as const).map(([k, c]) => el(`Podatak${k}${n}`, eura(c)))]; }),
      el("Podatak110", eura(x.opca)), el("Podatak111", eura(x.udioPrethodne)), el("Podatak112", eura(x.udioTekuce)), el("Podatak120", eura(x.hrana)), el("Podatak130", eura(x.posebna)),
      ...(primatelji.length ? [el("Primatelji", primatelji)] : []), el("Podatak140", eura(x.ukupno)), el("Podatak150", eura(x.priznato)),
      ...(zaPovrat ? [el("PovratPoreza", [el("Povrat", "1"), el("IznosZaPovrat", eura(zaPovrat)), el("PovratNaRacun", [el("BrojRacuna", p.iban)])])] : []),
    ]),
  ], ` verzijaSheme="${verzija}.0" xmlns="${SHEME}/zahtjevi/ObrazacPD/v${verzija}-0"`)}\n`;
}
