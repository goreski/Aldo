import type { Dokument, Knjige, StanjeObrade, VrstaDokumenta } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { dodajIzvod, kontoRacuna, type NoviIzvod } from "./izvodi.ts";
import type { NoviPrijedlog, PrijedlogRacuna } from "./paket.ts";
import type { Modul } from "./moduli.ts";
import { ucitajIzvodBudzeta } from "./uvoz/osobni.ts";
import { type Stopa, STOPE, type StavkaUlaznog, type VrstaPdv } from "./racuni.ts";
import { type ERacun, procitajERacun } from "./uvoz/eracun.ts";
import { procitajCamt } from "./uvoz/izvod.ts";
import { stranica } from "./uvoz/slika.ts";
import { Necitljivo } from "./uvoz/tablica.ts";

const pocinje = (b: Uint8Array, ...x: number[]) => x.every((y, i) => b[i] === y);

export function prepoznaj(naziv: string, b: Uint8Array): VrstaDokumenta {
  if (pocinje(b, 0x25, 0x50, 0x44, 0x46)) return "pdf";
  if (pocinje(b, 0xff, 0xd8, 0xff) || pocinje(b, 0x89, 0x50, 0x4e, 0x47) || (pocinje(b, 0x52, 0x49, 0x46, 0x46) && pocinje(b.subarray(8), 0x57, 0x45, 0x42, 0x50))) return "slika";
  const nastavak = naziv.toLowerCase().split(".").at(-1)!, pocetak = new TextDecoder("latin1").decode(b.subarray(0, 100_000));
  if (/^(ï»¿)?\s*</.test(pocetak)) return /BkToCstmrStmt/.test(pocetak) ? "izvod" : /<(\w+:)?(Invoice|CreditNote)[\s>]/.test(pocetak) ? "eracun" : "ostalo";
  return ["xlsx", "csv", "txt", "dbf"].includes(nastavak) ? "tablica" : "ostalo";
}

export interface Ishod {
  dokumentId: string;
  stanje: Dokument["stanje"];
  biljeska: string | null;
  izvodId?: string;
}
type Oznaka = { stanje: StanjeObrade; biljeska?: string; traziKonto?: boolean };
const ceka = (biljeska?: string): Oznaka => ({ stanje: "ceka", biljeska });
const pita = (biljeska: string): Oznaka => ({ stanje: "pitanje", biljeska });
const pitaKonto = (biljeska: string): Oznaka => ({ stanje: "pitanje", biljeska, traziKonto: true });
const gotovo = (biljeska: string): Oznaka => ({ stanje: "spremljen", biljeska });

export async function obradi(knjige: Knjige, korisnikId: string, u: { dokumentIds?: string[]; konto?: string; danas: string; nedostupni: Modul[] }): Promise<{ ishod: Ishod[]; paketId: string | null }> {
  const svi = await knjige.dokumenti(), zadani = u.dokumentIds && new Set(u.dokumentIds);
  if (u.konto && zadani?.size !== 1) throw new Prekrsaj("KN004", "Konto se zadaje za jedan dokument");
  if (u.konto && !(await knjige.konta()).some((k) => k.broj === u.konto)) throw new Prekrsaj("KN007", `Konto ${u.konto} ne postoji`);
  const red = svi.filter((d) => !d.paketId && !d.izvodId && (zadani ? zadani.has(d.id) || (!!u.konto && d.traziKonto) : d.stanje === "ceka")).sort((a, b) => a.kada.localeCompare(b.kada));
  if (u.konto) red.sort((a, b) => Number(zadani!.has(b.id)) - Number(zadani!.has(a.id)));
  const racuni = new Racuni(knjige, u.danas);
  for (const d of red) {
    const { sadrzaj } = (await knjige.dokument(d.id))!, konto = zadani?.has(d.id) ? u.konto : undefined;
    let o: Oznaka | null;
    try {
      o = d.vrsta === "izvod" && !u.nedostupni.includes("novac") ? await izvod(knjige, korisnikId, d.id, procitajCamt(sadrzaj), konto)
        : d.vrsta === "izvod" && !u.nedostupni.includes("budzet") ? await izvodKucanstva(knjige, korisnikId, d.id)
        : d.vrsta === "eracun" && !u.nedostupni.includes("partneri") ? await racuni.dodaj(d.id, procitajERacun(sadrzaj), konto)
        : ceka();
    } catch (e) {
      if (!(e instanceof Necitljivo || e instanceof Prekrsaj)) throw e;
      o = ceka(e.message);
    }
    if (o) await knjige.oznaciDokument(d.id, o);
  }
  const paketId = await racuni.predaj(korisnikId), obradeni = new Set(red.map((d) => d.id));
  return { ishod: (await knjige.dokumenti()).filter((d) => obradeni.has(d.id) || zadani?.has(d.id)).map((d) => ({ dokumentId: d.id, stanje: d.stanje, biljeska: d.biljeska, izvodId: d.izvodId ?? undefined })), paketId };
}

async function izvod(knjige: Knjige, korisnikId: string, dokumentId: string, izvodi: NoviIzvod[], zadani?: string): Promise<Oznaka | null> {
  const oznaka = (i: { iban: string; broj: string; do: string }) => `${i.iban}/${i.do.slice(0, 4)}/${i.broj}`, postoje = new Set((await knjige.izvodi()).map(oznaka));
  const novi = izvodi.filter((i) => !postoje.has(oznaka(i))).sort((a, b) => a.do.localeCompare(b.do));
  if (!novi.length) return gotovo("Izvod je već u Aldu");
  const konta = new Map<string, string>();
  for (const { iban } of novi) {
    const k = await kontoRacuna(knjige, iban) ?? (konta.size === 0 || konta.has(iban) ? zadani : undefined);
    if (!k) return pitaKonto(`Na kojem se kontu vodi račun ${iban}?`);
    konta.set(iban, k);
  }
  for (const i of novi) await dodajIzvod(knjige, korisnikId, i, { konto: konta.get(i.iban), dokumentId });
  return null;
}

async function izvodKucanstva(knjige: Knjige, korisnikId: string, dokumentId: string): Promise<Oznaka> {
  const { dodano } = await ucitajIzvodBudzeta(knjige, korisnikId, dokumentId, {});
  return gotovo(dodano ? "Izvod je u kućnom proračunu" : "Izvod je već u Aldu");
}

class Racuni {
  readonly #knjige: Knjige;
  readonly #danas: string;
  readonly #novi: NoviPrijedlog[] = [];
  readonly #partneri = new Set<string>();
  #znanje: Map<string, { konto: string; odbitakPosto: number }> | undefined;
  #upisani = new Set<string>();

  constructor(knjige: Knjige, danas: string) {
    this.#knjige = knjige;
    this.#danas = danas;
  }

  async #nauci() {
    if (this.#znanje) return this.#znanje;
    const z = (this.#znanje = new Map()), kljucevi = new Map((await this.#knjige.partneri()).map((p) => [p.id, p.oib ?? p.straniPorezniBroj ?? p.id]));
    const zapamti = (partner: string, r: { oznaka: string; datum: string; stavke: StavkaUlaznog[] }) => {
      this.#upisani.add(`${partner}/${r.datum.slice(0, 4)}/${r.oznaka}`);
      const s = r.stavke[0];
      if (s) z.set(partner, { konto: s.konto, odbitakPosto: s.odbitakPosto });
    };
    for (const r of (await this.#knjige.racuni("ulazni", { od: "0000-01-01", do: "9999-12-31" })).toReversed()) {
      if (r.storniran) continue;
      const k = kljucevi.get(r.partnerId)!;
      this.#upisani.add(`${k}/${r.datum.slice(0, 4)}/${r.oznaka}`);
      z.set(k, r.id as never);
    }
    for (const [k, v] of z) if (typeof v === "string") {
      const s = ((await this.#knjige.racun(v))!.sadrzaj.stavke as StavkaUlaznog[])[0]!;
      z.set(k, { konto: s.konto, odbitakPosto: s.odbitakPosto });
    }
    for (const p of await this.#knjige.paketi()) if (p.stanje === "predan" || p.stanje === "priprema") {
      const { prijedlozi } = (await this.#knjige.paket(p.id))!, oznake = new Map(prijedlozi.flatMap((x) => (x.vrsta === "partner" ? [[x.podaci.oznaka, x.podaci.oib ?? x.podaci.straniPorezniBroj ?? x.podaci.oznaka]] : [])));
      for (const x of prijedlozi) if (x.vrsta === "racun" && x.podaci.smjer === "ulazni" && !x.izostavljen) zapamti(oznake.get(x.podaci.partner) ?? kljucevi.get(x.podaci.partner) ?? x.podaci.partner, x.podaci);
    }
    return this.#znanje!;
  }

  async dodaj(dokumentId: string, r: ERacun, zadani?: string): Promise<Oznaka | null> {
    const postavke = await this.#knjige.postavke();
    if (!postavke) return ceka("Prvo ispunite podatke tvrtke, pa dokument vratite na obradu");
    if (r.izdavatelj.oib === postavke.oib) return pita("Ovaj je račun izdala vaša tvrtka. Što treba napraviti s njim?");
    if (r.primatelj.oib && r.primatelj.oib !== postavke.oib) return pita(`Račun glasi na drugog kupca: ${r.primatelj.naziv}, OIB ${r.primatelj.oib}. Što treba napraviti s njim?`);
    if (r.valuta !== "EUR") return ceka(`Račun je u valuti ${r.valuta}`);
    const kljuc = r.izdavatelj.oib ?? r.izdavatelj.porezniBroj;
    if (!kljuc || !r.izdavatelj.naziv) return ceka("Na računu nema OIB-a ni PDV broja dobavljača");
    const partneri = await this.#knjige.partneri(), partner = partneri.find((p) => p.oib === kljuc || p.straniPorezniBroj === kljuc), znanje = await this.#nauci();
    const upisan = `${kljuc}/${r.datum.slice(0, 4)}/${r.oznaka}`;
    if (this.#upisani.has(upisan)) return gotovo("Račun je već u Aldu");
    const p = zanje(znanje.get(kljuc), zadani, postavke.uSustavuPdv);
    if (!p) return pitaKonto(`Prvi račun dobavljača ${r.izdavatelj.naziv}: ${r.stavke.slice(0, 3).join(", ").slice(0, 200)}. Na koji konto ide?`);

    const znak = r.odobrenje ? -1 : 1, stavke: StavkaUlaznog[] = [];
    for (const x of r.porezi) {
      const pdv = vrstaPdv(x.kategorija, x.stopa, r.izdavatelj.drzava);
      if (!pdv) return ceka("Vrsta PDV-a na računu nije jasna");
      const obrnuto = pdv === "prijenos";
      stavke.push({
        opis: opis(r), konto: p.konto, osnovica: znak * x.osnovica, pdv, pdvIznos: obrnuto ? 0 : znak * x.pdv, ...(obrnuto ? { stopa: 25 as Stopa } : {}),
        odbitakPosto: x.pdv || obrnuto ? p.odbitakPosto : 0,
      });
    }
    if (!stavke.length || stavke.reduce((a, s) => a + s.osnovica + s.pdvIznos, 0) !== znak * r.iznos) return ceka("Zbroj po stopama PDV-a ne odgovara ukupnom iznosu računa");
    let ispravlja: string | undefined;
    if (r.odobrenje || r.iznos < 0) {
      const ulazni = partner && r.ispravlja ? await this.#knjige.racuni("ulazni", { od: "0000-01-01", do: "9999-12-31" }) : [];
      ispravlja = ulazni.find((x) => x.partnerId === partner!.id && x.oznaka === r.ispravlja && !x.storniran)?.id;
      if (!ispravlja) return ceka("Ovo je odobrenje, a račun koji ispravlja nije u knjigama");
    }

    const { zakljucenoDo } = await this.#knjige.stanje(), datumKnjizenja = zakljucenoDo && r.datum <= zakljucenoDo ? this.#danas : r.datum;
    const pitanja = [
      r.predujam ? "Na računu piše da je dio već plaćen predujmom. Je li predujam proknjižen?" : "",
      stavke.some((s) => s.pdv === "prijenos") ? "Račun je s prijenosom porezne obveze. Je li stopa 25 % ispravna?" : "",
    ].filter(Boolean);
    const dospijece = r.dospijece < r.datum ? r.datum : r.dospijece;
    const podaci: PrijedlogRacuna = {
      smjer: "ulazni", partner: partner?.id ?? kljuc, oznaka: r.oznaka.slice(0, 100), datum: r.datum, datumKnjizenja, dospijece, poNaplati: r.poNaplati || undefined, ispravlja, stavke,
    };
    if (!partner && !this.#partneri.has(kljuc)) {
      this.#partneri.add(kljuc);
      const { porezniBroj, oib, naziv, adresa, postanskiBroj, mjesto, drzava, iban } = r.izdavatelj;
      this.#novi.push({ vrsta: "partner", dokumentId, podaci: {
        oznaka: kljuc, naziv: naziv.slice(0, 200), oib, straniPorezniBroj: porezniBroj, adresa: adresa?.slice(0, 200), postanskiBroj: postanskiBroj?.slice(0, 12), mjesto: mjesto?.slice(0, 100), drzava, iban,
      } });
    }
    this.#novi.push({ vrsta: "racun", dokumentId, podaci, pitanje: pitanja.join(" ") || undefined });
    this.#upisani.add(upisan);
    znanje.set(kljuc, p);
    return null;
  }

  async predaj(korisnikId: string): Promise<string | null> {
    if (!this.#novi.length) return null;
    const [g, m, d] = this.#danas.split("-").map(Number);
    const id = await this.#knjige.otvoriPaket({ naziv: `Računi dobavljača, ${d}.${m}.${g}.`, napomena: "Aldo je pročitao eRačune. Konto i odbitak pretporeza uzeti su s prethodnog računa istog dobavljača ili iz vašeg odgovora." }, korisnikId);
    await this.#knjige.dodajUPaket(id, this.#novi);
    await this.#knjige.predajPaket(id);
    return id;
  }
}

const zanje = (prije: { konto: string; odbitakPosto: number } | undefined, zadani: string | undefined, uSustavuPdv: boolean) =>
  (zadani ? { konto: zadani, odbitakPosto: uSustavuPdv ? prije?.odbitakPosto ?? 100 : 0 } : prije);
const opis = (r: ERacun) => ((r.stavke[0] ?? `Račun ${r.oznaka}`).slice(0, 400) + (r.stavke.length > 1 ? ` i još ${r.stavke.length - 1}` : ""));

function vrstaPdv(kategorija: string, stopa: number, drzava: string): VrstaPdv | undefined {
  if (kategorija === "S") return STOPE.includes(stopa as Stopa) ? (String(stopa) as VrstaPdv) : undefined;
  if (drzava !== "HR") return undefined;
  return ({ AE: "prijenos", E: "oslobodeno", Z: "nula", O: "izvan" } as Record<string, VrstaPdv>)[kategorija];
}

export async function komuPripada(vrsta: VrstaDokumenta, sadrzaj: Uint8Array, klijenti: { id: string; oib?: string; ibani: string[] }[]): Promise<string | null> {
  const jedini = (n: { id: string }[]) => (n.length === 1 ? n[0]!.id : null);
  try {
    if (vrsta === "izvod") {
      const ibani = procitajCamt(sadrzaj).map((i) => i.iban);
      return jedini(klijenti.filter((k) => ibani.every((i) => k.ibani.includes(i))));
    }
    if (vrsta === "eracun") {
      const { izdavatelj, primatelj } = procitajERacun(sadrzaj);
      return jedini(klijenti.filter((k) => k.oib && k.oib === primatelj.oib)) ?? jedini(klijenti.filter((k) => k.oib && k.oib === izdavatelj.oib));
    }
    if (vrsta === "pdf") {
      const { tekst } = await stranica("pdf", sadrzaj, 1), brojevi = new Set(tekst.replace(/HR(?=\d{11}\b)/g, "").match(/\b\d{11}\b/g)), bezRazmaka = tekst.replace(/\s/g, "");
      return jedini(klijenti.filter((k) => (k.oib && brojevi.has(k.oib)) || k.ibani.some((i) => bezRazmaka.includes(i))));
    }
  } catch (e) {
    if (!(e instanceof Necitljivo)) throw e;
  }
  return null;
}
