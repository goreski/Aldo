import type { Centi, Konto } from "../../../knjige.ts";
import type { Kontrola, PlanStavka, PlanTemeljnica, PlanUvoza } from "../../prijenos.ts";
import type { IposGodina, IposPodaci, Saldakonti } from "./izvor.ts";
import type { Zapis } from "../../nexusdb.ts";
import { centi, n, t } from "./polja.ts";
import { RASPORED_IPOS } from "./raspored.ts";
import { pripremiPopratno } from "./popratno.ts";

const POCETNO_STANJE = 1;
const UPLATA = 3;
const TIP_KUPAC = 1;
const TIP_DOBAVLJAC = 2;

const sifra = (z: Zapis, polje: string) => (n(z, polje) ? String(n(z, polje)) : undefined);
const imaDijeloveCenta = (iznos: number) => Math.abs(iznos * 100 - Math.round(iznos * 100)) > 1e-4;
const zbroj = (x: number[]) => x.reduce((a, b) => a + b, 0);
const saldo = (z: Zapis) => n(z, "Duguje") - n(z, "Potrazuje");

function grupiraj<T>(x: T[], kljuc: (x: T) => string | number): Map<string | number, T[]> {
  const m = new Map<string | number, T[]>();
  for (const e of x) {
    const k = kljuc(e), g = m.get(k);
    if (g) g.push(e);
    else m.set(k, [e]);
  }
  return m;
}

export function pripremiUvoz(ipos: IposPodaci): PlanUvoza {
  const napomene: string[] = [];
  const temeljnice: PlanTemeljnica[] = [];
  const kontrole: Kontrola[] = [];
  const racuni = new Racuni();
  const stanje = new Map<string, { saldo: number; odstupanje: Centi }>();
  const saCentima = ipos.godine.every((g) => !g.stavke.some((s) => imaDijeloveCenta(n(s, "Duguje")) || imaDijeloveCenta(n(s, "Potrazuje"))));
  if (!saCentima) napomene.push("iPOS ima iznose s više od dvije decimale. Zaokruženi su na cent, pa salda mogu odstupati za najviše jedan cent po stavci.");

  for (const [i, g] of ipos.godine.entries()) {
    const prva = i === 0;
    const stavke = grupiraj(g.stavke, (s) => n(s, "Knjizenje"));
    const glave = [...g.temeljnice].sort((a, b) => datum(a).localeCompare(datum(b)) || n(a, "Knjizenje") - n(b, "Knjizenje"));
    const poznate = new Set(glave.map((x) => n(x, "Knjizenje")));
    if ([...stavke.keys()].some((k) => !poznate.has(k as number))) throw new Error(`Godina ${g.godina}.: postoje stavke bez temeljnice`);

    const pocetne = glave.filter((x) => n(x, "Dokument") === POCETNO_STANJE);
    if (!prva) {
      const pocetno = pocetne.flatMap((x) => stavke.get(n(x, "Knjizenje")) ?? []);
      if (pocetno.length) usporediPocetno(g.godina, pocetno, stanje);
      else if (g.stavke.length) napomene.push(`Godina ${g.godina}. u iPOS-u nema početno stanje. Uzeto je završno stanje godine prije.`);
    }

    const knjige = [new Knjiga(g, "kupci", racuni, prva, napomene), new Knjiga(g, "dobavljaci", racuni, prva, napomene)];
    for (const glava of prva ? glave : glave.filter((x) => !pocetne.includes(x))) {
      const izvorne = [...(stavke.get(n(glava, "Knjizenje")) ?? [])].sort((a, b) => n(a, "Redbr") - n(b, "Redbr"));
      for (const s of izvorne) {
        const x = stanje.get(t(s, "Konto")) ?? { saldo: 0, odstupanje: 0 };
        stanje.set(t(s, "Konto"), { saldo: x.saldo + saldo(s), odstupanje: x.odstupanje + (saCentima ? 0 : 1) });
      }
      const vrsta = n(glava, "Dokument"), broj = `${n(glava, "Broj")}/${g.godina}`;
      const naziv = ipos.vrste.get(vrsta) || `Vrsta ${vrsta}`;
      const oznaka = `${naziv} ${broj}`;
      if (!datum(glava).startsWith(`${g.godina}-`)) throw new Error(`${oznaka}: datum nije u godini ${g.godina}.`);
      const nove = uravnotezi(oznaka, raspisi(glava, izvorne, knjige));
      if (nove.length) temeljnice.push({ datum: datum(glava), opis: t(glava, "OpisKnj") || oznaka, isprava: oznaka, vrstaIsprave: naziv, broj: `${vrsta}-${broj}`, stavke: nove });
      else napomene.push(`${oznaka} nema iznosa i nije prenesena.`);
    }
    for (const k of knjige) k.zavrsi();

    const imaPocetno = prva || pocetne.some((x) => stavke.has(n(x, "Knjizenje")));
    const salda = new Map([...stanje].map(([k, x]) => [k, {
      saldo: centi(imaPocetno ? zbroj(g.stavke.filter((s) => t(s, "Konto") === k).map(saldo)) : x.saldo), odstupanje: x.odstupanje,
    }]));
    const otvoreno = new Map(knjige.flatMap((k) => [...k.otvoreno()]));
    const izostali = [...(kontrole.at(-1)?.otvoreno ?? [])].filter(([id, iznos]) => iznos && !otvoreno.has(id));
    if (izostali.length) napomene.push(`${izostali.length} računa otvorenih na kraju ${g.godina - 1}. nije preneseno u ${g.godina}. u iPOS-u. U Aldu ostaju otvoreni.`);
    kontrole.push({ naDan: `${g.godina}-12-31`, salda, otvoreno });
  }

  const partneri = new Set<string>(temeljnice.flatMap((x) => x.stavke.flatMap((s) => s.partner ?? [])));
  const konta = pripremiKonta(ipos.konta, temeljnice);
  return { program: "iPOS", konta, skupine: ipos.konta.map((k) => ({ broj: t(k, "Konto"), naziv: t(k, "Naziv") })).filter((k) => /^\d{1,3}$/.test(k.broj) && k.naziv && !konta.some((x) => x.broj === k.broj)), raspored: RASPORED_IPOS, ...pripremiPopratno(ipos, konta, napomene), partneri: pripremiPartnere(ipos.partneri, partneri, napomene), temeljnice, kontrole, napomene };
}

const datum = (glava: Zapis) => t(glava, "Datum") || t(glava, "DatumKnj");

function usporediPocetno(godina: number, pocetno: Zapis[], stanje: Map<string, { saldo: number; odstupanje: Centi }>): void {
  const poKontu = new Map([...grupiraj(pocetno, (s) => t(s, "Konto"))].map(([k, s]) => [String(k), zbroj(s.map(saldo))]));
  const razlike = [...new Set([...poKontu.keys(), ...stanje.keys()])]
    .filter((k) => Math.abs(centi(poKontu.get(k) ?? 0) - centi(stanje.get(k)?.saldo ?? 0)) > (stanje.get(k)?.odstupanje ?? 0)).sort();
  if (razlike.length)
    throw new Error(`Početno stanje ${godina}. nije jednako završnom stanju godine prije. Konta: ${razlike.join(", ")}. Ispravite prijenos stanja u iPOS-u pa ponovite uvoz.`);
}

function raspisi(glava: Zapis, izvorne: Zapis[], knjige: Knjiga[]): PlanStavka[] {
  const zamjene = new Map<string, PlanStavka[]>();
  for (const k of knjige) for (const [konto, s] of k.raspis(glava, izvorne)) if (!zamjene.has(konto)) zamjene.set(konto, s);
  const vec = new Set<string>();
  return izvorne.flatMap((s) => {
    const konto = t(s, "Konto");
    const zamjena = zamjene.get(konto);
    if (zamjena) {
      if (vec.has(konto)) return [];
      vec.add(konto);
      return zamjena;
    }
    const partner = sifra(s, "Kd_partner");
    const osnovne = strane(s).map((x) => ({ ...x, partner, razlog: t(s, "Opis") || undefined }));
    const knjiga = knjige.find((k) => k.tip === n(s, "Kd_tip"));
    return partner && knjiga ? osnovne.flatMap((x) => knjiga.poveziUplatu(glava, x)) : osnovne;
  });
}

function strane(s: Zapis): PlanStavka[] {
  const konto = t(s, "Konto");
  return (["duguje", "potrazuje"] as const)
    .map((strana) => ({ konto, strana, iznos: centi(n(s, strana === "duguje" ? "Duguje" : "Potrazuje")) }))
    .filter((x) => x.iznos !== 0);
}

function uravnotezi(oznaka: string, stavke: PlanStavka[]): PlanStavka[] {
  const razlika = zbroj(stavke.map((s) => (s.strana === "duguje" ? s.iznos : -s.iznos)));
  if (!razlika) return stavke;
  if (Math.abs(razlika) > stavke.length) throw new Error(`${oznaka} nije u ravnoteži`);
  const najveca = stavke.reduce((a, b) => (Math.abs(b.iznos) > Math.abs(a.iznos) ? b : a));
  return stavke.map((s) => (s === najveca ? { ...s, iznos: s.iznos + (s.strana === "duguje" ? -razlika : razlika) } : s));
}

class Racuni {
  readonly #oznake = new Map<string, string>();
  readonly #zauzete = new Set<string>();

  poznat(racun: string): string | undefined {
    return this.#oznake.get(racun);
  }

  dodaj(racun: string, partner: number, zeljena: string, rezervna: string): void {
    if (this.#oznake.has(racun)) return;
    let oznaka = zeljena || rezervna;
    if (this.#zauzete.has(`${partner}|${oznaka}`)) oznaka = `${oznaka} (iPOS ${rezervna})`;
    this.#oznake.set(racun, oznaka);
    this.#zauzete.add(`${partner}|${oznaka}`);
  }
}

class Knjiga {
  readonly tip: number;
  readonly #vrsta: "kupci" | "dobavljaci";
  readonly #godina: number;
  readonly #sk: Saldakonti;
  readonly #racuni: Racuni;
  readonly #napomene: string[];
  readonly #raspis = new Map<string, Map<string, { dokument: Zapis; stavka: Zapis }[]>>();
  readonly #preneseni: { konto: string; dokumenti: Zapis[] } | null;
  readonly #uplate: Set<Zapis>;
  readonly #zatvaranja: Map<string | number, Zapis[]>;
  readonly #poKnjizenju: Map<number, Zapis>;

  constructor(g: IposGodina, vrsta: "kupci" | "dobavljaci", racuni: Racuni, prva: boolean, napomene: string[]) {
    this.#vrsta = vrsta;
    this.tip = vrsta === "kupci" ? TIP_KUPAC : TIP_DOBAVLJAC;
    this.#godina = g.godina;
    this.#sk = g[vrsta];
    this.#racuni = racuni;
    this.#napomene = napomene;
    this.#zatvaranja = grupiraj(this.#sk.zatvaranja, (z) => n(z, "KnjizenjePl"));
    this.#poKnjizenju = new Map(this.#sk.dokumenti.map((d) => [n(d, "Knjizenje"), d]));

    const glave = new Map(g.temeljnice.map((x) => [n(x, "Knjizenje"), kljuc(n(x, "Dokument"), n(x, "Broj"))]));
    const uGlavnoj = new Set(glave.values());
    const stavkeGk = grupiraj(g.stavke, (s) => glave.get(n(s, "Knjizenje")) ?? "");
    const stavkeSk = grupiraj(this.#sk.stavke, (s) => n(s, "Knjizenje"));
    const parovi = this.#sk.dokumenti.flatMap((dokument) => {
      const stavka = [...(stavkeSk.get(n(dokument, "Knjizenje")) ?? [])].sort((a, b) => n(a, "Redbr") - n(b, "Redbr"))
        .find((s) => Math.abs(Math.abs(saldo(s)) - Math.abs(n(dokument, "Iznos"))) < 0.005);
      return stavka ? [{ dokument, stavka }] : [];
    });

    for (const [kljucTem, grupa] of grupiraj(parovi, (x) => kljuc(n(x.stavka, "DokumTem"), n(x.stavka, "BrojTemeljnice")))) {
      if (!uGlavnoj.has(String(kljucTem))) continue;
      const poKontu = new Map<string, { dokument: Zapis; stavka: Zapis }[]>();
      for (const [konto, p] of grupiraj(grupa, (x) => t(x.stavka, "Konto"))) {
        const uGk = (stavkeGk.get(kljucTem) ?? []).filter((s) => t(s, "Konto") === konto);
        if ((["Duguje", "Potrazuje"] as const).every((f) => Math.abs(zbroj(uGk.map((s) => n(s, f))) - zbroj(p.map((x) => n(x.stavka, f)))) < 0.005))
          poKontu.set(String(konto), p);
      }
      this.#raspis.set(String(kljucTem), poKontu);
    }
    const raspisani = new Set([...this.#raspis.values()].flatMap((m) => [...m.values()].flat().map((x) => x.dokument)));

    const ostali = this.#sk.dokumenti.filter((d) => !jeUplata(d) && !raspisani.has(d));
    this.#preneseni = prva ? this.#nadjiPrenesene(ostali, g, stavkeGk.get(kljuc(POCETNO_STANJE, 1)) ?? []) : null;
    for (const d of [...raspisani, ...(this.#preneseni?.dokumenti ?? [])])
      if (!jeUplata(d)) racuni.dodaj(this.#racun(d), n(d, "Partner"), brojRacuna(d), `${n(d, "Dokument")}-${n(d, "Broj")}/${n(d, "Godina")}`);

    const nepovezani = ostali.filter((d) => !this.#oznaka(d)).length;
    if (nepovezani) this.#napomene.push(`${this.#naslov()} ${this.#godina}.: ${nepovezani} dokumenata nije povezano s glavnom knjigom, pa nisu preneseni kao računi.`);
    this.#uplate = new Set(this.#sk.dokumenti.filter((d) => jeUplata(d) && !raspisani.has(d)));
  }

  raspis(glava: Zapis, izvorne: Zapis[]): Map<string, PlanStavka[]> {
    const r = new Map<string, PlanStavka[]>();
    for (const [konto, parovi] of this.#raspis.get(kljuc(n(glava, "Dokument"), n(glava, "Broj"))) ?? [])
      r.set(konto, parovi.flatMap(({ dokument, stavka }) =>
        strane(stavka).flatMap((x) => {
          const s = { ...x, partner: sifra(dokument, "Partner"), razlog: t(dokument, "OpisKnj") || undefined };
          return jeUplata(dokument) ? this.#podijeli(dokument, s) : [{ ...s, ...this.#podaciRacuna(dokument) }];
        })));
    if (this.#preneseni && n(glava, "Dokument") === POCETNO_STANJE && izvorne.some((s) => t(s, "Konto") === this.#preneseni!.konto))
      r.set(this.#preneseni.konto, this.#preneseni.dokumenti.flatMap((d) => {
        const iznos = centi(n(d, "Iznos"));
        const strana = this.tip === TIP_KUPAC ? "duguje" as const : "potrazuje" as const;
        return iznos ? [{ konto: this.#preneseni!.konto, strana, iznos, partner: sifra(d, "Partner"), razlog: t(d, "OpisKnj") || undefined, ...this.#podaciRacuna(d) }] : [];
      }));
    return r;
  }

  poveziUplatu(glava: Zapis, s: PlanStavka): PlanStavka[] {
    const iste = [...this.#uplate].filter((u) => sifra(u, "Partner") === s.partner && Math.abs(centi(n(u, "Iznos"))) === Math.abs(s.iznos));
    const izvod = iste.filter((u) => n(u, "NacinPlacanja") === n(glava, "Dokument") && n(u, "BrojIzvoda") === n(glava, "Broj"));
    const uplata = izvod.find((u) => datum(u) === datum(glava)) ?? izvod[0] ?? iste.find((u) => datum(u) === datum(glava));
    if (!uplata) return [s];
    this.#uplate.delete(uplata);
    return this.#podijeli(uplata, s);
  }

  zavrsi(): void {
    if (this.#uplate.size) this.#napomene.push(`${this.#naslov()} ${this.#godina}.: ${this.#uplate.size} uplata nema odgovarajuću stavku u glavnoj knjizi, pa nisu povezane s računima.`);
  }

  otvoreno(): Map<string, Centi> {
    const zatvoreno = grupiraj(this.#sk.zatvaranja, (z) => n(z, "KnjizenjeRn"));
    const predznak = this.tip === TIP_KUPAC ? 1 : -1;
    return new Map(this.#sk.dokumenti.flatMap((d) => {
      const veza = jeUplata(d) ? undefined : this.#oznaka(d);
      if (!veza) return [];
      const zatvaranja = (zatvoreno.get(n(d, "Knjizenje")) ?? []).filter((z) => !this.#uplate.has(this.#poKnjizenju.get(n(z, "KnjizenjePl"))!));
      return [[`${n(d, "Partner")}|${veza}`, predznak * (centi(n(d, "Iznos")) - zbroj(zatvaranja.map((z) => centi(n(z, "Iznos")))))] as const];
    }));
  }

  #podijeli(uplata: Zapis, s: PlanStavka): PlanStavka[] {
    const dijelovi = (this.#zatvaranja.get(n(uplata, "Knjizenje")) ?? []).flatMap((z) => {
      const racun = this.#poKnjizenju.get(n(z, "KnjizenjeRn"));
      const veza = racun && this.#oznaka(racun);
      const iznos = Math.sign(s.iznos) * centi(n(z, "Iznos"));
      return veza && iznos ? [{ ...s, veza, iznos }] : [];
    });
    const ostatak = s.iznos - zbroj(dijelovi.map((d) => d.iznos));
    return ostatak ? [...dijelovi, { ...s, iznos: ostatak }] : dijelovi;
  }

  #nadjiPrenesene(ostali: Zapis[], g: IposGodina, pocetno: Zapis[]): { konto: string; dokumenti: Zapis[] } | null {
    const dokumenti = ostali.filter((d) => datum(d) < `${g.godina}-01-01`);
    if (!dokumenti.length) return null;
    const iznos = (this.tip === TIP_KUPAC ? 1 : -1) * zbroj(dokumenti.map((d) => n(d, "Iznos")));
    const konta = pocetno.filter((s) => Math.abs(saldo(s) - iznos) < 0.005);
    return konta.length === 1 ? { konto: t(konta[0]!, "Konto"), dokumenti } : null;
  }

  #racun(d: Zapis): string {
    return `${this.#vrsta}|${n(d, "Partner")}|${n(d, "Dokument")}|${n(d, "Godina")}|${n(d, "Broj")}`;
  }

  #oznaka(d: Zapis): string | undefined {
    return n(d, "Partner") ? this.#racuni.poznat(this.#racun(d)) : undefined;
  }

  #podaciRacuna(d: Zapis): Pick<PlanStavka, "veza" | "datumRacuna" | "dospijece"> {
    return { veza: this.#oznaka(d), datumRacuna: datum(d) || undefined, dospijece: t(d, "DatumDosp") || undefined };
  }

  #naslov(): string {
    return this.#vrsta === "kupci" ? "Kupci" : "Dobavljači";
  }
}

const kljuc = (dokument: number, broj: number) => `${dokument}|${broj}`;
const jeUplata = (d: Zapis) => n(d, "Dokument") === UPLATA;
const brojRacuna = (d: Zapis) => t(d, "FiskalBroj") || t(d, "BrojOdDob");

function pripremiKonta(konta: Zapis[], temeljnice: PlanTemeljnica[]): Konto[] {
  const koristena = new Set(temeljnice.flatMap((x) => x.stavke.map((s) => s.konto)));
  const r = konta.filter((k) => t(k, "Sintetika_analitika") === "A" || koristena.has(t(k, "Konto"))).map((k) => ({ broj: t(k, "Konto"), naziv: t(k, "Naziv") }));
  const poznata = new Set(r.map((k) => k.broj));
  const nedostaju = [...koristena].filter((k) => !poznata.has(k));
  if (nedostaju.length) throw new Error(`Knjiži se na konta kojih nema u kontnom planu: ${nedostaju.join(", ")}`);
  const neispravna = [...koristena].filter((k) => !/^\d{3,8}$/.test(k));
  if (neispravna.length) throw new Error(`Konto mora imati od 3 do 8 znamenki: ${neispravna.join(", ")}`);
  return r.filter((k) => /^\d{3,8}$/.test(k.broj));
}

function pripremiPartnere(partneri: Zapis[], koristeni: Set<string>, napomene: string[]): PlanUvoza["partneri"] {
  const poSifri = new Map(partneri.map((p) => [sifra(p, "Sifra"), p]));
  return [...koristeni].sort((a, b) => Number(a) - Number(b)).map((oznaka) => {
    const p = poSifri.get(oznaka);
    if (!p) napomene.push(`Partner ${oznaka} ne postoji u iPOS-ovu popisu partnera.`);
    const naziv = (p && t(p, "Naziv")) || `Partner ${oznaka}`;
    const oib = p ? t(p, "OIB") : "";
    const ispravan = /^\d{11}$/.test(oib);
    if (oib && !ispravan) napomene.push(`Partner ${oznaka}: OIB nema 11 znamenki i nije prenesen.`);
    return { oznaka, naziv, oib: ispravan ? oib : undefined, straniPorezniBroj: (p && t(p, "VAT")) || undefined };
  });
}
