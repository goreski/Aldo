import { createHash } from "node:crypto";
import { z } from "zod";
import type { RedRijesenog } from "../dopune.ts";
import type { Izmjena, PregledIzmjene, RedIzmjene, Vrijednost } from "../izmjene.ts";
import { Prekrsaj } from "../knjige.ts";
import { MODULI, type Modul, moduliPuta } from "../moduli.ts";
import { NAZIVI_KONTA } from "../place.ts";
import { NAZIVI_KONTA_ISPLATA } from "../isplate.ts";
import { NAZIVI_KONTA_PUTNIH } from "../putni.ts";
import { ZADANA_ISPLATA, ZADANA_PLACE, ZADANA_PUTNIH, ZADANA_ROBE } from "../zadanaKonta.ts";
import { Odbijeno } from "../ured.ts";
import { spoji } from "./dopune.ts";
import { izvediRadnju } from "./izvedi.ts";
import { bezPraznih, dopuniPrazno, izEura, opustiSve, polja, postavi, shemaZaAgenta } from "./oblikIzmjene.ts";
import { NAZIVI_RADNJI } from "./povijest.ts";
import { kontaTvrtke, NAZIVI_IZBORA, type Predlozivo, PREDLOZIVO, type UIzmjeni, uobicajena } from "./predlozivo.ts";
import { SAMO_OSOBA } from "./zaAgenta.ts";
import { alat, type Okolnosti, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

type Zapis = Record<string, unknown>;
const I = `${T}/izmjene`, jedna = { tvrtkaId, izmjenaId: z.uuid() };
const imeRadnje = z.enum(Object.keys(PREDLOZIVO) as [string, ...string[]], "Ta se radnja ne može predložiti. Popis daje alat izmjena_oblik");
const uTijeku = new Set<string>();
const ZA_PLACU = ["placa", "isplata"];

const dostupnaRadnja = (r: Radnja, nedostupni: Modul[], ulaz: Zapis) => {
  const m = moduliPuta(r.put.slice(T.length));
  return (!m.length || m.some((x) => !nedostupni.includes(x))) && !(nedostupni.includes("place") && ZA_PLACU.some((k) => k in ulaz));
};

const uIzmjeni = async (o: Okolnosti, id: string): Promise<UIzmjeni> => ({ ...o, tvrtka: (await o.ured.tvrtke(o.korisnik.id)).find((t) => t.id === id)! });
const predmetZa = async (k: UIzmjeni, i: Pick<Izmjena, "radnja" | "ulaz">): Promise<string | null> => {
  const d = PREDLOZIVO[i.radnja]!;
  if (d.osobno && k.korisnik.vrsta !== "osoba") return null;
  try { return (await d.predmet?.(k, i.ulaz)) ?? null; } catch { return null; }
};

export function radnjeIzmjena(nadjiRadnju: (ime: string) => Radnja): Radnja[] {
  const def = (ime: string): Predlozivo => PREDLOZIVO[ime]!;
  const skriveno = (d: Predlozivo) => ["tvrtkaId", ...Object.keys(d.fiksno ?? {}), ...(d.bez ?? [])];
  const dostupna = (ime: string, nedostupni: Modul[], ulaz: Zapis = {}) => dostupnaRadnja(nadjiRadnju(ime), nedostupni, ulaz);
  const nijeUkljucen = (ime: string) => new Odbijeno(`Modul ${MODULI[moduliPuta(nadjiRadnju(ime).put.slice(T.length))[0] ?? "place"]} nije uključen`);
  const nadji = async ({ knjige, nedostupni }: Okolnosti, id: string): Promise<Izmjena> => {
    const i = (await knjige.izmjene()).find((x) => x.id === id);
    if (!i || !(i.radnja in PREDLOZIVO) || !dostupna(i.radnja, nedostupni, i.ulaz)) throw new Prekrsaj("KN007", "Prijedlog ne postoji. Možda je već spremljen ili odbačen");
    return i;
  };

  const slozi = async (k: UIzmjeni, ime: string, poslano: Zapis, dopunjeno: Record<string, Vrijednost> = {}) => {
    const r = nadjiRadnju(ime), d = def(ime), bez = skriveno(d);
    for (const x of d.kljuc ?? []) if (poslano[x] === undefined && !(x === "id" && !d.novi)) throw new Prekrsaj("KN004", d.novi ? `Uz ${x} se mijenja postojeći zapis. Novi se predlaže alatom ${d.novi}` : `Pošaljite ${x}`);
    const sada = (await d.sada?.(k, poslano)) ?? null;
    if (!d.sada && d.kljuc) await d.predmet?.(k, poslano);
    const cisto = (x: Zapis) => bezPraznih(r.ulaz, structuredClone(x)) as Zapis, uredi = (x: Zapis) => d.uredi?.(x) ?? x;
    const bit = uredi(cisto(spoji(sada ?? (await d.pocetno?.(k, poslano)) ?? {}, poslano)));
    const popis = polja(r.ulaz, sada ? cisto(sada) : undefined, bit, NAZIVI_IZBORA, [...bez, ...(d.kljuc ?? [])]);
    const nedostaje = popis.filter((p) => p.obavezno && p.bit === null).map((p) => p.put), verzija = createHash("sha256").update(JSON.stringify([sada, bit])).digest("hex").slice(0, 16);
    for (const [put, v] of Object.entries(dopunjeno)) {
      const p = popis.find((x) => x.put === put);
      if (!p || p.vrsta === "popis" || p.vrsta === "oznaka") throw new Prekrsaj("KN004", "Taj se podatak ovdje ne može mijenjati");
      postavi(bit, put, v);
    }
    return { r, d, sada, popis, nedostaje, ulaz: { ...dopuniPrazno(r.ulaz, uredi(cisto(bit))) as Zapis, ...d.fiksno, tvrtkaId: k.tvrtka.id }, verzija };
  };
  const upozorenjaZa = async (k: UIzmjeni, s: Awaited<ReturnType<typeof slozi>>): Promise<string[]> => {
    const ima = new Set((await k.knjige.konta()).map((x) => x.broj)), upozorenja: string[] = [];
    const nema = [...new Set(s.popis.filter((p) => p.vrsta === "konto" && p.bit !== null && p.bit !== p.sada && !ima.has(p.bit as string)).map((p) => p.bit as string))];
    if (nema.length) upozorenja.push(`Konta kojih nema u kontnom planu: ${nema.join(", ")}`);
    return [...upozorenja, ...(await s.d.napomene?.(k, s.ulaz)) ?? []];
  };

  return [
    alat("zadana_konta", "Zadana (uobičajena) konta klijenta za račune, PDV, banku i blagajnu, plaće, putne naloge i skladišta: što je spremljeno i što Aldo predlaže prema kontnom planu. Mijenjaju se alatom izmjena_predlozi, uz ovdje navedenu radnju", "GET", `${T}/zadana-konta`, "cita", z.object({ tvrtkaId }),
      async (o, u) => {
        const k = await uIzmjeni(o, u.tvrtkaId), ima = (m: Modul) => !o.nedostupni.includes(m), mjesta = await o.knjige.skladista(), roba = await uobicajena(k, ZADANA_ROBE);
        const konta = (z: object | null | undefined) => z && Object.fromEntries(Object.entries(z).filter(([p]) => p.startsWith("konto")));
        return [
          { namjena: "Računi, uplate i PDV", radnja: "postavke_spremi", spremljeno: (await o.knjige.postavke())?.konta ?? null, predlaze: await kontaTvrtke(k) },
          ...(ima("place") ? [{ namjena: "Plaće", radnja: "place_postavke_spremi", znacenje: NAZIVI_KONTA, spremljeno: (await o.knjige.postavkePlaca())?.konta ?? null, predlaze: await uobicajena(k, ZADANA_PLACE) }] : []),
          ...(ima("place") ? [{ namjena: "Isplate dobiti i honorara", radnja: "isplate_postavke_spremi", znacenje: NAZIVI_KONTA_ISPLATA, spremljeno: await o.knjige.postavkeIsplata(), predlaze: await uobicajena(k, ZADANA_ISPLATA) }] : []),
          ...(ima("putni") ? [{ namjena: "Putni nalozi", radnja: "putni_postavke_spremi", znacenje: NAZIVI_KONTA_PUTNIH, spremljeno: (await o.knjige.postavkePutnih())?.konta ?? null, predlaze: await uobicajena(k, ZADANA_PUTNIH) }] : []),
          ...(ima("roba") ? (mjesta.length ? mjesta : [null]).map((s) => ({ namjena: "Skladište", radnja: "skladiste_spremi", id: s?.id, naziv: s?.naziv, spremljeno: konta(s) ?? null, predlaze: roba })) : []),
        ];
      }),
    alat("izmjena_oblik", "Što se sve može predložiti alatom izmjena_predlozi. Uz radnju vraća oblik podatka ulaz i sadašnje stanje, a bez nje i ono što radi samo osoba, s razlogom", "GET", `${I}/oblik`, "cita", z.object({ tvrtkaId, radnja: imeRadnje.optional() }),
      async (o, u) => {
        if (!u.radnja) return { radnje: Object.entries(PREDLOZIVO).filter(([ime]) => dostupna(ime, o.nedostupni)).map(([ime, d]) => ({ radnja: ime, opis: d.uputa ?? nadjiRadnju(ime).opis })), samoOsoba: [...new Set(Object.values(SAMO_OSOBA))].map((razlog) => ({ razlog, radnje: Object.keys(SAMO_OSOBA).filter((r) => SAMO_OSOBA[r] === razlog) })) };
        if (!dostupna(u.radnja, o.nedostupni)) throw nijeUkljucen(u.radnja);
        const r = nadjiRadnju(u.radnja), d = def(u.radnja), k = await uIzmjeni(o, u.tvrtkaId), sada = d.osobno || d.kljuc ? undefined : await d.sada?.(k, {}) ?? null;
        return { radnja: u.radnja, opis: d.uputa ?? r.opis, ulaz: shemaZaAgenta(r.ulaz, skriveno(d)), ...(sada !== undefined && { sada }) };
      }),
    alat("izmjena_predlozi", "Priprema radnju iz sučelja za koju nema posebnog alata, na primjer promjenu postavki. Osoba na ekranu Provjera vidi staro i novo i odobrava. Tako se postavljaju zadana konta: radnja postavke_spremi (računi i PDV), place_postavke_spremi (plaće), isplate_postavke_spremi (dobit i honorari), putni_postavke_spremi (putni nalozi) ili skladiste_spremi, uz ulaz kao { konta: { banka: \"1000\" } }. Oblik ulaza i popis radnji daje izmjena_oblik. Šalje se samo ono što se mijenja, u eurima, a null briše neobavezan podatak. Podatak koji nemate izostavite, a osoba ga dopuni", "POST", I, "predlaze",
      z.object({ tvrtkaId, radnja: imeRadnje, ulaz: z.record(z.string(), z.unknown()).describe("Podaci radnje u obliku iz izmjena_oblik"), razlog: z.string().trim().max(1000).optional().describe("Zašto to predlažete, za osobu koja odobrava"), izmjenaId: z.uuid().optional().describe("Prijedlog koji još čeka, kad ga dopunjujete") }),
      async (o, u) => {
        if (!dostupna(u.radnja, o.nedostupni, u.ulaz)) throw nijeUkljucen(u.radnja);
        const k = await uIzmjeni(o, u.tvrtkaId), r = nadjiRadnju(u.radnja), d = def(u.radnja), stara = u.izmjenaId ? await nadji(o, u.izmjenaId) : null;
        if (stara && stara.radnja !== u.radnja) throw new Prekrsaj("KN004", `Prijedlog koji dopunjujete je za radnju ${stara.radnja}`);
        for (const p of skriveno(d)) if (p in u.ulaz) throw new Prekrsaj("KN004", p === "tvrtkaId" ? "tvrtkaId ne ide u ulaz" : `Podatak ${p} ovdje se ne šalje. Oblik daje alat izmjena_oblik`);
        const ulaz = spoji(stara?.ulaz ?? {}, izEura(r.ulaz, u.ulaz) as Zapis);
        opustiSve(r.ulaz).parse(bezPraznih(r.ulaz, ulaz));
        const s = await slozi(k, u.radnja, ulaz);
        const mora = s.nedostaje.filter((put) => { const p = s.popis.find((x) => x.put === put); return !p || p.vrsta === "popis" || p.vrsta === "oznaka"; });
        if (mora.length) throw new Prekrsaj("KN004", `Ovo osoba ne može upisati umjesto vas, pa pošaljite: ${mora.join(", ")}`);
        if (!s.nedostaje.length) r.ulaz.parse(s.ulaz);
        if (!d.osobno && s.sada && !s.popis.some((p) => JSON.stringify(p.sada) !== JSON.stringify(p.bit))) throw new Prekrsaj("KN004", "Sve je već tako spremljeno, pa nema što odobriti");
        const izmjenaId = await o.knjige.spremiIzmjenu({ id: stara?.id, radnja: u.radnja, ulaz, razlog: u.razlog || stara?.razlog || undefined }, o.korisnik.id), upozorenja = await upozorenjaZa(k, s);
        return { izmjenaId, ...(s.nedostaje.length && { nedostaje: s.nedostaje }), ...(upozorenja.length && { upozorenja }), poruka: s.nedostaje.length ? "Spremljeno. Recite osobi što nedostaje i da to dopuni i odobri na ekranu Provjera" : "Spremljeno. Recite osobi da prijedlog pregleda i odobri na ekranu Provjera" };
      }),
    alat("izmjene_popis", "Vaši i drugi prijedlozi izmjena koji čekaju, i oni o kojima je osoba odlučila zadnjih 30 dana, s njezinim komentarom", "GET", I, "cita", z.object({ tvrtkaId }),
      async (o, u) => {
        const k = await uIzmjeni(o, u.tvrtkaId);
        return Promise.all((await o.knjige.izmjene(30)).filter((i) => i.radnja in PREDLOZIVO && dostupna(i.radnja, o.nedostupni, i.ulaz)).map(async (i) => ({
          izmjenaId: i.id, radnja: i.radnja, naziv: NAZIVI_RADNJI[i.radnja], predmet: await predmetZa(k, i), stanje: i.stanje, kada: i.kada, razlog: i.razlog, komentar: i.komentar, odluceno: i.odluceno, ...(!def(i.radnja).osobno && { ulaz: i.ulaz }),
        })));
      }),
    alat("izmjena_povuci", "Povlači vaš prijedlog izmjene o kojem osoba još nije odlučila", "POST", `${I}/:izmjenaId/povuci`, "predlaze", z.object(jedna),
      async (o, u) => {
        const i = await nadji(o, u.izmjenaId);
        if (i.predlozioId !== o.korisnik.id) throw new Odbijeno("Povući možete samo svoj prijedlog");
        await o.knjige.odluciIzmjenu(i.id, { stanje: "odbijeno", osobaId: o.korisnik.id, komentar: "Povučeno", bezUlaza: !!def(i.radnja).osobno });
      }),

    radnja("izmjena_pregledaj", "Pripremljena izmjena sa sadašnjim i budućim stanjem", "GET", `${I}/:izmjenaId`, "cita", z.object(jedna),
      async (o, u): Promise<PregledIzmjene> => {
        const k = await uIzmjeni(o, u.tvrtkaId), i = await nadji(o, u.izmjenaId), s = await slozi(k, i.radnja, i.ulaz), partneri = s.popis.some((p) => p.put.endsWith("partnerId")) ? new Map((await o.knjige.partneri()).map((p) => [p.id, p.naziv])) : null;
        const ime = (p: { put: string }, v: Vrijednost) => (p.put.endsWith("partnerId") ? partneri?.get(v as string) ?? v : v);
        const { ulaz: _, predlozioId: __, ...ostalo } = i;
        return {
          ...ostalo, naziv: NAZIVI_RADNJI[i.radnja]!, predmet: await predmetZa(k, i), trajno: !!s.d.trajno, verzija: s.verzija, upozorenja: await upozorenjaZa(k, s),
          polja: s.popis.filter((p) => JSON.stringify(p.sada) !== JSON.stringify(p.bit) || s.nedostaje.includes(p.put)).map((p) => ({ ...p, sada: ime(p, p.sada), bit: ime(p, p.bit) })),
          zapreka: k.tvrtka.razina !== "knjizi" ? "U ovoj tvrtki nemate pravo knjiženja, pa izmjenu odobrava netko drugi" : s.r.pravo === "administrator" && !o.korisnik.administrator ? "Ovo smije samo administrator" : null,
        };
      }),
    radnja("izmjena_odobri", "Izvodi pripremljenu izmjenu s pravima osobe koja je odobrava", "POST", `${I}/:izmjenaId/odobri`, "knjizi",
      z.object({ ...jedna, verzija: z.string().max(64).describe("Ono što je osoba vidjela"), polja: z.record(z.string().max(300), z.union([z.string().max(5000), z.number(), z.boolean(), z.null()])).default({}).describe("Što je osoba upisala ili promijenila") }),
      async (o, u) => {
        if (uTijeku.has(u.izmjenaId)) throw new Prekrsaj("KN003", "Izmjena se upravo sprema");
        uTijeku.add(u.izmjenaId);
        try {
          const k = await uIzmjeni(o, u.tvrtkaId), i = await nadji(o, u.izmjenaId), s = await slozi(k, i.radnja, i.ulaz, u.polja);
          if (s.verzija !== u.verzija) throw new Prekrsaj("KN008", "Podaci su se u međuvremenu promijenili. Osvježite prikaz i pogledajte ga ponovno");
          await izvediRadnju(o.ured, o.korisnik, s.r, s.ulaz);
          await o.knjige.odluciIzmjenu(i.id, { stanje: "odobreno", osobaId: o.korisnik.id, bezUlaza: !!s.d.osobno });
          return null;
        } finally { uTijeku.delete(u.izmjenaId); }
      }),
    radnja("izmjena_odbij", "Odbija pripremljenu izmjenu. Razlog čita agent", "POST", `${I}/:izmjenaId/odbij`, "knjizi", z.object({ ...jedna, komentar: tekst(1000).optional() }),
      async (o, u) => {
        const i = await nadji(o, u.izmjenaId);
        await o.knjige.odluciIzmjenu(i.id, { stanje: "odbijeno", osobaId: o.korisnik.id, komentar: u.komentar, bezUlaza: !!def(i.radnja).osobno });
      }),
  ];
}

export const izmjeneNaCekanju = async (k: Pick<Okolnosti, "knjige" | "nedostupni">, nadjiRadnju: (ime: string) => Radnja): Promise<Izmjena[]> =>
  (await k.knjige.izmjene()).filter((i) => i.radnja in PREDLOZIVO && dostupnaRadnja(nadjiRadnju(i.radnja), k.nedostupni, i.ulaz));
export async function redoviIzmjena(o: Okolnosti, id: string, nadjiRadnju: (ime: string) => Radnja): Promise<RedIzmjene[]> {
  const k = await uIzmjeni(o, id);
  return Promise.all((await izmjeneNaCekanju(o, nadjiRadnju)).map(async (i) => ({ id: i.id, radnja: i.radnja, razlog: i.razlog, predlozio: i.predlozio, kada: i.kada, naziv: NAZIVI_RADNJI[i.radnja]!, predmet: await predmetZa(k, i) })));
}
export async function rijeseneIzmjene(o: Okolnosti, id: string, nadjiRadnju: (ime: string) => Radnja): Promise<RedRijesenog[]> {
  const k = await uIzmjeni(o, id);
  return Promise.all((await o.knjige.izmjene(365)).filter((i) => i.stanje !== "ceka" && i.radnja in PREDLOZIVO && dostupnaRadnja(nadjiRadnju(i.radnja), o.nedostupni, i.ulaz)).map(async (i) => ({
    id: i.id, vrsta: "izmjena" as const, naziv: NAZIVI_RADNJI[i.radnja]!, predmet: PREDLOZIVO[i.radnja]!.osobno ? null : await predmetZa(k, i).catch(() => null), odobreno: i.stanje === "odobreno", komentar: i.komentar, odlucio: i.odlucio!, odluceno: i.odluceno!,
  })));
}
