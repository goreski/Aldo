import { kanalRacuna, type ZapisERacuna } from "../fiskal.ts";
import { nedostajeZaERacun, sastaviERacun } from "../eracun.ts";
import { type Knjige, Prekrsaj, type Racun } from "../knjige.ts";
import type { Otprema } from "../racuni.ts";
import type { Korisnik, Ured } from "../ured.ts";
import { vrijediKpd } from "../sifre/kpd.ts";
import { posaljiRacun, posaljiZaostale, potpisnik, uHrvatskoj } from "./fiskalizacija.ts";
import { POSREDNICI } from "./posrednici/index.ts";
import { type NasRacun, OdbioPosrednik, type Posrednik, type Veza } from "./posrednici/posrednik.ts";

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

export async function otpremaZa(ured: Ured, tvrtkaId: string, osoba: Korisnik): Promise<Otprema | undefined> {
  const c = await ured.certifikat(tvrtkaId), p = await ured.posrednik(tvrtkaId);
  if (!c && !p) return undefined;
  return (r) => {
    if (r.smjer !== "izlazni") return {};
    const { partner, nacinPlacanja } = r.sadrzaj, kanal = kanalRacuna(partner, nacinPlacanja);
    if (kanal === "nepoznat") odbij(`Partneru ${partner.naziv} upišite OIB ili označite da je potrošač`);
    if (kanal === "fiskalizacija" && c) return { fiskaliziraj: potpisnik(c, osoba)(r) };
    if (kanal !== "eracun" || !p) return {};
    const nedostaje = nedostajeZaERacun(r.sadrzaj);
    if (nedostaje.length) odbij(`Za eRačun nedostaje: ${nedostaje.join(", ")}`);
    const kriviKpd = r.sadrzaj.stavke.flatMap((s) => ("kpd" in s && s.kpd && !vrijediKpd(s.kpd, r.datum) ? [s.kpd] : []));
    if (kriviKpd.length) odbij(`Šifra KPD ${kriviKpd.join(", ")} nije na popisu Porezne uprave koji vrijedi na dan računa`);
    const operaterOib = osoba.oib ?? odbij("Porezna uprava traži OIB osobe koja izdaje račun. Upisuje ga administrator na ekranu Korisnici");
    if (r.datum !== uHrvatskoj(new Date()).slice(0, 10)) odbij("Račun koji ide kao eRačun mora imati današnji datum");
    sastaviERacun({ ...r, oznaka: "1-1-1", vrijeme: "00:00:00", operater: { ime: osoba.ime, oib: operaterOib } });
    return { eracun: { okolina: p.okolina, operaterOib } };
  };
}

export const nasRacun = (r: Racun): NasRacun => ({ oznaka: r.oznaka, datum: r.datum, kupac: r.sadrzaj.partner.oib! });

export const xmlRacuna = (r: Racun, e: Pick<ZapisERacuna, "operaterOib">): string =>
  sastaviERacun({ ...r, vrijeme: uHrvatskoj(r.kada).slice(11, 19), operater: { ime: r.operater, oib: e.operaterOib } });

export async function posrednikZa(ured: Ured, tvrtkaId: string, knjige: Knjige): Promise<{ vrsta: string; p: Posrednik; veza: Veza } | null> {
  const o = await ured.posrednik(tvrtkaId), oib = (await knjige.postavke())?.oib, p = o && POSREDNICI[o.vrsta];
  return o && p && oib ? { vrsta: o.vrsta, p, veza: { okolina: o.okolina, oib, pristup: o.pristup } } : null;
}
export async function uzPosrednika<T>(posao: () => Promise<T>): Promise<T> {
  try { return await posao(); } catch (e) {
    if (e instanceof Prekrsaj) throw e;
    throw new Prekrsaj("KN004", `Posrednik nije izvršio zahtjev: ${(e as Error).message.slice(0, 900)}`, { cause: e });
  }
}

const uTijeku = new Set<string>();
export async function posaljiERacun(ured: Ured, tvrtkaId: string, racunId: string): Promise<ZapisERacuna | null> {
  const knjige = await ured.knjigeZaAldo(tvrtkaId), r = await knjige.racun(racunId), e = r?.eracun ?? null;
  if (!r || !e || e.stanje !== "ceka" || uTijeku.has(racunId)) return e;
  uTijeku.add(racunId);
  try {
    const x = await posrednikZa(ured, tvrtkaId, knjige);
    if (!x) await knjige.zabiljeziERacun(racunId, { greska: "Klijent nema odabranog posrednika za eRačune", trajna: true });
    else if (x.veza.okolina !== e.okolina) await knjige.zabiljeziERacun(racunId, { greska: "Račun je izdan za drugu okolinu posrednika", trajna: true });
    else {
      const xml = xmlRacuna(r, e);
      const vanjskiId = (e.pokusaja > 0 ? await x.p.nadji(x.veza, nasRacun(r)) : null) ?? await x.p.posalji(x.veza, xml, nasRacun(r));
      await knjige.zabiljeziERacun(racunId, { posrednik: x.vrsta, vanjskiId, xml });
    }
  } catch (g) {
    await knjige.zabiljeziERacun(racunId, { greska: (g as Error).message.slice(0, 1000), trajna: g instanceof OdbioPosrednik || g instanceof Prekrsaj });
  } finally { uTijeku.delete(racunId); }
  return (await knjige.racun(racunId))!.eracun;
}

export async function otpremi(ured: Ured, tvrtkaId: string, racunId: string): Promise<boolean> {
  const f = await posaljiRacun(ured, tvrtkaId, racunId), e = await posaljiERacun(ured, tvrtkaId, racunId);
  return (!f || !!f.jir) && e?.stanje !== "ceka";
}

export async function osvjeziStanja(ured: Ured, tvrtkaId: string): Promise<void> {
  const knjige = await ured.knjigeZaAldo(tvrtkaId), x = await posrednikZa(ured, tvrtkaId, knjige);
  if (!x) return;
  for (const o of (await knjige.otvoreniERacuni()).filter((r) => r.stanje !== "ceka")) {
    const e = (await knjige.racun(o.id))!.eracun!;
    if (e.posrednik !== x.vrsta || e.okolina !== x.veza.okolina) continue;
    const s = await x.p.stanje(x.veza, e.vanjskiId!);
    if (s.stanje !== e.stanje || (s.opis ?? null) !== e.opis) await knjige.zabiljeziERacun(o.id, s);
  }
}

export async function preuzmiPrimljene(ured: Ured, tvrtkaId: string, knjige: Knjige, osobaId: string, od: string): Promise<number> {
  const x = await posrednikZa(ured, tvrtkaId, knjige) ?? odbij("Klijent nema odabranog posrednika za eRačune");
  const imamo = new Set((await knjige.primljeniERacuni()).filter((e) => e.posrednik === x.vrsta && e.okolina === x.veza.okolina).map((e) => e.vanjskiId));
  let novih = 0;
  for (const e of await uzPosrednika(() => x.p.primljeni(x.veza, od))) {
    if (imamo.has(e.id)) continue;
    const xml = await uzPosrednika(() => x.p.preuzmi(x.veza, e.id));
    const d = await knjige.dodajDokument(`eRačun ${e.oznaka}.xml`.slice(0, 200), new TextEncoder().encode(xml), osobaId, "eracun");
    await knjige.dodajPrimljeni({ posrednik: x.vrsta, okolina: x.veza.okolina, vanjskiId: e.id, dokumentId: d.id });
    novih++;
  }
  return novih;
}

export async function redovno(ured: Ured): Promise<void> {
  await posaljiZaostale(ured);
  for (const tvrtkaId of await ured.saljuERacune())
    try {
      let neuspjeha = 0;
      for (const r of await (await ured.knjigeZaAldo(tvrtkaId)).otvoreniERacuni())
        if (r.stanje === "ceka" && !r.trajna && ((await posaljiERacun(ured, tvrtkaId, r.id))?.stanje !== "ceka" ? (neuspjeha = 0) : ++neuspjeha) === 3) break;
      if (!neuspjeha) await osvjeziStanja(ured, tvrtkaId);
    } catch (e) { console.error("Slanje eRačuna nije uspjelo:", (e as Error).message); }
}
