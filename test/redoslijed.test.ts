import { expect, it } from "vitest";
import { nakonKlika, slozi, smjer } from "../web/src/redoslijed.ts";

const zapisi = [{ id: 1, n: "Žito", i: 5 }, { id: 2, n: "čaj", i: 100 }, { id: 3, n: "", i: 5 }, { id: 4, n: "Račun 10", i: -3 }, { id: 5, n: "Račun 9", i: 0 }];
const stupci = ({ n, i, id }: (typeof zapisi)[0]) => ({ n, i, id });
const red = (r: string, pocetni = "") => slozi(zapisi, r, pocetni, stupci).map((z) => z.id);

it("klik slaže uzlazno pa silazno", () => {
  expect(nakonKlika("", "datum")).toBe("datum");
  expect(nakonKlika("datum", "datum")).toBe("-datum");
  expect(nakonKlika("-datum", "datum")).toBe("datum");
  expect(nakonKlika("-datum", "iznos")).toBe("iznos");
  expect([smjer("datum", "datum"), smjer("-datum", "datum"), smjer("iznos", "datum")]).toEqual(["ascending", "descending", undefined]);
});

it("slaže po abecedi i broju, prazno ostavlja na kraju, a jednake kako su stigli", () => {
  expect(red("n")).toEqual([2, 5, 4, 1, 3]);
  expect(red("-n")).toEqual([1, 4, 5, 2, 3]);
  expect(red("i")).toEqual([4, 5, 1, 3, 2]);
  expect(red("-i")).toEqual([2, 1, 3, 5, 4]);
});

it("početni redoslijed samo okreće, pa kartica zadrži slijed unutar istog dana", () => {
  expect(red("id", "id")).toEqual([1, 2, 3, 4, 5]);
  expect(red("-id", "id")).toEqual([5, 4, 3, 2, 1]);
  expect(red("", "")).toEqual([1, 2, 3, 4, 5]);
});
