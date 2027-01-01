import type { Centi } from "../knjige.ts";
import type { PrijavaPd } from "../pd.ts";
import { nazivRetka, type PdvIzKnjiga, porezDijela, razdobljeOpis, type RedKnjigeRacuna, type StaraPrijavaPdv, type StariJoppd, zaUplatu } from "../preneseno.ts";
import type { Postavke } from "../racuni.ts";
import { A4, type Celija, dan, iznos, noviPapir, type Papir, type Red } from "./papir.ts";

type Zaglavlje = Pick<Postavke, "naziv" | "oib">;
const SVIJETLO = "#f0f0f0", X = 32;
const c = (n: Centi): Celija => ({ t: iznos(n, true), por: "d" }), t = (x: string | number, por: Celija["por"] = "l"): Celija => ({ t: String(x), por });
const glava = (...x: string[]): Red => ({ v: 20, c: x.map((n) => ({ t: `**${n}**`, por: "c", pod: SVIJETLO })) });
const masno = (x: Celija[]): Celija[] => x.map((y) => ({ ...y, t: y.t ? `**${y.t}**` : y.t, pod: SVIJETLO }));

function naslovnica(papir: Papir, p: Zaglavlje, naslov: string, opis: string, polozeno = false): number {
  papir.nova(...(polozeno ? [A4[1], A4[0]] : A4));
  papir.tekst(`${p.naziv}${p.oib ? `, OIB ${p.oib}` : ""}`, X, 40, { vel: 9.5 }).tekst(naslov, X, 62, { vel: 14, b: true });
  return papir.odlomak(opis, X, 70, A4[polozeno ? 1 : 0] - 2 * X, { vel: 9 }) + 10;
}
const izPrograma = (program: string) => `Preneseno iz programa ${program}, kako je ondje zapisano. Ovo nije potvrda da je prijava predana.`;

export async function pdvIzPrograma(godina: number, program: string, prijave: StaraPrijavaPdv[], p: Zaglavlje): Promise<Uint8Array> {
  const naslov = `Prijave PDV-a za ${godina}.`, papir = await noviPapir({ naslov, pismo: "Arimo", dno: 44 });
  let y = naslovnica(papir, p, naslov, izPrograma(program));
  y = papir.tablica({ x: X, y, sirine: [111, 105, 105, 105, 105], vel: 9, zaglavlje: [glava("Razdoblje", "Obveza", "Pretporez", "Iz prethodnog obračuna", "Za uplatu ili povrat (-)")],
    redovi: prijave.map((x): Red => ({ v: 15, c: [t(razdobljeOpis(x)), c(porezDijela(x, "II")), c(porezDijela(x, "III")), c(x.prije), c(zaUplatu(x))] })) }) + 22;
  for (const x of prijave.filter((q) => q.redci.length || q.ostalo?.length)) {
    y = papir.tok(`**Razdoblje ${razdobljeOpis(x)}**`, X, y, 400, { vel: 11, treba: 90 }) + 4;
    y = papir.tablica({ x: X, y, sirine: [45, 306, 90, 90], vel: 9, zaglavlje: [glava("Redak", "Opis", "Vrijednost", "Porez")], redovi: [
      ...x.redci.map((r): Red => ({ v: 15, c: [t(r.redak), t(nazivRetka(r.redak)), c(r.vrijednost), r.redak.startsWith("I.") ? {} : c(r.porez)] })),
      ...(x.ostalo ?? []).map((r): Red => ({ v: 15, c: [t(r.oznaka), t("Polje starog programa čije značenje nije poznato"), c(r.iznos), {}] })),
    ] }) + 20;
  }
  return papir.stranice(`${naslov.slice(0, -1)}, ${p.naziv}, iz programa ${program}`).pdf();
}

const MJESECI = ["siječanj", "veljača", "ožujak", "travanj", "svibanj", "lipanj", "srpanj", "kolovoz", "rujan", "listopad", "studeni", "prosinac"];
export async function pdvPoKnjigama(godina: number, k: PdvIzKnjiga, p: Zaglavlje): Promise<Uint8Array> {
  const naslov = `PDV u knjigama za ${godina}.`, papir = await noviPapir({ naslov, pismo: "Arimo", dno: 44 }), zbroj = (f: "obveza" | "pretporez") => k.mjeseci.reduce((a, m) => a + m[f], 0);
  let y = naslovnica(papir, p, naslov, "Sastavljeno iz glavne knjige, s konta 140 i 240, bez početnog stanja i knjiženja obračuna. Osnovice knjige ne pokazuju, pa ovo nije prijava PDV-a. Služi za usporedbu s predanim prijavama.");
  y = papir.tablica({ x: X, y, sirine: [171, 120, 120, 120], vel: 9.5, zaglavlje: [glava("Mjesec", "Obveza", "Pretporez", "Razlika")], redovi: [
    ...k.mjeseci.map((m, i): Red => ({ v: 15, c: [t(MJESECI[i]!), c(m.obveza), c(m.pretporez), c(m.obveza - m.pretporez)] })),
    { v: 17, c: masno([t("Ukupno"), c(zbroj("obveza")), c(zbroj("pretporez")), c(zbroj("obveza") - zbroj("pretporez"))]) },
  ] }) + 20;
  papir.tablica({ x: X, y, sirine: [70, 341, 120], vel: 9.5, zaglavlje: [glava("Konto", "Naziv", "Promet godine")], redovi: k.konta.map((x): Red => ({ v: 15, c: [t(x.konto), t(x.naziv), c(x.iznos)] })) });
  return papir.stranice(`${naslov.slice(0, -1)}, ${p.naziv}`).pdf();
}

export async function knjigaRacuna(vrsta: "ira" | "ura", godina: number, program: string, redovi: RedKnjigeRacuna[], p: Zaglavlje): Promise<Uint8Array> {
  const izlazna = vrsta === "ira", naslov = `Knjiga ${izlazna ? "izlaznih" : "ulaznih"} računa za ${godina}.`, papir = await noviPapir({ naslov, pismo: "Arimo", dno: 44 });
  const stope = [...new Set(redovi.flatMap((r) => r.stope.map((s) => s.stopa)))].sort((a, b) => a - b), zbroj = (f: (r: RedKnjigeRacuna) => Centi) => redovi.reduce((a, r) => a + f(r), 0);
  const po = (r: RedKnjigeRacuna, s: number) => r.stope.filter((q) => q.stopa === s), porez = (r: RedKnjigeRacuna) => r.stope.reduce((a, s) => a + s.porez, 0), neodbitno = (r: RedKnjigeRacuna) => r.stope.reduce((a, s) => a + (s.neodbitno ?? 0), 0);
  const y = naslovnica(papir, p, naslov, izPrograma(program), true), brojeva = 3 + stope.length + (izlazna ? 0 : 1), W = A4[1] - 2 * X, stalno = 28 + 52 + 105, sirina = Math.min(75, (W - stalno - 130) / brojeva), partner = W - stalno - sirina * brojeva;
  const red = (r: RedKnjigeRacuna): Celija[] => [c(r.iznos), c(r.bezPdv), ...stope.map((s) => c(po(r, s).reduce((a, q) => a + q.osnovica, 0))), c(porez(r)), ...(izlazna ? [] : [c(neodbitno(r))])];
  papir.tablica({ x: X, y, sirine: [28, 52, 105, partner, ...Array.from({ length: brojeva }, () => sirina)], vel: 8,
    zaglavlje: [glava("Br.", "Datum", "Račun", "Partner", "Iznos računa", "Bez PDV-a", ...stope.map((s) => `Osnovica ${s} %`), izlazna ? "PDV" : "Pretporez", ...(izlazna ? [] : ["Ne odbija se"]))],
    redovi: [...redovi.map((r): Red => ({ v: 14, c: [t(r.rb, "d"), t(r.datum && dan(r.datum)), t(r.broj), t(r.partner), ...red(r)] })),
      { v: 16, c: masno([{ t: "Ukupno", s: 4 }, c(zbroj((r) => r.iznos)), c(zbroj((r) => r.bezPdv)), ...stope.map((s) => c(zbroj((r) => po(r, s).reduce((a, q) => a + q.osnovica, 0)))), c(zbroj(porez)), ...(izlazna ? [] : [c(zbroj(neodbitno))])]) }] });
  return papir.stranice(`${naslov.slice(0, -1)}, ${p.naziv}, iz programa ${program}`).pdf();
}

export async function joppdIzPrograma(godina: number, program: string, izvjesca: StariJoppd[], p: Zaglavlje): Promise<Uint8Array> {
  const naslov = `Izvješća JOPPD za ${godina}.`, papir = await noviPapir({ naslov, pismo: "Arimo", dno: 44 });
  let y = naslovnica(papir, p, naslov, izPrograma(program), true);
  const VRSTA: Record<number, string> = { 1: "izvorno", 2: "ispravak", 3: "dopuna" }, W = A4[1] - 2 * X, sirina = 50, brojeva = 11;
  for (const j of izvjesca) {
    const u = (f: (r: StariJoppd["redovi"][number]) => Centi) => c(j.redovi.reduce((a, r) => a + f(r), 0));
    y = papir.tok(`**${j.oznaka}, ${dan(j.datum)}${VRSTA[j.vrsta] ? `, ${VRSTA[j.vrsta]}` : ""}**`, X, y, W, { vel: 11, treba: 90 }) + 4;
    y = papir.tablica({ x: X, y, sirine: [W - 34 - 58 - brojeva * sirina, 34, 58, ...Array.from({ length: brojeva }, () => sirina)], vel: 7.6,
      zaglavlje: [glava("Stjecatelj", "Oznake", "Razdoblje", "Bruto", "MIO I.", "MIO II.", "Zdrav. osig.", "Ostali doprinosi", "Dohodak", "Osobni odbitak", "Porez", "Prirez", "Neopor.", "Isplaćeno")],
      redovi: [...j.redovi.map((r): Red => ({ v: 22, c: [t(`${r.imePrezime}\n${r.oib}`), t(r.bruto || !r.neoporezivi ? `${r.stjecatelj}\n${r.primitak}` : `neop.\n${r.sifraNeoporezivog}`, "c"), t(`${dan(r.od)}\n${dan(r.do)}`),
        ...[r.bruto, r.mio1, r.mio2, r.zdravstveno, r.ostaliDoprinosi, r.dohodak, r.odbitak, r.porez, r.prirez, r.neoporezivi, r.isplaceno].map(c)] })),
        { v: 16, c: masno([{ t: "Ukupno", s: 3 }, u((r) => r.bruto), u((r) => r.mio1), u((r) => r.mio2), u((r) => r.zdravstveno), u((r) => r.ostaliDoprinosi), u((r) => r.dohodak), u((r) => r.odbitak), u((r) => r.porez), u((r) => r.prirez), u((r) => r.neoporezivi), u((r) => r.isplaceno)]) }] }) + 20;
  }
  return papir.stranice(`${naslov.slice(0, -1)}, ${p.naziv}, iz programa ${program}`).pdf();
}

export async function izracunPd(d: PrijavaPd, p: Zaglavlje): Promise<Uint8Array> {
  const naslov = `Izračun poreza na dobit za ${d.godina}.`, papir = await noviPapir({ naslov, pismo: "Arimo", dno: 44 }), r = d.redci, bezPoreza = d.godina < PRVA_STOPA;
  let y = naslovnica(papir, p, naslov, "Sastavljeno iz prenesenih knjiga. Povećanja i smanjenja dobiti predložena su prema nazivima konta, a gubici prema knjigama prošlih godina, pa se izračun može razlikovati od predane prijave.");
  const redak = (naziv: string, iznosRetka: Centi, jako = false): Red => ({ v: 17, c: jako ? masno([t(naziv), c(iznosRetka)]) : [t(naziv), c(iznosRetka)] });
  const osnovica = r["1"]! - r["2"]! + r["26"]! - r["35"]!, preneseno = d.unos.gubici.reduce((a, g) => a + g.iznos, 0);
  y = papir.tablica({ x: X, y, sirine: [401, 130], vel: 10, redovi: [
    redak("Ukupni prihodi", r["1"]!), redak("Ukupni rashodi", r["2"]!), redak("Dobit ili gubitak (-)", r["1"]! - r["2"]!, true), redak("Povećanja dobiti", r["26"]!), redak("Smanjenja dobiti", r["35"]!),
    redak("Dobit ili gubitak (-) nakon povećanja i smanjenja", osnovica, true), redak("Preneseni gubici prošlih godina", preneseno), redak("Porezna osnovica", r["42"]!, true),
    ...(bezPoreza ? [] : [{ v: 17, c: [t("Stopa"), t(`${r["43"]! / 100} %`, "d")] }, redak("Porez na dobit", r["44"]!, true)]),
    redak("Gubitak koji se prenosi dalje", d.gubici.reduce((a, g) => a + g.zaPrijenos, 0)),
  ] }) + 16;
  if (bezPoreza) papir.odlomak(`Porez nije izračunat, jer Aldo za godine prije ${PRVA_STOPA}. nema provjerene stope i pragove.`, X, y, 531, { vel: 9.5 });
  return papir.stranice(`${naslov.slice(0, -1)}, ${p.naziv}`).pdf();
}
const PRVA_STOPA = 2023;
