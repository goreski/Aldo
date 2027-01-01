import { type PregledPod, gradPoMjestu, izKnjiga, pocetniPod, provjere, PRVI_POD, type UnosPod } from "../gfiPod.ts";
import type { Knjige } from "../knjige.ts";
import { gotoviPlan } from "../kontniPlan.ts";
import { sifrePod } from "../obrasci/gfiPod.ts";
import type { podaciZaRgfi, PredajaRgfi, PregledRgfi, Svrha } from "../rgfi.ts";

type Godina = { d: Awaited<ReturnType<typeof podaciZaRgfi>>; p: PregledRgfi };
let plan: Map<string, string> | undefined;
const aldovPlan = () => (plan ??= (({ konta, skupine }) => new Map([...skupine, ...konta].map((k) => [k.broj, k.naziv])))(gotoviPlan("poduzetnici")));

export function zadanaSvrha({ p }: Pick<Godina, "p">, predaje: PredajaRgfi[]): Svrha {
  const predano = (s: Svrha) => predaje.some((x) => x.godina === p.godina && (x.svrha === s || x.svrha === "oboje"));
  return p.unos.drustvo.stanje === "likvidacija" ? "statistika" : predano("statistika") && !predano("objava") ? "objava" : predano("objava") && !predano("statistika") ? "statistika" : "oboje";
}

export async function pregledPod(knjige: Knjige, { d, p }: Godina, svrha: Svrha, djelatnost?: string): Promise<PregledPod> {
  const { g, postavke } = d, dostupan = p.godina >= PRVI_POD && p.uKnjigama && !p.unos.neaktivan, spremljen = await knjige.unosPod(p.godina), lani = await knjige.unosPod(p.godina - 1), pd = await knjige.unosPd(p.godina);
  const { nkd } = sifrePod(), izPd = { nkd: nkd.some((s) => s.id === pd?.sifraDjelatnosti) ? pd!.sifraDjelatnosti : undefined, sati: pd?.brojZaposlenih ?? null };
  const unos: UnosPod = spremljen ?? pocetniPod(lani, g.kontaPrije.length > 0, gradPoMjestu(postavke?.mjesto, sifrePod().gradovi), izPd);
  const sredstva = await knjige.sredstva(), raspored = await knjige.rasporedIzvjestaja(), iz = (konta: typeof g.konta, godina: number) => (dostupan ? izKnjiga(konta, sredstva, raspored, aldovPlan(), godina, djelatnost ?? unos.nkd) : {});
  return { dostupan, spremljeno: !!spremljen, unos, izKnjiga: iz(g.konta, p.godina), izKnjigaPrije: iz(g.kontaPrije, p.godina - 1), svrha, ...(dostupan ? provjere(unos, !!spremljen, p, g, postavke, svrha) : { nedostaje: [], upozorenja: [] }) };
}
