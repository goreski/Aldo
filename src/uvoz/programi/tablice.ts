import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { ispravanOib } from "../../provjere.ts";
import { pravilaUvoza, primijeniPravila } from "../pravila.ts";
import type { Kontrola, PlanStavka, PlanUvoza } from "../prijenos.ts";
import { KODIRANJA, procitajTablicu } from "../tablica.ts";

export const opisTablica = z.strictObject({
  program: z.string().trim().min(1).max(60),
  tablice: z.array(pravilaUvoza.extend({
    datoteka: z.string().min(1).refine((d) => basename(d) === d && !d.includes("\\"), "Samo naziv datoteke iz iste mape"),
    kodiranje: z.enum(KODIRANJA).optional(),
    razdjelnik: z.string().min(1).max(3).optional(),
    samoNajniza: z.boolean().default(false),
  })).min(1),
});

export async function izTablica(mapa: string): Promise<PlanUvoza> {
  const { program, tablice: sve } = opisTablica.parse(JSON.parse(readFileSync(join(mapa, "uvoz.json"), "utf8").replace(/^\uFEFF/, "")));
  const plan: PlanUvoza = { program, konta: [], partneri: [], temeljnice: [], kontrole: [], napomene: [] };
  const kontrole = new Map<string, Kontrola>(), greske: string[] = [];
  const tablice = [...sve].sort((a, b) => Number(b.vrsta === "konta") - Number(a.vrsta === "konta")), skupine = new Map<string, string>(), saldaSkupina: { naDan: string; konto: string; saldo: number }[] = [];
  for (const { datoteka, kodiranje, razdjelnik, ...pravila } of tablice) {
    const listovi = await procitajTablicu(datoteka, readFileSync(join(mapa, datoteka)), { kodiranje, razdjelnik });
    const r = primijeniPravila(listovi, pravila, { id: datoteka });
    greske.push(...r.greske.map((g) => `${datoteka}, redak ${g.redak}: ${g.poruka}`));
    if (r.preskoceno) plan.napomene.push(`${datoteka}: preskočeno je ${r.preskoceno} od ${r.redaka} redaka.`);
    for (const p of r.skupine) if (p.vrsta === "konto") skupine.set(p.podaci.broj, p.podaci.naziv); else if (p.vrsta === "saldo") saldaSkupina.push(p.podaci);
    for (const p of r.prijedlozi) {
      if (p.vrsta === "konto") { if (!plan.konta.some((k) => k.broj === p.podaci.broj)) plan.konta.push(p.podaci); }
      else if (p.vrsta === "partner") {
        const ispravan = !p.podaci.oib || ispravanOib(p.podaci.oib);
        if (!ispravan) plan.napomene.push(`Partner ${p.podaci.oznaka}: OIB nije ispravan i nije prenesen.`);
        plan.partneri.push(ispravan ? p.podaci : { ...p.podaci, oib: undefined });
      } else if (p.vrsta === "saldo") {
        const { naDan, konto, saldo } = p.podaci, k = kontrole.get(naDan) ?? { naDan, salda: new Map(), otvoreno: new Map() };
        kontrole.set(naDan, k);
        k.salda.set(konto, { saldo: (k.salda.get(konto)?.saldo ?? 0) + saldo, odstupanje: 0 });
      } else if (p.vrsta === "temeljnica") {
        const { izvorniBroj, datum, datumDokumenta, opis, isprava, vrstaIsprave, stavke } = p.podaci;
        plan.temeljnice.push({
          datum, datumDokumenta, opis, isprava, vrstaIsprave, broj: izvorniBroj,
          stavke: stavke.map(({ duguje, potrazuje, ...s }): PlanStavka => (duguje ? { ...s, strana: "duguje", iznos: duguje } : { ...s, strana: "potrazuje", iznos: potrazuje! })),
        });
      }
    }
  }
  const razlicite = [...new Set(greske)];
  if (razlicite.length) throw new Error([...razlicite.slice(0, 20), ...(razlicite.length > 20 ? [`i još ${razlicite.length - 20}`] : [])].join("\n"));
  if (!plan.temeljnice.length) throw new Error("U tablicama nema nijedne temeljnice");
  plan.temeljnice.sort((a, b) => a.datum.localeCompare(b.datum));
  const knjizena = new Set(plan.temeljnice.flatMap((t) => t.stavke.map((s) => s.konto)));
  for (const s of saldaSkupina) if (knjizena.has(s.konto)) kontrole.get(s.naDan)?.salda.set(s.konto, { saldo: s.saldo, odstupanje: 0 });
  const poznata = new Set(plan.konta.map((k) => k.broj)), nova = [...knjizena].filter((k) => !poznata.has(k)).sort(), bezNaziva = nova.filter((k) => !skupine.has(k));
  plan.konta.push(...nova.map((broj) => ({ broj, naziv: skupine.get(broj) ?? broj })));
  if (bezNaziva.length) plan.napomene.push(`Konta kojih nema u popisu konta prenesena su bez naziva: ${bezNaziva.join(", ")}.`);
  plan.skupine = [...skupine].filter(([broj]) => broj.length <= 3 && !knjizena.has(broj)).map(([broj, naziv]) => ({ broj, naziv }));
  spojiPartnere(plan, sve.some((t) => t.vrsta === "partneri"));
  plan.napomene = [...new Set(plan.napomene)];
  plan.kontrole = [...kontrole.values()];
  if (!plan.kontrole.length) throw new Error("Nema tablice sa saldima. Bez bruto bilance iz starog programa ne može se potvrditi da je prijenos potpun");
  return plan;
}

function spojiPartnere(plan: PlanUvoza, imaPopis: boolean): void {
  const oznake = new Set(plan.partneri.map((p) => p.oznaka)), poNazivu = new Map<string, string | null>();
  for (const p of plan.partneri) poNazivu.set(p.naziv, poNazivu.has(p.naziv) ? null : p.oznaka);
  for (const t of plan.temeljnice) for (const s of t.stavke) {
    if (!s.partner || oznake.has(s.partner)) continue;
    if (!imaPopis) { oznake.add(s.partner); plan.partneri.push({ oznaka: s.partner, naziv: s.partner }); } else s.partner = poNazivu.get(s.partner) ?? s.partner;
  }
  if (!imaPopis && plan.partneri.length) plan.napomene.push("Popis partnera nije priložen, pa su partneri preneseni samo s oznakom iz glavne knjige. OIB i adresu treba dopuniti.");
}
