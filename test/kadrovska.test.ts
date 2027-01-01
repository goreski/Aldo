import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { danaOdsutnosti, evidencijaMjeseca, type KadrovskiPodaci, nedostaje, potvrdiMjesec, PRAZNI, provjeriDan, provjeriKadrovske, provjeriOdsutnosti, rokovi, type SatiDana, stanjeOdmora, upozorenjaSati, vrstaDana, type VrstaOdsutnosti, zbrojiSate } from "../src/kadrovska.ts";
import type { Knjige } from "../src/knjige.ts";
import { type PodaciRadnika, type Radnik, uobicajeno } from "../src/place.ts";
import { moduliPuta } from "../src/moduli.ts";
import { alatiZa } from "../src/server/alati.ts";
import { radnjeKadrovske } from "../src/server/radnjeKadrovske.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, radnik: Radnik;
const podaci: PodaciRadnika = {
  sifra: "7", ime: "Žana", prezime: "Čačić", oib: "12345678903", opcina: "01333", opcinaRada: "01333", iban: "HR1210010051863000160", zaposlenOd: "2020-01-01", tjedniSati: 40, bruto: 200_000,
  nizaStopa: 2000, visaStopa: 3000, drugiStup: true, porezna: true, djece: 0, uzdrzavanih: 0, invalidnost: "ne", polaPoreza: false, neoporezivo: [], obustave: [],
};
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.spremiRadnike([podaci], osoba, osoba);
  radnik = (await k.radnici())[0]!;
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const o = (od: string, d: string, vrsta: VrstaOdsutnosti = "godisnji") => ({ vrsta, od, do: d, potvrdena: true });
const upis = (dan: string, x: Partial<SatiDana> = {}): SatiDana => ({ dan, redovni: 0, prekovremeni: 0, nocni: 0, teren: 0, pripravnost: 0, zastoj: 0, ...x });
const krsi = (p: Promise<unknown>, code: string, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const spremi = (od: string, d: string, vrsta: VrstaOdsutnosti = "godisnji") => k.dodajOdsutnosti([{ radnikId: radnik.id, vrsta, od, do: d }], osoba, osoba);

test("godišnji odmor: pravo, dvanaestine, prijenos i blagdani", () => {
  const stanje = (r: { zaposlenOd: string; zaposlenDo?: string }, odsutnosti: ReturnType<typeof o>[] = [], danas = "2026-05-01", prijenos = {}) => stanjeOdmora(r, { odmorDana: 24, prijenos }, odsutnosti, 2026, danas);
  expect(stanje({ zaposlenOd: "2020-01-01" })).toMatchObject({ pravo: 24, razmjerno: false, ostalo: 24 });
  expect(stanje({ zaposlenOd: "2026-03-01" })).toMatchObject({ pravo: 24, razmjerno: false });
  expect(stanje({ zaposlenOd: "2026-09-01" })).toMatchObject({ pravo: 8, razmjerno: true });
  expect(stanje({ zaposlenOd: "2020-01-01", zaposlenDo: "2026-06-30" })).toMatchObject({ pravo: 12, razmjerno: true });
  expect([danaOdsutnosti("2026-04-27", "2026-05-01"), danaOdsutnosti("2026-12-28", "2027-01-04")]).toEqual([4, 5]);
  expect(stanje({ zaposlenOd: "2020-01-01" }, [o("2026-04-27", "2026-05-01"), o("2026-02-02", "2026-02-06", "bolovanje")], "2026-05-01", { 2026: 6 })).toMatchObject({ iskoristeno: 4, preneseno: 6, propalo: 0, ostalo: 26 });
  expect(stanje({ zaposlenOd: "2020-01-01" }, [o("2026-04-27", "2026-05-01")], "2026-07-01", { 2026: 6 })).toMatchObject({ propalo: 2, ostalo: 24 });
  expect(stanje({ zaposlenOd: "2020-01-01" }, [o("2025-12-29", "2026-01-02")])).toMatchObject({ iskoristeno: 1 });
});

test("evidencija mjeseca: satnica, blagdani, odsutnosti i upisani dani", () => {
  const m = evidencijaMjeseca(podaci, "2026-05", [upis("2026-05-04", { redovni: 8, prekovremeni: 2.5, nocni: 1 }), upis("2026-05-10", { redovni: 4 })], [o("2026-05-11", "2026-05-15"), o("2026-05-18", "2026-05-19", "bolovanje-hzzo")]), z = zbrojiSate(m);
  expect(m).toHaveLength(31);
  expect(z).toMatchObject({ redovni: 13 * 8 + 4, prekovremeni: 2.5, nocni: 1, nedjeljom: 4, blagdan: 8, blagdanom: 0, odsutnosti: { godisnji: 40, "bolovanje-hzzo": 16 } });
  expect(evidencijaMjeseca({ ...podaci, zaposlenOd: "2026-05-18" }, "2026-05", [], []).filter((d) => d.zaposlen)).toHaveLength(14);
  expect(upozorenjaSati(m, 0)).toEqual([]);
  expect(upozorenjaSati(m, 178)[0]).toContain("180,5 sati");
  const tjedan = ["04", "05", "06", "07", "08"].map((d) => upis(`2026-05-${d}`, { redovni: 8, prekovremeni: 2.5 }));
  expect(upozorenjaSati(evidencijaMjeseca(podaci, "2026-05", tjedan, []), 0)[0]).toContain("50 sati");
  expect(upozorenjaSati(evidencijaMjeseca(podaci, "2026-05", [upis("2026-05-11", { redovni: 8 })], [o("2026-05-11", "2026-05-11")]), 0)[0]).toContain("dan odsutnosti");
  expect(() => provjeriDan(upis("2026-05-04", { redovni: 20, prekovremeni: 5 }))).toThrow("24 sata");
  expect(() => provjeriDan(upis("2026-05-04", { redovni: 8, nocni: 9 }))).toThrow("noćni");
});

test("evidencija radnika: obvezni podaci, zakonski rokovi i ono što istječe", async () => {
  const s = (x: Partial<KadrovskiPodaci>) => () => provjeriKadrovske({ ...PRAZNI, ...x }, radnik);
  expect(s({ ugovor: "odredeno" })).toThrow("do kada traje");
  expect(s({ probniDo: "2020-08-01" })).toThrow("šest mjeseci");
  expect(s({ odmorDana: 19 })).toThrow("20 radnih dana");
  expect(s({ probniDo: "2020-07-01" })).not.toThrow();
  expect(nedostaje(podaci, PRAZNI)).toContain("državljanstvo");
  const pun = { ...PRAZNI, spol: "Ž" as const, drzavljanstvo: "Hrvatska", obrazovanje: "SSS", prijavaMirovinsko: "2020-01-01", prijavaZdravstveno: "2020-01-01", ugovor: "odredeno" as const, ugovorDo: "2026-12-31", uvjerenja: [{ naziv: "Pregled", vrijediDo: "2026-05-01" }, { naziv: "Daleko", vrijediDo: "2028-01-01" }] };
  expect(nedostaje({ ...podaci, datumRodenja: "1990-01-01", adresa: "Ulica 1", radnoMjesto: "Dizajnerica" }, pun)).toEqual([]);
  expect(rokovi(podaci, pun, "2026-12-01")).toEqual([{ naziv: "Pregled", datum: "2026-05-01" }, { naziv: "Ugovor na određeno", datum: "2026-12-31" }]);
  await k.spremiKadrovske(radnik.id, pun);
  await k.spremiKadrovske(radnik.id, { ...pun, spol: "M" });
  expect(await k.kadrovski()).toEqual([{ radnikId: radnik.id, podaci: { ...pun, spol: "M" } }]);
});

test("potvrđeni mjesec čuva što je osoba vidjela i zaključava dane i odsutnosti", async () => {
  await spremi("2026-05-11", "2026-05-15");
  await krsi(spremi("2026-05-15", "2026-05-20"), "KN008");
  await krsi(provjeriOdsutnosti(k, [{ radnikId: radnik.id, vrsta: "godisnji", od: "2019-12-30", do: "2020-01-03" }]), "KN004", "nije zaposlen");
  await k.upisiDane([{ ...upis("2026-05-04", { redovni: 8, prekovremeni: 2 }), radnikId: radnik.id }], osoba);
  await k.upisiDane([{ ...upis("2026-05-04", { redovni: 8, prekovremeni: 3 }), radnikId: radnik.id }], osoba);
  expect(await k.prekovremeniPrije("2026-06")).toEqual({ [radnik.id]: 3 });
  const sati = 15 * 8 + 3, potvrdi = (s = sati, danas = "2026-06-01") => potvrdiMjesec(k, osoba, "2026-05", [{ radnikId: radnik.id, sati: s }], danas);
  await krsi(potvrdi(sati, "2026-05-31"), "KN004", "kad završi");
  await krsi(potvrdi(sati - 1), "KN009");
  await potvrdi();
  await krsi(potvrdi(), "KN008");
  await krsi(k.upisiDane([{ ...upis("2026-05-05"), radnikId: radnik.id }], osoba), "KN003", "potvrđena");
  await krsi(k.obrisiOdsutnost((await k.odsutnosti())[0]!.id), "KN003");
  await krsi(spremi("2026-05-25", "2026-06-02"), "KN003");
  await k.otvoriRadniMjesec(radnik.id, "2026-05");
  await k.obrisiOdsutnost((await k.odsutnosti())[0]!.id);
  await krsi(k.obrisiRadnika(radnik.id), "KN003");
});

test("plaća uzima odsutnosti: plaćene su sati bez rada, a neplaćene je umanjuju", async () => {
  const ods = async () => uobicajeno(radnik, "2026-06", await k.odsutnosti());
  expect(await ods()).toMatchObject({ bruto: 200_000, osnovna: 200_000, sati: 176, neodradeni: 16, prekovremeni: 0, bolovanje: 0 });
  await spremi("2026-06-08", "2026-06-12");
  expect(await ods()).toMatchObject({ bruto: 200_000, sati: 176, neodradeni: 56 });
  await spremi("2026-06-15", "2026-06-19", "neplaceni");
  expect(await ods()).toMatchObject({ bruto: Math.round((200_000 * 17) / 22), sati: 136, neodradeni: 56 });
  await spremi("2026-06-22", "2026-06-23", "bolovanje");
  expect(await ods()).toMatchObject({ sati: 136, neodradeni: 64, bolovanje: 16 });
});

test("agent predlaže, ne vidi ime ni razlog odsutnosti i ne potvrđuje", async () => {
  const izvor = alatiZa(ured, (await ured.korisnici()).find((x) => x.id === agent)!), zovi = (ime: string, u: object) => izvor.pozovi(ime, { tvrtkaId: tvrtka, ...u }) as Promise<any>;
  await spremi("2026-03-02", "2026-03-06", "bolovanje");
  await zovi("odsutnosti_predlozi", { odsutnosti: [{ sifra: "7", vrsta: "rodiljni", od: "2026-09-01", do: "2026-12-01" }] });
  await zovi("radno_vrijeme_upisi", { dani: [{ sifra: "7", dan: "2026-04-07", redovni: 8, prekovremeni: 1.5 }] });
  const sve = JSON.stringify([await zovi("odsutnosti_popis", { godina: 2026 }), await zovi("kadrovska_pregled", { godina: 2026 }), await zovi("radno_vrijeme_popis", { mjesec: "2026-03" })]);
  expect(sve).toContain("druga plaćena");
  expect(sve).not.toMatch(/Žana|Čačić|12345678903|"bolovanje|rodiljni/);
  expect((await zovi("radno_vrijeme_popis", { mjesec: "2026-04" }))[0].zbroj.prekovremeni).toBe(1.5);
  const prijedlog = (await k.odsutnosti()).find((x) => !x.potvrdena)!;
  await krsi(k.potvrdiOdsutnosti([prijedlog.id], agent), "KN002");
  await k.potvrdiOdsutnosti([prijedlog.id], osoba);
  await expect(zovi("odsutnosti_predlozi", { odsutnosti: [{ sifra: "99", vrsta: "godisnji", od: "2026-09-01", do: "2026-09-02" }] })).rejects.toThrow("Radnik 99 ne postoji");
  expect([moduliPuta("/radnici"), moduliPuta("/kadrovska/odsutnosti")]).toEqual([["place", "kadrovska"], ["kadrovska"]]);
});

test("kalendar godine razlikuje rad, odsutnosti, blagdane i dane koji tek dolaze", async () => {
  await spremi("2026-04-27", "2026-05-01");
  await spremi("2026-05-11", "2026-05-12", "bolovanje");
  await k.upisiDane([{ ...upis("2026-05-05"), radnikId: radnik.id, redovni: 8, prekovremeni: 3 }, { ...upis("2026-05-06"), radnikId: radnik.id, redovni: 4, prekovremeni: 0 }, { ...upis("2026-05-28"), radnikId: radnik.id, redovni: 8, prekovremeni: 1 }], osoba);
  const r = radnjeKadrovske.find((x) => x.ime === "radno_vrijeme_godina")!;
  const dani = (await r.izvedi({ ured, knjige: k, korisnik: (await ured.korisnici()).find((x) => x.id === osoba)! } as never, { tvrtkaId: tvrtka, godina: 2026, radnikId: radnik.id } as never)) as Parameters<typeof vrstaDana>[0][];
  expect(dani.length).toBe(365);
  const v = (dan: string) => vrstaDana(dani.find((d) => d.dan === dan)!, "2026-05-20");
  expect(["2026-04-27", "2026-05-01", "2026-05-02", "2026-05-04", "2026-05-05", "2026-05-06", "2026-05-11", "2026-05-21", "2026-05-28", "2026-05-30"].map(v)).toEqual(["godisnji", "blagdan", "slobodno", "r2", "r4", "r1", "odsutan", "plan", "r3", "blagdan"]);
});
