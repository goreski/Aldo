import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { NaProvjeri } from "../src/dopune.ts";
import type { Knjige, PrijedlogModula } from "../src/knjige.ts";
import { napuniProbu } from "../src/proba.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { ODLUKE, predmetiZa } from "../src/server/povijest.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string, radnikId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id) ?? { id, ime: "Claude", vrsta: "agent" } as Korisnik;
const zovi = async (korisnik: string, ime: string, u: object = {}): Promise<any> => izvediRadnju(ured, await tko(korisnik), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const redovi = async (): Promise<PrijedlogModula[]> => ((await zovi(osoba, "prijedlozi_modula")) as NaProvjeri).moduli;
const odbaci = ({ predlozio: _, ...p }: PrijedlogModula, tkoOdbacuje = osoba) => zovi(tkoOdbacuje, "prijedlog_odbaci", p);

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  await napuniProbu(k, osoba, "Primjer d.o.o.", "2026-12-20");
  radnikId = (await k.radnici())[0]!.id;
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const nalog = { datum: "2027-03-01", odrediste: "Split", svrha: "Sastanak", od: "2027-03-02", do: "2027-03-02", vozilo: "vlak", predujam: 0 } as any;
const osobaNova = { sifra: "V1", ime: "Iva", prezime: "Nova", oib: "69435151530", opcina: "01333", uloge: ["uprava"] } as any;
const upisi = async (id: string) => {
  const stavka = (await k.dnevnik({ od: "2026-01-01", do: "2026-12-31" }))[0]!, a = id === agent;
  const dokumentId = (await k.dodajDokument(`izvod ${a}`, new TextEncoder().encode(`izvod ${a}`), id, "izvod")).id;
  return {
    osobe: (await k.spremiRadnike([{ ...osobaNova, sifra: a ? "V1" : "V2", oib: a ? "69435151530" : "12345678903" }], id))[0]!,
    odsutnosti: (await k.dodajOdsutnosti([{ radnikId, vrsta: "godisnji", od: a ? "2027-02-01" : "2027-02-08", do: a ? "2027-02-05" : "2027-02-12" }], id))[0]!,
    poslovi: (await k.spremiUlaganja([{ datum: "2026-05-05", vrsta: "kupnja", oznaka: a ? "ACMQ" : "MOJA", komada: 1, valuta: "EUR", iznos: 100, trosak: 0, tecaj: 1_000_000 }], id))[0]!,
    plan: await k.spremiPlan({ godina: 2027, naziv: `Plan ${a}`, redovi: [] } as any, id),
    putni: await k.spremiPutni({ radnikId, nalog }, id),
    vrijeme: await k.upisiDane([{ radnikId, dan: a ? "2027-01-11" : "2027-01-12", redovni: 6 } as any], id),
    pdv: await k.spremiPdvRucno(a ? "2027-01" : "2027-02", [], id),
    raspored: a && await k.rasporedi([{ temeljnicaId: stavka.id, rb: stavka.rb, dijelovi: [{ izvor: "11", aktivnost: "A1", iznos: stavka.duguje - stavka.potrazuje }] }], id),
    izvodi: await k.spremiIzvod({ iban: "HR1210010051863000160", godina: 2027, broj: a ? "901" : "902", od: "2027-01-02", do: "2027-01-02", pocetno: 0, zavrsno: 0, konto: "1000", dokumentId, stavke: [] } as any, id),
    dokumentId,
  };
};

test("križić briše samo ono što je agent predložio, za svaku vrstu", async () => {
  const moje = await upisi(osoba), njegovo = await upisi(agent), svi = await redovi();
  expect(svi.map((r) => r.ekran).sort()).toEqual(["izvodi", "odsutnosti", "osobe", "pdv", "plan", "poslovi", "putni", "raspored", "vrijeme"]);
  const predmeti: Record<string, string[]> = {};
  for (const r of svi) {
    expect(r.koliko).toBe(1);
    const ishod = await odbaci(r);
    predmeti[r.ekran] = predmetiZa(ODLUKE.prijedlog_odbaci!.predmeti, r, ishod);
    expect((await redovi()).map((x) => x.ekran)).not.toContain(r.ekran);
  }
  expect(ODLUKE.prijedlog_odbaci!.odluka).toBe("odbijeno");
  for (const e of ["izvodi", "odsutnosti", "osobe", "plan", "poslovi", "putni"] as const) expect(predmeti[e]).toEqual([njegovo[e]]);
  expect(predmeti).toMatchObject({ vrijeme: ["vrijeme:2027-01"], pdv: ["pdv:2027-01"], raspored: [expect.stringMatching(/^raspored:.+:\d+$/)] });
  expect((await k.osobe()).map((x) => x.id)).toContain(moje.osobe);
  expect((await k.odsutnosti()).map((x) => x.id)).toContain(moje.odsutnosti);
  expect((await k.ulaganja()).map((x) => x.id)).toEqual([moje.poslovi]);
  expect((await k.planovi(2027)).map((x) => x.id)).toEqual([moje.plan]);
  expect((await k.putni()).map((x) => x.id)).toContain(moje.putni);
  expect((await k.upisaniDani("2027-01")).map((x) => x.dan)).toEqual(["2027-01-12"]);
  expect([await k.pdvRucno("2027-01"), (await k.pdvRucno("2027-02"))!.izmijenio]).toEqual([null, "Ana"]);
  expect((await k.izvodi()).map((x) => x.id)).toContain(moje.izvodi);
  expect((await k.dokumenti()).find((d) => d.id === njegovo.dokumentId)).toMatchObject({ stanje: "spremljen", biljeska: "Prijedlog je odbačen" });
});

test("izdani nalog ostaje, a briše se samo obračun koji je agent predložio", async () => {
  const id = await k.spremiPutni({ radnikId, nalog }, agent), oznaka = await k.izdajPutni(id, 1, osoba);
  expect((await redovi()).filter((r) => r.ekran === "putni")).toEqual([]);
  await k.spremiObracunPuta(id, { datum: "2027-03-03", datumIsplate: "2027-03-03", polazak: "2027-03-02T07:00", povratak: "2027-03-02T20:00", drzave: [], udaljeno: true, obroci: [0], troskovi: [] } as any, agent);
  const [r] = await redovi();
  expect(r).toMatchObject({ ekran: "putni", oznaka });
  expect(await odbaci(r!)).toEqual({ predmeti: [id] });
  expect((await k.putni()).find((p) => p.id === id)).toMatchObject({ oznaka, obracun: null });
});

test("odbacuje osoba s pravom knjiženja, i to točno ono što je vidjela", async () => {
  const [prva] = await k.spremiRadnike([osobaNova], agent), [r] = await redovi();
  await expect(odbaci(r!, agent)).rejects.toThrow();
  await k.spremiRadnike([{ ...osobaNova, sifra: "V3", oib: "12345678903" }], agent);
  await expect(odbaci(r!)).rejects.toThrow("u međuvremenu");
  await k.dodajOdsutnosti([{ radnikId: prva!, vrsta: "godisnji", od: "2027-02-01", do: "2027-02-05" }], agent);
  const osobe = (await redovi()).find((x) => x.ekran === "osobe")!, prije = (await k.osobe()).length;
  await expect(odbaci(osobe)).rejects.toThrow("Prvo odbacite te prijedloge");
  expect((await k.osobe()).length).toBe(prije);
  await odbaci((await redovi()).find((x) => x.ekran === "odsutnosti")!);
  expect((await odbaci(osobe)).predmeti).toHaveLength(2);
  await expect(odbaci(osobe)).rejects.toThrow("u međuvremenu");
});

test("dokument odbačenog nepotpunog prijedloga ne vraća se na obradu", async () => {
  const { id: dokumentId } = await k.dodajDokument("racun.pdf", new TextEncoder().encode("račun"), agent, "pdf");
  const dopunaId = await k.spremiDopunu({ vrsta: "ulazni", podaci: {}, nedostaje: ["oznaka"], dokumentId }, agent);
  await zovi(osoba, "dopuna_obrisi", { dopunaId });
  expect((await k.dokumenti()).find((d) => d.id === dokumentId)).toMatchObject({ stanje: "spremljen", biljeska: "Prijedlog je odbačen" });
});
