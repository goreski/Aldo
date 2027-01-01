import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { DRZAVE, DRZAVE_JOPPDA, jePrebivaliste, SVE_DRZAVE } from "../src/drzave.ts";
import { type Joppd, upozorenjaJoppd } from "../src/joppd.ts";
import { VRSTE_ISPLATA } from "../src/isplate.ts";
import { NEOPOREZIVO } from "../src/place.ts";
import { type Katalog, KATALOZI, sifre } from "../src/sifre/index.ts";
import { vrijediKpd } from "../src/sifre/kpd.ts";
import { ISTI_NAZIV, jeOpcina, ZADNJA_GODINA } from "../src/stopeDohotka.ts";

const kljucevi = Object.keys(KATALOZI) as Katalog[];

test("svaki katalog ima zapise s nazivom i bez ponovljenih šifri", () => {
  for (const k of kljucevi) {
    const s = sifre(k, 2027);
    expect(s.length, k).toBeGreaterThan(5);
    expect(new Set(s.map((x) => x.id)).size, k).toBe(s.length);
    expect(s.filter((x) => !x.id || x.naziv.length < 2), k).toEqual([]);
  }
  expect(kljucevi.map((k) => sifre(k, 2027).length)).toEqual([556, 242, 250, 15, 88, 199, 55, 8, 24, 687, 3354]);
});

test("općina se nalazi po nazivu bez kvačica i po šifri, sa stopama za godinu", () => {
  expect(sifre("opcine", 2027, "zagreb")[0]).toEqual({ id: "01333", naziv: "Zagreb", nizaStopa: 2300, visaStopa: 3300 });
  expect(sifre("opcine", 2027, "01333")[0]!.naziv).toBe("Zagreb");
  expect(sifre("opcine", 2027, "djakovo").length + sifre("opcine", 2027, "dakovo").length).toBe(1);
  expect(sifre("opcine", ZADNJA_GODINA + 3)).toEqual(sifre("opcine", ZADNJA_GODINA));
});

test("općine istog naziva mogu se razlikovati", () => {
  const opcine = sifre("opcine", 2027), poNazivu = new Map(opcine.map((o) => [o.naziv, opcine.filter((x) => x.naziv === o.naziv)]));
  const isti = [...poNazivu.values()].filter((o) => o.length > 1).flat();
  expect(isti.map((o) => o.id).sort()).toEqual(Object.keys(ISTI_NAZIV).sort());
  for (const o of poNazivu.values()) expect(new Set(o.map((x) => x.opis)).size).toBe(o.length);
});

test("države se slažu s popisom za inozemni dohodak", () => {
  const broj = new Map(SVE_DRZAVE.map((d) => [d.id, d.broj]));
  expect(Object.entries(DRZAVE).filter(([id, d]) => broj.get(id) !== d.broj)).toEqual([]);
  expect(new Set(SVE_DRZAVE.map((d) => d.broj)).size).toBe(SVE_DRZAVE.length);
  expect([DRZAVE_JOPPDA.some((d) => d.id === "HR"), jePrebivaliste("99705"), jePrebivaliste("99191"), jePrebivaliste("01333"), jePrebivaliste("12345"), jeOpcina("99705")]).toEqual([false, true, false, true, false, false]);
});

test("oznake koje Aldo sam upisuje na JOPPD postoje u prilozima", () => {
  const ima = (k: Katalog, id: string) => sifre(k, 2027).some((s) => s.id === id);
  expect(Object.keys(NEOPOREZIVO).filter((s) => !ima("neoporezivi", s))).toEqual([]);
  expect(Object.values(VRSTE_ISPLATA).filter((v) => !ima("stjecatelji", v.stjecatelj) || !ima("primici", v.primitak))).toEqual([]);
});

test("JOPPD upozorava na šifru koje nema u šifrarniku", () => {
  const red = { rb: 1, oib: "12345678903", opcina: "01333", opcinaRada: "01333", nacinIsplate: 1, bruto: 0 }, j = (r: object) => upozorenjaJoppd({ novi: false, redovi: [{ ...red, ...r }] } as unknown as Joppd);
  expect(j({})).toEqual([]);
  expect(j({ opcina: "99705", opcinaRada: "00000" })).toEqual([]);
  expect(j({ opcina: "12345" })).toEqual(["Redak 1: šifre općine prebivališta nema u šifrarniku Porezne uprave"]);
  expect(j({ opcinaRada: "99705" })).toEqual(["Redak 1: šifre općine rada nema u šifrarniku Porezne uprave"]);
});

test("upute za osvježavanje navode svaku datoteku šifrarnika", () => {
  const t = readFileSync("docs/sifrarnici.md", "utf8");
  for (const d of ["src/stopeDohotka.ts", "src/sifre/joppd.ts", "src/drzave.ts", "src/obrasci/gfi-pod.xls", "src/sifre/kpd.txt"]) expect(t).toContain(d);
});

test("KPD se nalazi po nazivu stavke, i kad ne odgovara svaka riječ", () => {
  const prvi = (t: string) => sifre("kpd", 2027, t).slice(0, 5).map((s) => s.id);
  expect(prvi("usluga grafičkog dizajna")[0]).toBe("74.12.11");
  expect(prvi("Knjigovodstvena usluga")[0]).toBe("69.20.23");
  expect(prvi("Programiranje web stranice")).toContain("62.10.11");
  expect(prvi("odrzavanje racunala u uredu")).toContain("95.10.01");
  expect(prvi("62.10")).toEqual(["62.10.11", "62.10.12", "62.10.21", "62.10.22"]);
  expect(prvi("xyzxyz")).toEqual([]);
  expect(sifre("kpd", 2027, "usluge").length).toBe(50);
});

test("KPD prati izmjene koje vrijede od 2027.", () => {
  const vrijedi = (s: string) => ["2026-12-31", "2027-01-01"].map((d) => vrijediKpd(s, d));
  expect([vrijedi("62.10.11"), vrijedi("06.10.11"), vrijedi("06.10.10"), vrijedi("62.10.99")]).toEqual([[true, true], [true, false], [false, true], [false, false]]);
  expect([2026, 2027].map((g) => sifre("kpd", g, "10.73.11")[0]!.naziv)).toEqual(["Makaroni, rezanci, kuskus i slična tjestenina", "Makaroni, rezanci i slična tjestenina"]);
});
