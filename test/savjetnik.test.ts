import { expect, test } from "vitest";
import { savjet } from "../src/savjetnik.ts";
import type { Ulaganje } from "../src/ulaganja.ts";

const u = (datum: string, vrsta: Ulaganje["vrsta"], komada: number, iznos: number, oznaka = "A"): Ulaganje => ({ id: datum + vrsta + oznaka, datum, vrsta, oznaka, komada: komada * 1e8, valuta: "EUR", iznos: iznos * 100, trosak: 0, tecaj: 1_000_000, predlozio: "Ana", potvrdeno: true });

test("porez danas i nakon svakog roka, samo za pakete koji bi se prodali", () => {
  const sva = [u("2024-03-01", "kupnja", 10, 100), u("2025-05-10", "kupnja", 10, 200), u("2026-01-05", "kupnja", 10, 300)], r = savjet(sva, { oznaka: "A", komada: 15e8, iznos: 60_000 }, "2026-02-01");
  expect(r.dani).toMatchObject([
    { dan: "2026-02-01", dobitak: 40_000, neoporezivo: 0, porez: 4_800, ostaje: 55_200, rok: "2027-02-28" }, { dan: "2026-03-02", neoporezivo: 30_000, porez: 1_200 }, { dan: "2027-01-01", porez: 1_200, rok: "2028-02-29" }, { dan: "2027-05-11", neoporezivo: 40_000, porez: 0 }]);
  expect(r).toMatchObject({ najpovoljnije: "2027-05-11", usteda: 4_800, gubitakDo: null });
});

test("gubitak smanjuje porez samo iste godine i dok nisu prošle dvije godine", () => {
  const sva = [u("2025-01-10", "kupnja", 1, 100, "B"), u("2026-03-01", "prodaja", 1, 400, "B"), u("2024-12-01", "kupnja", 1, 500)], r = savjet(sva, { oznaka: "A", komada: 1e8, iznos: 30_000 }, "2026-10-01");
  expect(r.dani.map((d) => [d.dan, d.porez])).toEqual([["2026-10-01", -2_400], ["2026-12-02", 0], ["2027-01-01", 0]]);
  expect(r).toMatchObject({ najpovoljnije: null, usteda: 0, gubitakDo: "2026-12-01" });
});

test("ne može se prodati više nego što imate", () => {
  const sva = [u("2025-01-10", "kupnja", 1, 100)];
  expect(() => savjet(sva, { oznaka: "A", komada: 2e8, iznos: 1 }, "2026-01-01")).toThrow("najviše");
  expect(() => savjet(sva, { oznaka: "X", komada: 1e8, iznos: 1 }, "2026-01-01")).toThrow("nemate");
});
