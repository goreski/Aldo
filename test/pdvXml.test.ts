import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import { expect, test } from "vitest";
import { validateXML } from "xmllint-wasm";
import { type RedakObrasca, razdobljePdv, type RedZbirne, type RucniPodatak, sastaviObrazac, type ZapisPdv } from "../src/pdv.ts";
import { razdvojiAdresu } from "../src/eporezna.ts";
import { pdvXml, zbirnaXml } from "../src/pdvXml.ts";
import type { Postavke } from "../src/racuni.ts";

const P: Postavke = {
  naziv: "Primjer <A&B> d.o.o.", oib: "12345678903", adresa: "Ulica grada Vukovara 12a", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", ispostava: "3314",
  uSustavuPdv: true, poNaplati: true, prostor: "1", uredaj: "1", rokPlacanja: 15, konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000" },
};
const IZDANJE = { id: "2A0E165C-8194-4fab-befa-50e6ac7c9729", vrijeme: "2026-12-23T09:30:00", autor: "Ana Marija Horvat" }, OZUJAK = razdobljePdv("2026-03");

async function greske(xml: string, mapa: "pdv" | "zp" | "pdv-s"): Promise<string[]> {
  const put = join(import.meta.dirname, "sheme", mapa), sheme = readdirSync(put).map((fileName) => ({ fileName, contents: readFileSync(join(put, fileName), "utf8") }));
  const glavna = (s: { fileName: string }) => /^Obrazac[A-Z]+-v/.test(s.fileName);
  const r = await validateXML({ xml: { fileName: "obrazac.xml", contents: xml }, schema: sheme.filter(glavna), preload: sheme.filter((s) => !glavna(s)) });
  return r.errors.map((e) => e.message);
}
const citaj = (xml: string) => new XMLParser({ parseTagValue: false }).parse(xml);
const rucno = (x: Partial<RucniPodatak>[]) => x.map((r) => ({ redak: "I.1", vrijednost: 0, porez: 0, opis: "x", ...r }));
const prijava = (x: Partial<RucniPodatak>[], poNaplati = true) => ({ obrazac: sastaviObrazac([] as ZapisPdv[], rucno(x)), poNaplati });

test("prijava za uplatu prolazi službenu shemu i svaki redak dolazi u svoje polje", async () => {
  const stopa = (r: string) => ({ redak: r, vrijednost: 10_000 + Number(r.split(".")[1]), porez: 500 + Number(r.split(".")[1]) });
  const svi: Partial<RedakObrasca>[] = [
    ...Array.from({ length: 11 }, (_, i) => ({ redak: `I.${i + 1}`, vrijednost: 100 + i })), ...Array.from({ length: 15 }, (_, i) => stopa(`II.${i + 1}`)), ...Array.from({ length: 14 }, (_, i) => ({ ...stopa(`III.${i + 1}`), porez: 100 + i })),
    { redak: "III.15", vrijednost: 7777, porez: -205 }, { redak: "VI.1.2", vrijednost: 3 }, { redak: "VI.4", vrijednost: 4 }, { redak: "VI.5", vrijednost: -5 }, { redak: "VII.3", vrijednost: 30, porez: 40 },
  ];
  const d = prijava(svi), xml = pdvXml(OZUJAK, d, P, "racun", IZDANJE);
  expect(await greske(xml, "pdv")).toEqual([]);
  const o = citaj(xml).ObrazacPDV, t = o.Tijelo, broj = (r: string) => d.obrazac.redci.find((x) => x.redak === r)!;
  expect(o.Zaglavlje).toEqual({
    Razdoblje: { DatumOd: "2026-03-01", DatumDo: "2026-03-31" }, Obveznik: { Naziv: "Primjer <A&B> d.o.o.", OIB: "12345678903", Adresa: { Mjesto: "Zagreb", Ulica: "Ulica grada Vukovara", Broj: "12a" } },
    ObracunSastavio: { Ime: "Ana", Prezime: "Marija Horvat" }, Ispostava: "3314",
  });
  expect(t).toMatchObject({
    Podatak101: "1.00", Podatak111: "1.10", Podatak201: { Vrijednost: "100.01", Porez: "5.01" }, Podatak215: { Vrijednost: "100.15", Porez: "5.15" }, Podatak314: { Vrijednost: "100.14", Porez: "1.13" }, Podatak315: "-2.05",
    Podatak610: "0.03", Podatak612: "0.03", Podatak640: "0.04", Podatak650: "-0.05", Podatak660: "true", Podatak703: { NabavnaVrijednost: "0.30", ProdajnaVrijednost: "0.40" }, Podatak704: { NabavnaVrijednost: "0.30", ProdajnaVrijednost: "0.40" }, Povrat: "0.00", Predujam: "0.00",
  });
  const c = (x: string) => Math.round(Number(x) * 100), zbroj = (od: number, do_: number, sto: string) => Array.from({ length: do_ - od + 1 }, (_, i) => c(t[`Podatak${od + i}`][sto])).reduce((a, b) => a + b, 0);
  expect(c(t.Podatak300.Vrijednost)).toBe(zbroj(301, 314, "Vrijednost"));
  expect(c(t.Podatak300.Porez)).toBe(zbroj(301, 314, "Porez") + c(t.Podatak315));
  expect(c(t.Podatak000)).toBe(c(t.Podatak100) + c(t.Podatak200.Vrijednost));
  expect(c(t.Podatak400)).toBe(broj("II").porez - broj("III").porez);
  expect(t.PovratIBAN).toBeUndefined();
});

test("povrat ide na račun ili ostaje kao predujam", async () => {
  const d = prijava([{ redak: "III.3", vrijednost: 4000, porez: 1005 }], false);
  const [racun, predujam] = [pdvXml(razdobljePdv("2026-T1"), d, P, "racun", IZDANJE), pdvXml(OZUJAK, d, P, "predujam", IZDANJE)];
  expect([...(await greske(racun, "pdv")), ...(await greske(predujam, "pdv"))]).toEqual([]);
  expect(citaj(racun).ObrazacPDV.Tijelo).toMatchObject({ Podatak400: "-10.05", Podatak660: "false", Povrat: "10.05", PovratIBAN: P.iban, Predujam: "0.00" });
  expect(citaj(predujam).ObrazacPDV.Tijelo).toMatchObject({ Podatak400: "-10.05", Povrat: "0.00", Predujam: "10.05" });
  expect(predujam).not.toContain("PovratIBAN");
  expect(citaj(racun).ObrazacPDV.Zaglavlje.Razdoblje).toEqual({ DatumOd: "2026-01-01", DatumDo: "2026-03-31" });
});

test("provjera prema shemi doista hvata grešku", async () => {
  const xml = pdvXml(OZUJAK, prijava([]), P, "racun", IZDANJE);
  expect(await greske(xml, "pdv")).toEqual([]);
  expect((await greske(xml.replace("<Ispostava>3314", "<Ispostava>33"), "pdv")).length).toBeGreaterThan(0);
  expect((await greske(xml.replace(/<Podatak500>.*\n/, ""), "pdv")).length).toBeGreaterThan(0);
});

test("ZP i PDV-S prolaze sheme, isti broj ide u jedan redak, a Grčka je EL", async () => {
  const red = (x: Partial<RedZbirne>): RedZbirne => ({ partner: "Fremd", porezniBroj: "DE123456789", drzava: "DE", dobra: 0, usluge: 0, ...x });
  const redovi = [red({ dobra: 10_000 }), red({ porezniBroj: "de 123 456 789", usluge: 500 }), red({ porezniBroj: "GR123456789", usluge: -250 }), red({ porezniBroj: "SI12345678" })];
  const [zp, s] = [zbirnaXml("zp", OZUJAK, redovi, P, IZDANJE), zbirnaXml("pdv-s", OZUJAK, redovi, P, IZDANJE)];
  expect([...(await greske(zp, "zp")), ...(await greske(s, "pdv-s"))]).toEqual([]);
  expect(citaj(zp).ObrazacZP.Tijelo).toEqual({
    Isporuke: { Isporuka: [
      { RedBr: "1", KodDrzave: "DE", PDVID: "123456789", I1: "100.00", I2: "0.00", I3: "0.00", I4: "5.00" },
      { RedBr: "2", KodDrzave: "EL", PDVID: "123456789", I1: "0.00", I2: "0.00", I3: "0.00", I4: "-2.50" },
    ] }, IsporukeUkupno: { I1: "100.00", I2: "0.00", I3: "0.00", I4: "2.50" },
  });
  expect(citaj(s).ObrazacPDVS.Tijelo.IsporukeUkupno).toEqual({ I1: "100.00", I2: "2.50" });
  const krivo = (x: RedZbirne[], r = OZUJAK) => () => zbirnaXml("zp", r, x, P, IZDANJE);
  expect(krivo([red({ porezniBroj: null, dobra: 1 })])).toThrow("nema ispravan PDV broj");
  expect(krivo([])).toThrow("nema iznosa");
  expect(krivo(redovi, razdobljePdv("2026-T1"))).toThrow("jedan mjesec");
});

test("što nedostaje piše jasno", () => {
  const xml = (p: Partial<Postavke> = {}, autor = IZDANJE.autor, r = OZUJAK, x: Partial<RucniPodatak>[] = []) => () => pdvXml(r, prijava(x), { ...P, ...p }, "racun", { ...IZDANJE, autor });
  expect(xml({ ispostava: undefined })).toThrow("šifru ispostave");
  expect(xml({}, "Ana")).toThrow("ime i prezime");
  expect(xml({}, undefined, razdobljePdv("2025-12"))).toThrow("od 2026.");
  expect(xml({}, undefined, undefined, [{ redak: "VI.1.1", vrijednost: -1 }])).toThrow("ne smije biti negativan");
});

test("ulica i kućni broj", () => {
  expect(["Ilica 5", "Savska cesta 144 a", "Ulica 30. svibnja 1990. 12/B", "Donje Selo bb", "Riva, 7", "Trg", "Ulica 1990."].map(razdvojiAdresu)).toEqual([
    { ulica: "Ilica", broj: "5" }, { ulica: "Savska cesta", broj: "144a" }, { ulica: "Ulica 30. svibnja 1990.", broj: "12/B" }, { ulica: "Donje Selo", broj: "bb" }, { ulica: "Riva", broj: "7" }, { ulica: "Trg", broj: "" }, { ulica: "Ulica 1990.", broj: "" },
  ]);
});
