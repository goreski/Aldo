import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { STANJA_ARHIVA, VRSTE_ARHIVA } from "../src/arhiv.ts";
import { VRSTE_KATEGORIJA, ZADANE_KATEGORIJE } from "../src/budzet.ts";
import { IZVORI_IZNOSA, VRSTE_IMOVINE } from "../src/netoImovina.ts";
import { METODE, POTVRDE_POREZA, RAZLOZI_PRIJAVE, UZDRZAVANI, VRSTE_PRIMITAKA, VRSTE_UMANJENJA } from "../src/dohodak.ts";
import { DRZAVE } from "../src/drzave.ts";
import { DOPUNE } from "../src/dopune.ts";
import { RAZLOZI, SKUPINE } from "../src/imovina.ts";
import { AUTONOMNOST, DODATNI, MISLJENJA, STANDARDI, VLASNISTVO } from "../src/gfiPod.ts";
import { GOTOVI_PLANOVI } from "../src/kontniPlan.ts";
import { VRSTE_IZVJESCA } from "../src/joppd.ts";
import { ODSUTNOSTI, VRSTE_SATI, VRSTE_UGOVORA } from "../src/kadrovska.ts";
import { MODULI } from "../src/moduli.ts";
import { INVALIDNOST, NAZIVI_KONTA, NEOPOREZIVO, ULOGE } from "../src/place.ts";
import { NAPOMENE_ISPLATA, NAZIVI_KONTA_ISPLATA, OZNAKE_DJELA, VRSTE_ISPLATA } from "../src/isplate.ts";
import { INOZEMNE, NAZIVI_KONTA_PUTNIH, TROSKOVI_PUTA, VOZILA } from "../src/putni.ts";
import { NACINI_PLACANJA, OKOLINE, STANJA_ERACUNA, VRSTE_ODBIJANJA } from "../src/fiskal.ts";
import { VRSTE_PDV } from "../src/racuni.ts";
import { DOKUMENTI_RGFI, DONOSI, KATEGORIJE, NAMJENE, SEKCIJE, STANJA_DRUSTVA, SVRHE } from "../src/rgfi.ts";
import { POSREDNICI } from "../src/server/posrednici/index.ts";
import { STANJA_DOKUMENTA } from "../src/preneseno.ts";
import { NAZIVI_PRENESENIH, PORUKE_DOKUMENATA } from "../src/server/pregledPrijenosa.ts";
import { NACINI_POTPISA } from "../src/server/potpisi/index.ts";
import { POSTE } from "../src/server/posta/index.ts";
import { VRSTE_ROBNIH } from "../src/roba.ts";
import { NACINI_ISPRAVKA } from "../src/saldakonti.ts";
import { DODATNE, OBLICI, OPISI } from "../src/rokovi.ts";
import { JEDINICE, KATEGORIJE_TURIZMA, VRSTE_NEKRETNINA, VRSTE_PRIMITAKA_NAJMA } from "../src/najam.ts";
import { RAZLOZI_IZUZECA, VRSTE_ULAGANJA } from "../src/ulaganja.ts";
import { VRSTE_KLIJENATA } from "../src/ured.ts";
import { IZVORI_PLACE } from "../src/uvoz/place/index.ts";
import { NAZIVI_KONTA_VANJSKE, VRSTE_OBRACUNA } from "../src/vanjskePlace.ts";
import { NACINI_PRIJAVE, VRSTE_PRIMITAKA as VRSTE_KAPITALA } from "../src/primici.ts";
import { PLATFORME } from "../src/uvoz/platforme/index.ts";
import { PROVJERITE, RAZLOZI as RAZLOZI_IZVODA } from "../src/uvoz/platforme/platforma.ts";
import { en } from "../web/src/en.ts";
import { NAZIVI_RADNJI } from "../src/server/povijest.ts";
import { izvorno, mnozina, postaviRjecnik, tr, trPoruka } from "../web/src/jezik.ts";
import { VIDEI } from "../web/src/videi.ts";
import { POLJA_TABLICA, VRSTE_TABLICA } from "../src/uvoz/poljaTablica.ts";
import { napomeneUvoza, porukeServera, porukeUvoza, tekstoviSucelja } from "./tekstovi.ts";

const jezikBrojeva = (k: string) => /^\W*[\d.,%\s]*\W*$/u.test(k);
const CRTEZI = [...readFileSync("web/src/crtezi.tsx", "utf8").matchAll(/naziv: "([^"]+)"/g)].map((m) => m[1]!);
const NEDOSTAJE = ["spol", "datum rođenja", "državljanstvo", "adresa", "obrazovanje", "radno mjesto", "prijava na mirovinsko", "prijava na zdravstveno", "razlog prestanka", "Ugovor na određeno", "Dozvola za boravak i rad", "Probni rad"];
const nazivi = [
  Object.values(GOTOVI_PLANOVI).map((p) => p.naziv), NAZIVI_RADNJI, RAZLOZI, VRSTE_IZVJESCA, MODULI, NAZIVI_KONTA, NAPOMENE_ISPLATA, NAZIVI_KONTA_ISPLATA, OZNAKE_DJELA, VRSTE_ROBNIH, RAZLOZI_IZUZECA, VRSTE_ULAGANJA, VRSTE_NEKRETNINA, JEDINICE, KATEGORIJE_TURIZMA, VRSTE_PRIMITAKA_NAJMA, VRSTE_KATEGORIJA, ZADANE_KATEGORIJE.map((k) => k.naziv), VRSTE_ARHIVA, STANJA_ARHIVA, IZVORI_IZNOSA, ["Bez kategorije", "Gotovina", "Izvornik: {0}", "Izvod je u kućnom proračunu"], METODE, POTVRDE_POREZA, UZDRZAVANI, VRSTE_UMANJENJA, RAZLOZI_PRIJAVE, VRSTE_KLIJENATA, VRSTE_UGOVORA, ULOGE, VRSTE_SATI, NEDOSTAJE, CRTEZI, VOZILA, TROSKOVI_PUTA, NAZIVI_KONTA_PUTNIH, NACINI_PLACANJA, OKOLINE, STANJA_ERACUNA, VRSTE_ODBIJANJA, Object.values(POSREDNICI).flatMap((p) => p.polja.map((y) => y.naziv)), Object.values(POSTE).flatMap((p) => [p.naziv, ...p.polja.map((y) => y.naziv)]), Object.values(NACINI_POTPISA).flatMap((n) => [n.naziv, n.opis, ...[...n.polja, ...n.uzPotpis].map((y) => y.naziv)]), Object.keys(INOZEMNE), OBLICI, DODATNE, Object.values(OPISI).map((o) => o.naziv),
  NACINI_ISPRAVKA, ["Samo iznosi mogu se ispraviti jedino u tekućoj godini", "Razdoblje temeljnice je zaključeno", "Temeljnica ima negativne iznose iz drugog programa", "Iznosi su već u zaključenoj prijavi PDV-a za {0}", "Temeljnica je povezana s proknjiženim izvodom {0}", "Odaberite storno i novu temeljnicu"],
  Object.values(VIDEI).map((v) => v.naziv), VRSTE_TABLICA, ...Object.values(POLJA_TABLICA), VRSTE_OBRACUNA, NAZIVI_KONTA_VANJSKE, Object.values(IZVORI_PLACE).map((i) => i.uputa),
  AUTONOMNOST, VLASNISTVO, MISLJENJA, STANDARDI, DODATNI.flatMap((d) => [d.naslov, ...d.redci.map((r) => r[1])]), ["Odabrane šifre: {0}", "Broj pitanja u bilješkama bez odgovora: {0}. Prijedlog možete odobriti, a na pitanja zatim odgovorite na ekranu RGFI"],
  STANJA_DOKUMENTA, NAZIVI_PRENESENIH, PORUKE_DOKUMENATA, ["{0}: obveza u prijavi {1}, u knjigama {2}", "{0}: pretporez u prijavi {1}, u knjigama {2}"],
  NACINI_PRIJAVE, RAZLOZI_IZVODA, PROVJERITE, Object.values(VRSTE_KAPITALA).map((x) => x.naziv), Object.values(PLATFORME).map((x) => x.uputa),
  KATEGORIJE, STANJA_DRUSTVA, DONOSI, SVRHE, Object.values(SEKCIJE).map((x) => x.pitanje), ["Raspodijelite cijelu dobit, ostaje {0}", "Odredite pokriće cijelog gubitka, ostaje {0}"],
  ...[VRSTE_IMOVINE, DOKUMENTI_RGFI, NAMJENE, SEKCIJE, DOPUNE, VRSTE_ISPLATA, VRSTE_PRIMITAKA, DRZAVE, ODSUTNOSTI, SKUPINE, INVALIDNOST, NEOPOREZIVO, VRSTE_PDV].map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.naziv]))),
].flatMap((o) => Object.values(o) as string[]);

test("svaki tekst, naziv i poruka imaju engleski prijevod", () => {
  const svi = [...tekstoviSucelja(), ...porukeServera(), ...napomeneUvoza(), ...porukeUvoza(), ...nazivi];
  expect(svi.length).toBeGreaterThan(1300);
  expect(svi.filter((k) => !jezikBrojeva(k) && !(k in en))).toEqual([]);
});

test("prijevod ima iste umetnute dijelove kao hrvatski tekst", () => {
  const dijelovi = (t: string) => [...new Set(t.match(/\{\d+\}/g))].sort();
  expect(Object.entries(en).filter(([k, v]) => !v.trim() || String(dijelovi(k)) !== String(dijelovi(v)))).toEqual([]);
});

test("bez rječnika ostaje hrvatski", () => {
  expect([tr("Spremi"), tr`Ukupno ${3}`, mnozina(2, "stavka", "stavke", "stavki"), trPoruka("Radnik ne postoji")]).toEqual(["Spremi", "Ukupno 3", "2 stavke", "Radnik ne postoji"]);
});

test("engleski: tekstovi, množina i gotove poruke servera", () => {
  postaviRjecnik(en);
  expect([tr("Spremi"), tr`Ukupno ${3}`, tr("Ime koje je netko upisao"), mnozina(1, "stavka", "stavke", "stavki"), mnozina(5, "stavka", "stavke", "stavki")]).toEqual(["Save", "Total 3", "Ime koje je netko upisao", "1 item", "5 items"]);
  expect(trPoruka("Radnik 007 još nije potvrđen")).toBe("Employee 007 has not been confirmed yet");
  expect(trPoruka("naziv: Obavezno polje. oib: OIB nije ispravan")).toBe("naziv: Required field. oib: The OIB is not valid");
  expect(izvorno`Obustava: ${"kredit"}`).toBe("Obustava: kredit");
});
