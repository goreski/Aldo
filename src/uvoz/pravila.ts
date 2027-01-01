import { z } from "zod";
import type { NoviPrijedlog } from "../paket.ts";
import type { Celija, List } from "./tablica.ts";

const stupac = z.string().min(1).max(200);
const POLJA = {
  konta: ["broj", "naziv"],
  partneri: ["oznaka", "naziv", "oib", "straniPorezniBroj", "adresa", "postanskiBroj", "mjesto", "drzava", "email", "iban"],
  temeljnice: ["datum", "datumDokumenta", "konto", "duguje", "potrazuje", "iznos", "strana", "opis", "isprava", "izvorniBroj", "partner", "veza", "datumRacuna", "dospijece"],
  salda: ["konto", "saldo", "duguje", "potrazuje"],
} as const;
const OBVEZNO = { konta: ["broj", "naziv"], partneri: ["oznaka", "naziv"], temeljnice: ["datum", "konto"], salda: ["konto"] } as const;

const uvjet = z.object({ stupac, je: z.enum(["jednako", "sadrzi", "pocinje", "prazno", "zbroj"]).describe("zbroj je prazno polje ili riječ umjesto broja, na primjer Ukupno"), vrijednost: z.string().max(200).default("") });

export const pravilaUvoza = z.object({
  vrsta: z.enum(["konta", "partneri", "temeljnice", "salda"]).describe("Što je u tablici. salda su bruto bilanca starog programa, za kontrolu"),
  list: z.string().optional().describe("Naziv lista u Excelu, bez njega prvi"),
  zaglavlje: z.int().min(0).default(1).describe("Broj retka s nazivima stupaca. 0 ako ih nema, tada se stupci zovu A, B, C"),
  od: z.int().min(1).optional().describe("Prvi redak s podacima, bez njega prvi iza zaglavlja"),
  do: z.int().min(1).optional(),
  stupci: z.record(z.string(), stupac).describe(`Polje u Aldu prema nazivu ili slovu stupca. Polja po vrsti: ${Object.entries(POLJA).map(([k, v]) => `${k}: ${v.join(", ")}`).join("; ")}. Kod temeljnica je datum datum knjiženja. Za iznose temeljnice koristite duguje i potrazuje, ili iznos sa stranom (D ili P)`),
  stalno: z.record(z.string(), z.string().max(300)).default({}).describe("Polja koja su u svim redcima ista"),
  oblikDatuma: z.enum(["DD.MM.GGGG", "GGGG-MM-DD", "DD/MM/GGGG", "MM/DD/GGGG", "GGGGMMDD", "DD.MM.GG"]).default("DD.MM.GGGG"),
  decimalniZnak: z.enum([",", "."]).default(","),
  grupiraj: z.array(stupac).max(5).optional().describe("Stupci čije iste vrijednosti čine jednu temeljnicu, na primjer broj i datum. Bez toga izvorniBroj i datum"),
  preskoci: z.array(uvjet).max(20).default([]).describe("Redci koji se ne prenose, na primjer zbrojevi"),
  zamijeniKonta: z.record(z.string(), z.string()).default({}).describe("Konto iz starog programa prema kontu u Aldu"),
  naDan: z.iso.date().optional().describe("Obvezno za salda"),
});
export type PravilaUvoza = z.infer<typeof pravilaUvoza>;

export interface IshodUvoza {
  redaka: number;
  preskoceno: number;
  prijedlozi: NoviPrijedlog[];
  skupine: NoviPrijedlog[];
  greske: { redak: number; poruka: string }[];
}

export const slovo = (i: number): string => (i >= 26 ? slovo(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const tekst = (c: Celija | undefined) => (c === null || c === undefined ? "" : String(c).trim());

export function primijeniPravila(listovi: List[], p: PravilaUvoza & { samoNajniza?: boolean }, dokument: { id: string }): IshodUvoza {
  const list = p.list === undefined ? listovi[0] : listovi.find((l) => l.naziv === p.list);
  if (!list) throw new Error(`Nema lista ${p.list}. Postoje: ${listovi.map((l) => l.naziv).join(", ")}`);
  const nazivi = p.zaglavlje ? (list.redovi[p.zaglavlje - 1] ?? []).map(tekst) : [];
  const mjesto = (s: string): number => {
    const isti = nazivi.flatMap((n, i) => (n === s ? [i] : []));
    if (isti.length > 1) throw new Error(`Stupac „${s}” pojavljuje se više puta. Upotrijebite slovo stupca, na primjer ${slovo(isti[0]!)}`);
    if (isti.length) return isti[0]!;
    if (/^[A-Z]{1,2}$/.test(s)) return [...s].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1;
    throw new Error(`Nema stupca „${s}”. Postoje: ${nazivi.map((n, i) => n || slovo(i)).join(", ")}`);
  };
  const polja: readonly string[] = POLJA[p.vrsta];
  for (const k of [...Object.keys(p.stupci), ...Object.keys(p.stalno)]) if (!polja.includes(k)) throw new Error(`Polje ${k} ne postoji. Moguća su: ${polja.join(", ")}`);
  const stupci = new Map(Object.entries(p.stupci).map(([k, s]) => [k, mjesto(s)]));
  const ima = (k: string) => stupci.has(k) || k in p.stalno;
  for (const k of OBVEZNO[p.vrsta]) if (!ima(k)) throw new Error(`Nedostaje polje ${k}`);
  if (p.vrsta === "salda" && !p.naDan) throw new Error("Uz salda upišite naDan");
  if ((p.vrsta === "temeljnice" && !ima("iznos") && !(ima("duguje") && ima("potrazuje"))) || (p.vrsta === "salda" && !ima("saldo") && !(ima("duguje") && ima("potrazuje"))))
    throw new Error(`Nedostaju iznosi: duguje i potrazuje, ili ${p.vrsta === "salda" ? "saldo" : "iznos sa stranom"}`);
  if (ima("iznos") && !ima("strana")) throw new Error("Uz iznos treba i strana");
  const grupa = p.grupiraj?.map(mjesto), preskoci = p.preskoci.map((u) => ({ ...u, i: mjesto(u.stupac) }));

  const poljeKonta = p.vrsta === "konta" ? "broj" : "konto", znamenke = (r: Celija[]) => { const k = stupci.has(poljeKonta) ? tekst(r[stupci.get(poljeKonta)!]) : ""; return p.zamijeniKonta[k] ?? k.replace(/[\s.]/g, ""); };
  const nadredena = new Set<string>();
  if (p.samoNajniza) for (const r of list.redovi) for (let k = znamenke(r).slice(0, -1); k; k = k.slice(0, -1)) nadredena.add(k);
  const skupine: NoviPrijedlog[] = [], greske: IshodUvoza["greske"] = [], prijedlozi: NoviPrijedlog[] = [];
  const grupe = new Map<string, { datum: string; dokumenta: Set<string>; opis: string; isprava: string; broj: string; stavke: any[]; redci: number[] }>();
  let redaka = 0, preskoceno = 0;
  const prvi = p.od ?? p.zaglavlje + 1, zadnji = Math.min(p.do ?? Infinity, list.redovi.length);

  for (let broj = prvi; broj <= zadnji; broj++) {
    const r = list.redovi[broj - 1]!;
    if (r.every((c) => tekst(c) === "")) continue;
    redaka++;
    if (preskoci.some((u) => zadovoljava(tekst(r[u.i]), u.je, u.vrijednost))) { preskoceno++; continue; }
    const polje = (k: string): Celija => (stupci.has(k) ? r[stupci.get(k)!] ?? null : p.stalno[k] ?? null);
    const t = (k: string) => tekst(polje(k));
    const datum = (k: string) => {
      const d = uDatum(polje(k), p.oblikDatuma);
      if (d === null) throw new Error(`Datum „${t(k)}” nije u obliku ${p.oblikDatuma}`);
      return d;
    };
    const iznos = (k: string) => {
      const c = uCente(polje(k), p.decimalniZnak);
      if (c === null) throw new Error(`Iznos „${t(k)}” se ne može pročitati`);
      return c;
    };
    const konto = () => {
      const k = p.zamijeniKonta[t("konto")] ?? t("konto").replace(/[\s.]/g, "");
      if (!/^\d{3,8}$/.test(k)) throw new Error(`Konto „${t("konto")}” mora imati od 3 do 8 znamenki`);
      return k;
    };
    const skupina = p.samoNajniza && /^\d+$/.test(znamenke(r)) && (znamenke(r).length < 3 || nadredena.has(znamenke(r)));
    const mjestoIzvora = { dokumentId: dokument.id, izvor: `redak ${broj}` };
    try {
      if (p.vrsta === "konta") {
        const b = znamenke(r);
        if (skupina) { skupine.push({ vrsta: "konto", podaci: { broj: b, naziv: t("naziv") || b }, ...mjestoIzvora }); continue; }
        if (!/^\d{3,8}$/.test(b)) throw new Error(`Konto „${t("broj")}” mora imati od 3 do 8 znamenki`);
        prijedlozi.push({ vrsta: "konto", podaci: { broj: b, naziv: t("naziv") || b }, ...mjestoIzvora });
      } else if (p.vrsta === "partneri") {
        const podaci: any = {};
        for (const k of POLJA.partneri) if (t(k)) podaci[k] = t(k);
        if (!podaci.oznaka || !podaci.naziv) throw new Error("Partner mora imati oznaku i naziv");
        if (podaci.oib && !/^\d{11}$/.test(podaci.oib)) throw new Error(`OIB „${podaci.oib}” nema 11 znamenki`);
        if (podaci.drzava && !/^[A-Z]{2}$/.test(podaci.drzava)) throw new Error(`Država „${podaci.drzava}” mora biti oznaka od dva slova`);
        prijedlozi.push({ vrsta: "partner", podaci, ...mjestoIzvora });
      } else if (p.vrsta === "salda") {
        const saldo = ima("saldo") ? iznos("saldo") : iznos("duguje") - iznos("potrazuje");
        if (skupina) { skupine.push({ vrsta: "saldo", podaci: { naDan: p.naDan!, konto: znamenke(r), saldo }, ...mjestoIzvora }); continue; }
        prijedlozi.push({ vrsta: "saldo", podaci: { naDan: p.naDan!, konto: konto(), saldo }, ...mjestoIzvora });
      } else {
        let duguje = 0, potrazuje = 0;
        if (ima("iznos")) {
          const s = t("strana").toUpperCase()[0];
          if (s !== "D" && s !== "P") throw new Error(`Strana „${t("strana")}” mora počinjati s D ili P`);
          if (s === "D") duguje = iznos("iznos"); else potrazuje = iznos("iznos");
        } else [duguje, potrazuje] = [iznos("duguje"), iznos("potrazuje")];
        if (!duguje && !potrazuje) { preskoceno++; continue; }
        const d = datum("datum"), kljuc = grupa ? grupa.map((i) => tekst(r[i])).join("|") : `${t("izvorniBroj")}|${d}`;
        let g = grupe.get(kljuc);
        if (!g) grupe.set(kljuc, (g = { datum: d, dokumenta: new Set(), opis: "", isprava: "", broj: t("izvorniBroj"), stavke: [], redci: [] }));
        if (g.datum !== d) throw new Error(`Ista temeljnica ima datume ${g.datum} i ${d}. Dodajte datum u grupiraj`);
        if (t("datumDokumenta")) g.dokumenta.add(datum("datumDokumenta"));
        g.opis ||= t("opis");
        g.isprava ||= t("isprava");
        g.redci.push(broj);
        const osnova = {
          konto: konto(), partner: t("partner") || undefined, veza: t("veza") || undefined, razlog: t("opis") || undefined,
          datumRacuna: t("datumRacuna") ? datum("datumRacuna") : undefined, dospijece: t("dospijece") ? datum("dospijece") : undefined,
        };
        if (duguje) g.stavke.push({ ...osnova, duguje });
        if (potrazuje) g.stavke.push({ ...osnova, potrazuje });
      }
    } catch (e) {
      greske.push({ redak: broj, poruka: (e as Error).message });
    }
  }
  for (const g of grupe.values())
    prijedlozi.push({
      vrsta: "temeljnica", dokumentId: dokument.id, izvor: g.redci.length > 1 ? `redci ${g.redci[0]} do ${g.redci.at(-1)}` : `redak ${g.redci[0]}`,
      podaci: { datum: g.datum, datumDokumenta: g.dokumenta.size === 1 ? [...g.dokumenta][0] : undefined, opis: g.opis || `Temeljnica ${g.broj}`.trim(), isprava: g.isprava || g.broj || "bez broja", izvorniBroj: g.broj || undefined, stavke: g.stavke },
    });
  return { redaka, preskoceno, prijedlozi: prijedlozi as NoviPrijedlog[], skupine, greske };
}

function zadovoljava(t: string, je: z.infer<typeof uvjet>["je"], v: string): boolean {
  switch (je) {
    case "prazno": return t === "";
    case "zbroj": return !/\d/.test(t) || /^\p{L}{3}/u.test(t);
    case "jednako": return t === v;
    case "sadrzi": return t.toLowerCase().includes(v.toLowerCase());
    case "pocinje": return t.toLowerCase().startsWith(v.toLowerCase());
  }
}

export function uDatum(c: Celija, oblik: PravilaUvoza["oblikDatuma"]): string | null {
  const t = tekst(c);
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(t);
  if (!m) {
    const b = t.match(/\d+/g) ?? [];
    if (oblik === "GGGGMMDD") m = /^(\d{4})(\d{2})(\d{2})$/.exec(t);
    else if (b.length >= 3) {
      const [x, y, g] = b as [string, string, string];
      const [d, mj] = oblik === "MM/DD/GGGG" ? [y, x] : [x, y];
      const godina = oblik === "DD.MM.GG" ? `20${g.padStart(2, "0")}` : g;
      if (oblik !== "GGGG-MM-DD") m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(`${godina}-${mj.padStart(2, "0")}-${d.padStart(2, "0")}`);
    }
  }
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`, d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

function uCente(c: Celija, znak: "," | "."): number | null {
  if (typeof c === "number") {
    const s = Math.round(c * 100);
    return Number.isSafeInteger(s) && Math.abs(c * 100 - s) < 1e-4 ? s || 0 : null;
  }
  let t = tekst(c).replace(/[\s\u00a0€]|EUR|HRK|kn/g, "").replace(/^[−–]/, "-");
  if (!t) return 0;
  if (/^\(.*\)$/.test(t)) t = `-${t.slice(1, -1)}`;
  if (/-$/.test(t)) t = `-${t.slice(0, -1)}`;
  const tisuce = znak === "," ? "\\." : ",", dec = znak === "," ? "," : "\\.";
  const m = new RegExp(`^(-?)(\\d{1,3}(?:${tisuce}\\d{3})+|\\d*)(?:${dec}(\\d*))?$`).exec(t);
  if (!m || (!m[2] && !m[3]) || /[1-9]/.test((m[3] ?? "").slice(2))) return null;
  const s = Number((m[2] || "0").replace(/[.,]/g, "") + (m[3] ?? "").slice(0, 2).padEnd(2, "0"));
  return Number.isSafeInteger(s) ? (m[1] && s ? -s : s) : null;
}
