import { expect, test } from "vitest";
import { Mjesta } from "../web/src/mjesta.ts";

test("ekran na koji se vrati ima ono što je na njemu ostavljeno, a nov počinje ispočetka", () => {
  const m = new Mjesta();
  m.stigni(undefined, "#/a");
  expect([m.trenutno, m.imaPrije]).toEqual([0, false]);
  m.stanje.set("trazi", "Luk");
  m.nazovi("Popis", "Prvi");
  expect(m.stigni(undefined, "#/a/1", 640)).toBe(0);
  expect([m.trenutno, m.prije?.naziv, m.stanje.size]).toEqual([1, "Popis", 0]);
  expect(m.stigni(0, "#/a", 20)).toBe(640);
  expect(m.stanje.get("trazi")).toBe("Luk");
  expect(m.stigni(1, "#/a/1")).toBe(20);
  m.stigni(0, "#/a", 0);
  m.stigni(undefined, "#/a");
  expect([m.trenutno, m.stanje.size]).toEqual([1, 0]);
});

test("spremljen obrazac ustupa mjesto onome što je iz njega nastalo", () => {
  const m = new Mjesta();
  m.stigni(undefined, "#/racuni");
  m.stigni(undefined, "#/racuni/novi");
  m.stanje.set("trazi", "x");
  m.zamijeni();
  m.stigni(undefined, "#/racuni/7");
  expect([m.trenutno, m.prije?.put, m.stanje.size]).toEqual([1, "#/racuni", 0]);
});

test("nakon odjave ništa ne ostaje i ne vodi na prijašnje ekrane", () => {
  const m = new Mjesta();
  m.stigni(undefined, "#/a");
  m.stanje.set("trazi", "Ana");
  m.stigni(undefined, "#/b");
  m.stanje.set("trazi", "Iva");
  m.zaboravi();
  expect([m.imaPrije, m.prije, m.stanje.size]).toEqual([false, undefined, 0]);
  m.stigni(0, "#/a");
  expect(m.stanje.size).toBe(0);
});

test("nakon osvježavanja stranice redoslijed ostaje, a sadržaj počinje ispočetka", () => {
  const m = new Mjesta();
  m.stigni(3, "#/a/1");
  expect([m.trenutno, m.imaPrije, m.prije]).toEqual([3, true, undefined]);
  expect(m.stigni(2, "#/a")).toBe(0);
});
