import { XMLParser } from "fast-xml-parser";
import { ispisi, procitaj, procitajEur } from "../../iznos.ts";
import type { Centi } from "../../knjige.ts";
import { type Datoteka, type ElementPlace, type IzvorPlace, type Procitano, razlika, type VanjskiObracun } from "../../vanjskePlace.ts";
import { type Celija, type List, Necitljivo, procitajTablicu } from "../tablica.ts";

type Zbirno = Pick<VanjskiObracun, "bruto" | "doprinosiIz" | "doprinosiNa" | "porez" | "neto" | "neoporezivo" | "zaIsplatu"> & { obustave: Centi; poslodavac?: Centi };
type Skupina = "bruto" | "neoporezivo" | "ostalo";

const uredi = (x: Celija | undefined) => String(x ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").replace(/[: ]+$/, "").trim();

const REDOVI: Record<keyof Zbirno, RegExp> = {
  bruto: /^bruto placa/, doprinosiIz: /^doprinosi iz place/, doprinosiNa: /^doprinosi na placu/, porez: /^porez (na dohodak|i prirez)/, neto: /^neto placa/,
  neoporezivo: /^neoporezive naknade/, obustave: /^obustave/, zaIsplatu: /^iznos za isplatu$/, poslodavac: /^iznos za isplatu - poslodavac/,
};
const OBVEZNI = ["bruto", "doprinosiIz", "doprinosiNa", "porez", "neto", "zaIsplatu"] as const;
const SKUPINE: [RegExp, Skupina][] = [
  [/^(1 ?- ?)?bruto( placa)?$/, "bruto"], [/^(2 ?- ?)?neoporeziv/, "neoporezivo"], [/^(3 ?- ?)?doprinosi/, "ostalo"], [/^(4 ?- ?)?porez/, "ostalo"], [/^(5 ?- ?)?obustave/, "ostalo"], [/^(6 ?- ?)?(olaksice|osobni odbici)/, "ostalo"],
];

function uCente(x: Celija | undefined): Centi | null {
  if (typeof x === "number") return Math.round(x * 100);
  const t = (x ?? "").replace(/\s*(EUR|€)$/i, "").trim();
  if (!/\d/.test(t)) return null;
  const c = procitaj(t, 2, true);
  if (c !== null) return c;
  const s = procitajEur(t.replace(/^-/, ""));
  return s === null ? null : t.startsWith("-") ? -s : s;
}

function sintetika(redovi: Celija[][]): Zbirno | null {
  let ponovljen = false;
  const nadeno = new Map<keyof Zbirno, Centi>(), dodaj = (k: keyof Zbirno, c: Centi | null) => {
    if (c === null) return;
    ponovljen ||= nadeno.has(k);
    nadeno.set(k, c);
  };
  const polje = (x: Celija | undefined) => (Object.keys(REDOVI) as (keyof Zbirno)[]).find((k) => REDOVI[k].test(uredi(x)));
  const zaglavlje = redovi.findIndex((r) => new Set(r.map(polje).filter(Boolean)).size >= OBVEZNI.length);
  if (zaglavlje >= 0) {
    const polja = redovi[zaglavlje]!.map(polje);
    for (const r of redovi.slice(zaglavlje + 1)) polja.forEach((k, i) => k && dodaj(k, uCente(r[i])));
  } else for (const r of redovi) {
    const i = r.findIndex((x) => polje(x));
    if (i >= 0) dodaj(polje(r[i])!, r.slice(i + 1).map(uCente).findLast((c) => c !== null) ?? null);
  }
  if (!OBVEZNI.every((k) => nadeno.has(k))) return null;
  if (ponovljen) throw new Necitljivo("U datoteci je više rekapitulacija. U COP-u je preuzmite za cijelu instituciju i jedan obračun");
  return { neoporezivo: 0, obustave: 0, ...(Object.fromEntries(nadeno) as Omit<Zbirno, "neoporezivo" | "obustave">) };
}

function analitika(redovi: Celija[][]): { skupina: Skupina | null; element: ElementPlace }[] {
  const nadeno: { skupina: Skupina | null; element: ElementPlace }[] = [], skupinaOd = (x: Celija) => SKUPINE.find(([r]) => r.test(uredi(x)))?.[1];
  let naslov: Skupina | null = null, stupac = -1;
  for (const r of redovi) {
    const puna = r.filter((x) => x !== null), iznos = r.findIndex((x) => uredi(x) === "iznos");
    if (iznos >= 0) { stupac = iznos; continue; }
    if (puna.length === 1 && skupinaOd(puna[0]!)) { naslov = skupinaOd(puna[0]!)!; continue; }
    let element: Omit<ElementPlace, "iznos"> | undefined, kraj = 0;
    for (const [i, x] of r.entries()) {
      const zajedno = /^(\d{3,5})\s*[-–]\s*(\D.*)$/.exec(String(x ?? "").trim()), sljedeca = r[i + 1];
      if (zajedno) element = { sifra: zajedno[1]!, naziv: zajedno[2]!.trim() };
      else if (/^\d{3,5}$/.test(String(x ?? "")) && typeof sljedeca === "string" && /\p{L}/u.test(sljedeca)) element = { sifra: String(x), naziv: sljedeca.trim() };
      if (element) { kraj = zajedno ? i : i + 1; break; }
    }
    if (!element) continue;
    const c = stupac > kraj ? uCente(r[stupac]) : r.slice(kraj + 1).map(uCente).findLast((y) => y !== null) ?? null;
    if (c === null) continue;
    const uRetku = r.flatMap((x, i) => (i === kraj || x === null ? [] : skupinaOd(x) ?? []))[0];
    nadeno.push({ skupina: uRetku ?? naslov, element: { ...element, iznos: c } });
  }
  return nadeno;
}

interface Izvjesce { oib: string; datum: string; vrsta: string; mjesec: string | null; zbirno: Omit<Zbirno, "obustave" | "poslodavac">; drugih: number }

function joppd(sadrzaj: Uint8Array): Izvjesce {
  let o: any;
  try {
    o = new XMLParser({ removeNSPrefix: true, parseTagValue: false, isArray: (n, put) => n === "P" && String(put).endsWith("Primatelji.P") }).parse(new TextDecoder().decode(sadrzaj)).ObrazacJOPPD;
  } catch (e) {
    throw new Necitljivo("Datoteka nije ispravan XML", { cause: e });
  }
  const a = o?.StranaA, redovi: Record<string, string>[] | undefined = o?.StranaB?.Primatelji?.P;
  if (!a || !redovi?.length) throw new Necitljivo("Ovaj XML nije obrazac JOPPD iz COP-a");
  const zbroj = (r: typeof redovi, ...polja: string[]) => r.reduce((s, x) => s + polja.reduce((b, p) => {
    const t = String(x[p] ?? "0").trim(), c = procitajEur(t.replace(/^-/, ""));
    if (c === null) throw new Necitljivo("JOPPD ima iznos koji se ne može pročitati");
    return b + (t.startsWith("-") ? -c : c);
  }, 0), 0);
  const radnici = redovi.filter((r) => String(r.P61).startsWith("0")), placa = radnici.find((r) => r.P61 !== "0000");
  const bruto = zbroj(radnici, "P11"), doprinosiIz = zbroj(radnici, "P121", "P122"), porez = zbroj(radnici, "P141", "P142"), neoporezivo = zbroj(radnici, "P152"), neto = bruto - doprinosiIz - porez;
  return {
    oib: String(a.PodnositeljIzvjesca?.OIB ?? ""), datum: String(a.DatumIzvjesca ?? "").slice(0, 10), vrsta: String(a.VrstaIzvjesca ?? ""), mjesec: placa?.P101?.slice(0, 7) ?? null, drugih: redovi.length - radnici.length,
    zbirno: { bruto, doprinosiIz, doprinosiNa: zbroj(radnici, "P123", "P124", "P125", "P126", "P127", "P128"), porez, neto, neoporezivo, zaIsplatu: neto + neoporezivo },
  };
}

const razdjelnik = (b: Uint8Array) => [";", "\t", "|"].find((z) => b.includes(z.charCodeAt(0))) ?? ",";

const zaglavlje = (redovi: Celija[][]) => {
  const t = redovi.slice(0, 30).flat().filter((x) => typeof x === "string").join(" "), m = /\bza (0[1-9]|1[0-2])\/(20\d\d)/.exec(t);
  return { oib: /\bOIB:?\s*(\d{11})\b/i.exec(t)?.[1], mjesec: m ? `${m[2]}-${m[1]}` : null };
};
const NAZIVI = { bruto: "bruto", doprinosiIz: "doprinosi iz plaće", doprinosiNa: "doprinosi na plaću", porez: "porez", neoporezivo: "neoporezivo" } as const;

export const cop: IzvorPlace = {
  naziv: "COP",
  vrste: ["proracunski"],
  adresa: "https://zaposleni.javnisektor.hr/",
  uputa: "U COP-u otvorite Rekapitulaciju obračuna plaće, pritisnite Dohvat podataka i preuzmite CSV Rekapitulacije – sintetika. Za podjelu na konta po elementima plaće dodajte i CSV Rekapitulacije – analitika, a za provjeru XML obrasca JOPPD.",

  async procitaj(datoteke: Datoteka[], klijent): Promise<Procitano> {
    const upozorenja: string[] = [], zaPrilog: Datoteka[] = [], elementi: ReturnType<typeof analitika> = [];
    let z: Zbirno | undefined, j: Izvjesce | undefined, mjesec: string | null = null;
    const samoKlijent = (oib?: string) => { if (oib && klijent.oib && oib !== klijent.oib) throw new Necitljivo(`Datoteka je za drugu ustanovu, s OIB-om ${oib}`); };
    for (const d of datoteke) {
      if (/^(ï»¿)?\s*</.test(new TextDecoder("latin1").decode(d.sadrzaj.subarray(0, 200)))) {
        if (j) throw new Necitljivo("Dodajte samo jedan JOPPD");
        samoKlijent((j = joppd(d.sadrzaj)).oib);
        continue;
      }
      const redovi = (await procitajTablicu(d.naziv, d.sadrzaj, { razdjelnik: razdjelnik(d.sadrzaj) })).flatMap((l: List) => l.redovi), s = sintetika(redovi), a = s ? [] : analitika(redovi), o = zaglavlje(redovi);
      if (!s && !a.length) throw new Necitljivo(`U datoteci ${d.naziv} nije prepoznata rekapitulacija iz COP-a`);
      if (s && z) throw new Necitljivo("Dodajte samo jednu sintetičku rekapitulaciju");
      samoKlijent(o.oib);
      if (o.mjesec && mjesec && o.mjesec !== mjesec) throw new Necitljivo("Datoteke nisu za isti mjesec");
      mjesec ??= o.mjesec;
      if (s) z = s;
      elementi.push(...a);
      zaPrilog.push(d);
    }
    if (!z && !j) throw new Necitljivo("Dodajte i sintetičku rekapitulaciju. U analitici nema svih zbrojeva");
    const o: Zbirno = z ?? { ...j!.zbirno, obustave: 0 };
    if (o.bruto - o.doprinosiIz - o.porez !== o.neto) throw new Necitljivo(`Zbrojevi u rekapitulaciji se ne slažu: bruto bez doprinosa i poreza je ${ispisi(o.bruto - o.doprinosiIz - o.porez)}, a neto ${ispisi(o.neto)}`);
    if (o.neto + o.neoporezivo - o.obustave !== o.zaIsplatu) upozorenja.push(`Neto s naknadama i bez obustava je ${ispisi(o.neto + o.neoporezivo - o.obustave)}, a iznos za isplatu ${ispisi(o.zaIsplatu)}. Provjerite obračun u COP-u`);
    if (o.poslodavac !== undefined && o.bruto + o.doprinosiNa + o.neoporezivo !== o.poslodavac) upozorenja.push(`Ukupni trošak je ${ispisi(o.bruto + o.doprinosiNa + o.neoporezivo)}, a u COP-u ${ispisi(o.poslodavac)}. Provjerite obračun u COP-u`);
    if (!z) upozorenja.push("Bez rekapitulacije se ne vide obustave, pa cijeli neto ide na obvezu za neto plaće");
    if (j && z) {
      const razlike = (Object.keys(NAZIVI) as (keyof typeof NAZIVI)[]).filter((k) => j!.zbirno[k] !== z![k]).map((k) => razlika(NAZIVI[k], z![k], j!.zbirno[k]));
      if (razlike.length) upozorenja.push(`Rekapitulacija i JOPPD se razlikuju: ${razlike.join(", ")}`);
    }
    if (j?.vrsta === "2") upozorenja.push("JOPPD je ispravak ranijeg izvješća. Provjerite je li obračun već proknjižen");
    if (j?.drugih) upozorenja.push(`U JOPPD-u su i drugi primitci osim plaće, redaka: ${j.drugih}. Oni se ovdje ne knjiže`);
    return { obracun: { ...bezPoslodavca(o), obustave: z ? z.obustave : null, elementi: poSkupinama(elementi, o), mjesec: mjesec ?? j?.mjesec ?? null, datumIsplate: j?.datum || null, upozorenja }, zaPrilog };
  },
};

const bezPoslodavca = ({ poslodavac: _, ...o }: Zbirno) => o;

function poSkupinama(svi: ReturnType<typeof analitika>, o: Zbirno): VanjskiObracun["elementi"] {
  if (!svi.length) return null;
  const skupina = (s: Skupina, ukupno: Centi, naziv: string) => {
    const zbrojeno = new Map<string, ElementPlace>();
    for (const { skupina: x, element: e } of svi) if (x === s) zbrojeno.set(e.sifra, { ...e, iznos: e.iznos + (zbrojeno.get(e.sifra)?.iznos ?? 0) });
    const elementi = [...zbrojeno.values()], zbroj = elementi.reduce((a, e) => a + e.iznos, 0);
    if (zbroj !== ukupno) throw new Necitljivo(`Analitika se ne slaže sa sintetikom, ${naziv}: ${ispisi(zbroj)} i ${ispisi(ukupno)}. Preuzmite obje za isti obračun, sa svim vrstama elemenata, ili učitajte samo sintetiku`);
    return elementi;
  };
  return { bruto: skupina("bruto", o.bruto, "bruto"), neoporezivo: skupina("neoporezivo", o.neoporezivo, "neoporezive naknade") };
}
