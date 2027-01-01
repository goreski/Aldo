import { expect, test } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { type Novost, novosti } from "../src/novosti.ts";
import { uskladi, vidljivi } from "../web/src/sklonjeno.ts";

const knjige = (x: Partial<Record<keyof Knjige, unknown>> = {}, zakljucene: string[] = []) => {
  const o: Record<string, unknown> = { postavke: { uSustavuPdv: true }, stanje: { prviDatum: "2026-01-01" }, place: [], isplate: [], bezJira: [], otvoreniERacuni: [], racuni: [], dokumenti: [], otvoreneStavke: [], obavljeniRokovi: [], arhiv: [], najam: { nekretnine: [], ugovori: [], primici: [] }, ...x };
  return { ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, async () => v])), pdvPrijave: async (r: string) => (zakljucene.includes(r) ? [{}] : []) } as unknown as Knjige;
};
const sve = (danas: string, k: Knjige, o: { nedostupni?: []; certifikatDo?: string } = {}) => novosti(k, { danas, nedostupni: [], ...o });
const DO_LISTOPADA = Array.from({ length: 10 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);

test("rok za PDV javlja se deset dana prije, a nakon roka samo ako prijava nije zaključena", async () => {
  expect(await sve("2026-12-20", knjige({}, DO_LISTOPADA))).toEqual([]);
  expect(await sve("2026-12-21", knjige({}, DO_LISTOPADA))).toEqual([{ vrsta: "pdv-rok", oznaka: "2026-11", rok: "2026-12-31" }]);
  expect(await sve("2026-12-21", knjige({}, [...DO_LISTOPADA, "2026-11"]))).toEqual([]);
  expect(await sve("2027-01-04", knjige({}, DO_LISTOPADA))).toEqual([{ vrsta: "pdv-kasni", koliko: 1 }]);
});
test("PDV prati postavke tvrtke i ne gleda razdoblja prije prvog knjiženja", async () => {
  expect(await sve("2026-12-25", knjige({ postavke: { uSustavuPdv: false } }))).toEqual([]);
  expect(await sve("2026-12-25", knjige({ postavke: null }))).toEqual([]);
  expect(await sve("2026-12-25", knjige({ stanje: { prviDatum: "2026-11-15" } }))).toEqual([{ vrsta: "pdv-rok", oznaka: "2026-11", rok: "2026-12-31" }]);
  expect(await sve("2026-12-25", knjige({ postavke: { uSustavuPdv: true, razdobljePdv: "tromjesecje" }, stanje: { prviDatum: "2026-08-01" } }))).toEqual([{ vrsta: "pdv-kasni", koliko: 1 }]);
});
test("JOPPD se javlja do prvog radnog dana nakon isplate, i samo za proknjiženu plaću", async () => {
  const place = [{ redovi: [{}], storniran: false, datumIsplate: "2026-12-24" }, { redovi: null, storniran: false, datumIsplate: "2026-12-28" }, { redovi: [{}], storniran: true, datumIsplate: "2026-12-28" }];
  const k = knjige({ place, postavke: null }), joppd = { vrsta: "joppd", isplata: "2026-12-24", rok: "2026-12-28" };
  expect(await sve("2026-12-20", k)).toEqual([]);
  expect(await sve("2026-12-21", k)).toEqual([joppd]);
  expect(await sve("2026-12-28", k)).toEqual([joppd]);
  expect(await sve("2026-12-29", k)).toEqual([]);
  const isplate = [{ proknjizeno: [{}], storniran: false, podaci: { datumIsplate: "2026-12-24" } }, { proknjizeno: null, storniran: false, podaci: { datumIsplate: "2026-12-23" } }];
  expect(await sve("2026-12-21", knjige({ isplate, place, postavke: null }))).toEqual([joppd]);
});
test("hitno je ispred rokova, a slanje koje Aldo ponavlja sam ne javlja se", async () => {
  const k = knjige({
    bezJira: [{ id: "a", trajna: true }, { id: "b", trajna: false }], otvoreniERacuni: [{ id: "c", stanje: "ceka", trajna: false }, { id: "d", stanje: "ceka", trajna: true }],
    racuni: [{ id: "e", oznaka: "5-1-1", slanje: "odbijen", storniran: false }, { id: "f", oznaka: "6-1-1", slanje: "odbijen", storniran: true }], dokumenti: [{ stanje: "pitanje" }, { stanje: "ceka" }],
    otvoreneStavke: [{ dospijece: "2026-12-01", saldo: 500 }, { dospijece: "2026-12-25", saldo: 100 }, { dospijece: null, saldo: 100 }, { dospijece: "2026-12-01", saldo: -300 }],
  }, DO_LISTOPADA);
  expect(await sve("2026-12-25", k, { certifikatDo: "2027-01-10" })).toEqual([
    { vrsta: "neposlani", koliko: 2 }, { vrsta: "odbijen", id: "e", oznaka: "5-1-1" }, { vrsta: "pitanja", koliko: 1 }, { vrsta: "pdv-rok", oznaka: "2026-11", rok: "2026-12-31" },
    { vrsta: "certifikat", do: "2027-01-10", istekao: false }, { vrsta: "kupci-kasne", koliko: 1, iznos: 500 }, { vrsta: "nase-dospjelo", koliko: 1, iznos: 300 },
  ] satisfies Novost[]);
  expect(await novosti(k, { danas: "2026-12-25", nedostupni: ["fakturiranje", "partneri", "porezi", "place"], certifikatDo: "2026-01-01" })).toEqual([{ vrsta: "pitanja", koliko: 1 }]);
});
test("sklonjeno se vraća kad ga bude više, i nakon što se u međuvremenu smanjilo", () => {
  const d = (koliko: number) => [{ kljuc: "provjera", koliko }];
  expect(vidljivi({ provjera: 3 }, d(3))).toEqual([]);
  expect(vidljivi({ provjera: 3 }, d(4))).toEqual(d(4));
  const manje = uskladi({ provjera: 3 }, d(1));
  expect(vidljivi(manje, d(2))).toEqual(d(2));
  expect(uskladi(manje, [])).toEqual({});
});
