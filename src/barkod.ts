import { drawingSVG, pdf417 } from "bwip-js/generic";
import type { Centi, Racun } from "./knjige.ts";

function polje(t: string | undefined, najvise: number): string {
  const slova = (t ?? "").normalize("NFC").replace(/[^čćđšž]/giu, (z) => z.normalize("NFD").replace(/\p{M}/gu, ""))
    .replace(/[–—−]/g, "-").replace(/[’‘]/g, "'").replace(/&/g, " i ").replace(/["„“”«»]/g, "");
  return slova.replace(/[^a-zčćđšž0-9 ,.:\-+?'/()]/giu, " ").replace(/ +/g, " ").trim().slice(0, najvise).trim();
}

const jePoziv = (t: string) => /^\d{1,12}(-\d{1,12}){0,2}$/.test(t) && t.length <= 22;

type ZaBarkod = Pick<Racun, "smjer" | "oznaka" | "storniran" | "ispravlja" | "otvoreno" | "fiskalni" | "eracun" | "sadrzaj">;

export function zaBarkod(r: ZaBarkod): Centi | null {
  const { izdavatelj, partner, nacinPlacanja = "T" } = r.sadrzaj;
  if (r.smjer !== "izlazni" || r.storniran || r.ispravlja || r.sadrzaj.predujam || r.otvoreno <= 0 || nacinPlacanja !== "T") return null;
  if (!izdavatelj?.iban?.startsWith("HR") || (partner.drzava ?? "HR") !== "HR") return null;
  return r.fiskalni?.okolina === "test" || r.eracun?.okolina === "test" ? null : r.otvoreno;
}

interface Strana { naziv: string; adresa?: string | null; mjesto?: string }
interface Nalog { iznos: Centi; platitelj: Strana; primatelj: Strana & { iban: string }; poziv?: string; namjena: string; opis: string }
const zapisHub3 = ({ iznos, platitelj: k, primatelj: p, poziv, namjena, opis }: Nalog): string => [
  "HRVHUB30", "EUR", String(iznos).padStart(15, "0"),
  polje(k.naziv, 30), polje(k.adresa ?? "", 27), polje(k.mjesto, 27), polje(p.naziv, 25), polje(p.adresa ?? "", 25), polje(p.mjesto, 27),
  p.iban, poziv ? "HR00" : "HR99", poziv ?? "", namjena, polje(opis, 35),
].map((x) => `${x}\n`).join("");

export function nalogHub3(r: ZaBarkod, iznos: Centi): string {
  const { izdavatelj: p, partner: k } = r.sadrzaj;
  return zapisHub3({
    iznos, platitelj: { naziv: k.naziv, adresa: k.adresa, mjesto: `${k.postanskiBroj ?? ""} ${k.mjesto ?? ""}` }, primatelj: { naziv: p!.naziv, adresa: p!.adresa, mjesto: `${p!.postanskiBroj} ${p!.mjesto}`, iban: p!.iban! },
    poziv: jePoziv(r.oznaka) ? r.oznaka : undefined, namjena: "COST", opis: `Račun ${r.oznaka}`,
  });
}

type Isplatitelj = Pick<NonNullable<Racun["sadrzaj"]["izdavatelj"]>, "naziv" | "adresa" | "postanskiBroj" | "mjesto">;
export const nalogZaOsobu = (t: Isplatitelj, o: { ime: string; prezime: string; iban?: string; adresa?: string }, iznos: Centi, namjena: string, opis: string): string | null => (!o.iban?.startsWith("HR") || iznos <= 0 ? null
  : zapisHub3({ iznos, platitelj: { naziv: t.naziv, adresa: t.adresa, mjesto: `${t.postanskiBroj} ${t.mjesto}` }, primatelj: { naziv: `${o.ime} ${o.prezime}`, adresa: o.adresa, iban: o.iban }, namjena, opis }));

function kodneRijeci(b: Uint8Array): number[] {
  const r = [b.length % 6 ? 901 : 924], cijelih = b.length - (b.length % 6);
  for (let i = 0; i < cijelih; i += 6) {
    let n = b.subarray(i, i + 6).reduce((a, x) => a * 256 + x, 0);
    const pet: number[] = [];
    for (let j = 0; j < 5; j++) { pet.unshift(n % 900); n = Math.floor(n / 900); }
    r.push(...pet);
  }
  return [...r, ...b.subarray(cijelih)];
}

const ELEMENT = 0.254, RUB = 2;

export function crtezBarkoda(tekst: string): { svg: string; sirinaMm: number } {
  const text = kodneRijeci(new TextEncoder().encode(tekst)).map((n) => `^${String(n).padStart(3, "0")}`).join("");
  const crtez = pdf417({ bcid: "pdf417", text, raw: true, columns: 9, eclevel: 4, rowmult: 3, scale: 1 } as Parameters<typeof pdf417>[0], drawingSVG());
  const [, s, v] = /viewBox="0 0 (\d+) (\d+)"/.exec(crtez)!, sirina = Number(s) + 2 * RUB;
  return { svg: crtez.replace(/viewBox="[^"]*"/, `viewBox="${-RUB} ${-RUB} ${sirina} ${Number(v) + 2 * RUB}"`), sirinaMm: sirina * ELEMENT };
}
