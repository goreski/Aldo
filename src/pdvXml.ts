import { el, eura, imeIPrezime, type Izdanje, metapodaci, niz, odbij, razdvojiAdresu, SHEME } from "./eporezna.ts";
import type { Centi, Razdoblje } from "./knjige.ts";
import type { PodaciPrijave, RazdobljePdv, RedZbirne } from "./pdv.ts";
import type { Postavke } from "./racuni.ts";

export type Povrat = "racun" | "predujam";

interface Vrsta { shema: string; verzija: string; naslov: string }
const PDV: Vrsta = { shema: "ObrazacPDV", verzija: "11.0", naslov: "Prijava poreza na dodanu vrijednost" };
const ZP: Vrsta = { shema: "ObrazacZP", verzija: "1.0", naslov: "Zbirna prijava za isporuke dobara i usluga u druge države članice Europske unije" };
const PDVS: Vrsta = { shema: "ObrazacPDVS", verzija: "1.0", naslov: "Prijava za stjecanje dobara i primljene usluge iz drugih država članica Europske unije" };

function obrazac(v: Vrsta, r: Razdoblje, p: Postavke, izdanje: Izdanje, tijelo: string[]): string {
  const ispostava = p.ispostava ?? odbij("U podacima tvrtke upišite šifru ispostave Porezne uprave");
  const [ime, prezime] = imeIPrezime(izdanje.autor);
  const oznaka = `v${v.verzija.replace(".", "-")}`, { ulica, broj } = razdvojiAdresu(p.adresa);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${el(v.shema, [
    metapodaci(v.naslov, `${v.shema}-${oznaka}`, izdanje),
    el("Zaglavlje", [
      el("Razdoblje", [el("DatumOd", r.od), el("DatumDo", r.do)]),
      el("Obveznik", [el("Naziv", niz(p.naziv, "Naziv tvrtke")), el("OIB", p.oib), el("Adresa", [el("Mjesto", niz(p.mjesto, "Mjesto")), el("Ulica", niz(ulica, "Ulica")), el("Broj", broj)])]),
      el("ObracunSastavio", [el("Ime", ime), el("Prezime", prezime)]),
      el("Ispostava", ispostava),
    ]),
    el("Tijelo", tijelo),
  ], ` verzijaSheme="${v.verzija}" xmlns="${SHEME}/zahtjevi/${v.shema}/${oznaka}"`)}\n`;
}

export function pdvXml(r: RazdobljePdv, d: Pick<PodaciPrijave, "obrazac" | "poNaplati">, p: Postavke, povrat: Povrat, izdanje: Izdanje): string {
  if (r.od < "2026-01-01") odbij("Datoteka se može napraviti za razdoblja od 2026., jer su raniji obrasci drukčiji");
  const { redci, ukupno, neto } = d.obrazac, red = (redak: string) => redci.find((x) => x.redak === redak) ?? { vrijednost: 0, porez: 0 };
  const jedan = (broj: number, redak: string) => el(`Podatak${broj}`, eura(red(redak).vrijednost));
  const dva = (broj: number, redak: string, [a, b]: readonly [string, string] = ["Vrijednost", "Porez"], manje = 0) => el(`Podatak${broj}`, [el(a, eura(red(redak).vrijednost - manje)), el(b, eura(red(redak).porez))]);
  const hrana = ["NabavnaVrijednost", "ProdajnaVrijednost"] as const, od1 = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  for (const redak of ["VI.1", ...od1(5).map((i) => `VI.1.${i}`)]) if (red(redak).vrijednost < 0) odbij(`Redak ${redak}. u ePoreznoj ne smije biti negativan`);
  const zaPovrat = Math.max(-neto, 0), naRacun = povrat === "racun" ? zaPovrat : 0;
  return obrazac(PDV, r, p, izdanje, [
    el("Podatak000", eura(ukupno)),
    jedan(100, "I"), ...od1(11).map((i) => jedan(100 + i, `I.${i}`)),
    dva(200, "II"), ...od1(15).map((i) => dva(200 + i, `II.${i}`)),
    dva(300, "III", undefined, red("III.15").vrijednost), ...od1(14).map((i) => dva(300 + i, `III.${i}`)), el("Podatak315", eura(red("III.15").porez)),
    el("Podatak400", eura(neto)), el("Podatak500", "0.00"),
    jedan(610, "VI.1"), ...od1(5).map((i) => jedan(610 + i, `VI.1.${i}`)), ...od1(4).map((i) => jedan(610 + i * 10, `VI.${i + 1}`)),
    el("Podatak660", String(d.poNaplati)),
    ...od1(3).map((i) => dva(700 + i, `VII.${i}`, hrana)), dva(704, "VII", hrana),
    el("Povrat", eura(naRacun)), ...(naRacun ? [el("PovratIBAN", p.iban)] : []), "<PodaciZaUstup/>",
    el("Predujam", eura(zaPovrat - naRacun)), el("UstupPovrata", "0.00"),
  ]);
}

const EU = new Set("AT BE BG CY CZ DE DK EE EL ES FI FR HU IE IT LT LU LV MT NL PL PT RO SE SI SK XI".split(" "));

export function zbirniRedovi(r: RazdobljePdv, redovi: RedZbirne[]): { drzava: string; broj: string; dobra: Centi; usluge: Centi }[] {
  if (r.oznaka.includes("T")) odbij("Zbirna prijava i PDV-S predaju se za jedan mjesec");
  if (r.od < "2023-01-01") odbij("Datoteka se može napraviti za razdoblja od 2023.");
  const poBroju = new Map<string, { drzava: string; broj: string; dobra: Centi; usluge: Centi }>();
  for (const x of redovi) {
    const t = (x.porezniBroj ?? "").replace(/[\s.\-/]/g, "").toUpperCase().replace(/^GR/, "EL"), drzava = t.slice(0, 2), broj = t.slice(2);
    if (!EU.has(drzava) || !broj || broj.length > 12) odbij(`Partner ${x.partner} nema ispravan PDV broj s oznakom države, na primjer DE123456789`);
    const z = poBroju.get(t) ?? { drzava, broj, dobra: 0, usluge: 0 };
    z.dobra += x.dobra;
    z.usluge += x.usluge;
    poBroju.set(t, z);
  }
  const svi = [...poBroju.values()].filter((x) => x.dobra || x.usluge);
  if (!svi.length) odbij("U ovom mjesecu nema iznosa za tu prijavu");
  return svi;
}

export function zbirnaXml(vrsta: "zp" | "pdv-s", r: RazdobljePdv, redovi: RedZbirne[], p: Postavke, izdanje: Izdanje): string {
  const svi = zbirniRedovi(r, redovi);
  const iznosi = (x: { dobra: Centi; usluge: Centi }) => (vrsta === "zp" ? [x.dobra, 0, 0, x.usluge] : [x.dobra, x.usluge]).map((c, i) => el(`I${i + 1}`, eura(c)));
  return obrazac(vrsta === "zp" ? ZP : PDVS, r, p, izdanje, [
    el("Isporuke", svi.map((x, i) => el("Isporuka", [el("RedBr", String(i + 1)), el("KodDrzave", x.drzava), el("PDVID", x.broj), ...iznosi(x)]))),
    el("IsporukeUkupno", iznosi({ dobra: svi.reduce((a, x) => a + x.dobra, 0), usluge: svi.reduce((a, x) => a + x.usluge, 0) })),
  ]);
}
