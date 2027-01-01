import { z } from "zod";
import { izvrsenje, provjeriOznake, provjeriPostavke, rasporediPoPravilima, spremiPlan } from "../proracun.ts";
import { alat, centi, eura, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const P = `${T}/proracun`, godina = z.coerce.number().int().min(2000).max(2100), uGodini = z.object({ tvrtkaId, godina });
const sifra = tekst(30), pocetakKonta = z.string().trim().regex(/^\d{1,8}$/, "Početak konta ima najviše 8 znamenki"), oznake = { izvor: sifra.describe("Šifra izvora financiranja"), aktivnost: sifra.describe("Šifra aktivnosti ili projekta") };
const popis = z.array(z.object({ sifra, naziv: tekst(300) })).max(2000);
const rasporedi = (iznos: z.ZodType<number>) => z.array(z.object({ temeljnicaId: z.uuid(), rb: z.int().positive(), dijelovi: z.array(z.object({ ...oznake, iznos: iznos.describe("Dugovni je pozitivan. Zbroj mora biti jednak iznosu stavke") })).min(1).max(50) })).min(1).max(2000);
const plan = (iznos: z.ZodType<number>) => ({ tvrtkaId, godina, naziv: tekst(200).describe("Na primjer: Financijski plan 2026. ili I. izmjene"), redovi: z.array(z.object({ ...oznake, konto: pocetakKonta.describe("Razredi 3 do 8, na primjer podskupina 322"), iznos })).min(1).max(5000) });
const planId = z.object({ tvrtkaId, planId: z.uuid() });

export const radnjeProracuna: Radnja[] = [
  alat("proracun_oznake", "Izvori financiranja, aktivnosti i pravila rasporeda proračunskog korisnika", "GET", `${P}/postavke`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.postavkeProracuna()),
  radnja("proracun_oznake_spremi", "Sprema izvore, aktivnosti i pravila rasporeda", "POST", `${P}/postavke`, "knjizi",
    z.object({ tvrtkaId, izvori: popis, aktivnosti: popis, pravila: z.array(z.object({ konto: pocetakKonta, ...oznake })).max(2000) }),
    ({ knjige }, { tvrtkaId: _, ...p }) => { provjeriPostavke(p); return knjige.spremiPostavkeProracuna(p); }),
  alat("proracun_izvrsenje", "Izvršenje financijskog plana po izvoru, aktivnosti i kontu, uz rezultat godine", "GET", `${P}/izvrsenje`, "cita", uGodini, ({ knjige }, u) => izvrsenje(knjige, u.godina)),
  alat("proracun_stavke", "Stavke bez potvrđenog izvora i aktivnosti. Uz početak konta vraća sve njegove stavke", "GET", `${P}/stavke`, "cita", uGodini.extend({ konto: pocetakKonta.optional() }), async ({ knjige }, u) => (await knjige.stavkeProracuna(u.godina)).filter((s) => (u.konto ? s.konto.startsWith(u.konto) : !s.potvrdeno && !s.storno)).slice(0, 500)),
  alat("raspored_predlozi", "Predlaže izvor i aktivnost za stavke iz proracun_stavke. Jedna stavka može se podijeliti na više dijelova. Potvrđuje osoba", "POST", `${P}/raspored/prijedlozi`, "predlaze", z.object({ tvrtkaId, stavke: rasporedi(eura) }),
    async ({ knjige, korisnik }, u) => { await provjeriOznake(knjige, u.stavke.flatMap((s) => s.dijelovi)); return knjige.rasporedi(u.stavke, korisnik.id); }),
  radnja("raspored_spremi", "Raspoređuje stavke na izvore i aktivnosti", "POST", `${P}/raspored`, "knjizi", z.object({ tvrtkaId, stavke: rasporedi(centi) }),
    async ({ knjige, korisnik }, u) => { await provjeriOznake(knjige, u.stavke.flatMap((s) => s.dijelovi)); return knjige.rasporedi(u.stavke, korisnik.id, korisnik.id); }),
  radnja("raspored_po_pravilima", "Raspoređuje sve stavke za koje postoji pravilo", "POST", `${P}/raspored/pravila`, "knjizi", uGodini, async ({ knjige, korisnik }, u) => ({ rasporedeno: await rasporediPoPravilima(knjige, u.godina, korisnik.id) })),
  alat("planovi_popis", "Financijski planovi godine i njihove izmjene. Vrijedi zadnja donesena verzija", "GET", `${P}/planovi`, "cita", uGodini, ({ knjige }, u) => knjige.planovi(u.godina)),
  alat("plan_predlozi", "Predlaže financijski plan ili njegovu izmjenu. Izmjena sadrži cijeli novi plan, a ne samo razlike", "POST", `${P}/planovi/prijedlozi`, "predlaze", z.object(plan(eura)), async ({ knjige, korisnik }, { tvrtkaId: _, ...n }) => ({ id: await spremiPlan(knjige, n, korisnik.id) })),
  radnja("plan_spremi", "Sprema prijedlog plana", "POST", `${P}/planovi`, "knjizi", z.object(plan(centi)), async ({ knjige, korisnik }, { tvrtkaId: _, ...n }) => ({ id: await spremiPlan(knjige, n, korisnik.id) })),
  radnja("plan_donesi", "Prijedlog plana postaje važeći", "POST", `${P}/planovi/:planId/donesi`, "knjizi", planId, ({ knjige, korisnik }, u) => knjige.donesiPlan(u.planId, korisnik.id)),
  radnja("plan_obrisi", "Briše prijedlog plana", "POST", `${P}/planovi/:planId/obrisi`, "knjizi", planId, ({ knjige }, u) => knjige.obrisiPlan(u.planId)),
];
