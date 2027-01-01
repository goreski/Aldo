import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { MODULI } from "../src/moduli.ts";
import { STANJA_DOKUMENTA } from "../src/preneseno.ts";
import { VRSTE_PDV } from "../src/racuni.ts";
import { VRSTE_ROBNIH } from "../src/roba.ts";
import { DODATNE } from "../src/rokovi.ts";
import { NACINI_ISPRAVKA } from "../src/saldakonti.ts";
import { odjeljci, redoslijed, sidro, trazi } from "../web/src/upute.ts";
import { ADRESA_VIDEA, VIDEI } from "../web/src/videi.ts";
import { tekstoviSucelja } from "./tekstovi.ts";

const MAPA = "web/upute";
const poglavlja = new Map(readdirSync(MAPA).filter((f) => f.endsWith(".md")).map((f) => [f.slice(0, -3), readFileSync(`${MAPA}/${f}`, "utf8").replaceAll("\r\n", "\n")]));
const svi = [...poglavlja].filter(([p]) => p !== "README");
const podebljano = (md: string) => [...md.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]!).filter((t) => !/[:,]$/.test(t));

test("svako poglavlje je na popisu i ima jedan naslov", () => {
  expect(redoslijed(poglavlja.get("README")!).sort()).toEqual(svi.map(([p]) => p).sort());
  expect(svi.filter(([, md]) => !md.startsWith("# ") || odjeljci(md).filter((o) => o.razina === 1).length !== 1).map(([p]) => p)).toEqual([]);
});

test("poveznice vode na postojeće poglavlje i naslov", () => {
  const krive = [...poglavlja].flatMap(([p, md]) => [...md.matchAll(/(?<!!\[[^\]]*)\]\((?!https:)([^)#]*)(?:#([^)]+))?\)/g)].filter((m) => !m[1]!.startsWith("slike/")).filter((m) => {
    const cilj = m[1] ? poglavlja.get(m[1].replace(/\.md$/, "")) : md;
    return !cilj || (m[2] && !odjeljci(cilj).some((o) => sidro(o.naslov) === m[2]));
  }).map((m) => `${p}: ${m[0]}`));
  expect(krive).toEqual([]);
});

test("svaka slika postoji, ima opis i koristi se", () => {
  const slike = [...poglavlja.values()].flatMap((md) => [...md.matchAll(/^!\[([^\]]*)\]\(slike\/([^)]+)\)$/gm)]);
  expect(slike.filter((m) => !m[1] || !existsSync(`${MAPA}/slike/${m[2]}`)).map((m) => m[2])).toEqual([]);
  expect(readdirSync(`${MAPA}/slike`).filter((f) => !slike.some((m) => m[2] === f))).toEqual([]);
});

test("video se nudi na ekranu iz izbornika, a adresa vodi samo na YouTube", () => {
  const izbornik = readFileSync("web/src/Aplikacija.tsx", "utf8");
  expect(Object.keys(VIDEI).filter((e) => !izbornik.includes(`["${e}", tr(`))).toEqual([]);
  expect(Object.values(VIDEI).filter((v) => v.adresa !== null && !ADRESA_VIDEA.test(v.adresa)).map((v) => v.adresa)).toEqual([]);
});

test("podebljani nazivi pišu tako i u Aldu", () => {
  const nazivi = new Set([...tekstoviSucelja().map((t) => t.replace(/ \(\{0\}\)$/, "")), ...Object.values(MODULI), ...Object.values(VRSTE_ROBNIH), ...Object.values(STANJA_DOKUMENTA), ...Object.values(DODATNE), ...Object.values(NACINI_ISPRAVKA), ...Object.values(VRSTE_PDV).map((v) => v.naziv)]);
  expect(svi.flatMap(([p, md]) => podebljano(md).filter((t) => !nazivi.has(t)).map((t) => `${p}: ${t}`))).toEqual([]);
});

test("svaki ekran iz izbornika spomenut je u uputama", () => {
  const izbornik = readFileSync("web/src/Aplikacija.tsx", "utf8"), ekrani = [...izbornik.matchAll(/\["[\w-]+", tr\("([^"]+)"\)\]|veza\("[\w-]+", tr\("([^"]+)"\)/g)].map((m) => m[1] ?? m[2]!), sve = svi.map(([, md]) => md).join("\n");
  expect(ekrani.length).toBeGreaterThan(35);
  expect([...new Set(ekrani)].filter((e) => e !== "Upute" && !sve.includes(e))).toEqual([]);
});

test("traženje prvo daje naslove, bez obzira na kvačice", () => {
  const n = trazi(svi, "zakljucak godine");
  expect(n[0]).toMatchObject({ poglavlje: "financijsko", naslov: "Zaključak godine" });
  expect(trazi([["x", "# X\n\n1. Pritisnite **Spremi**.\n- Gotovo"]], "spremi")[0]!.isjecak).toBe("Pritisnite Spremi. Gotovo");
  expect(trazi(svi, "otpremnica koje nema")).toEqual([]);
});
