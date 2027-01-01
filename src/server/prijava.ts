import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cistRezervni, korakKoda } from "./dvokorak.ts";
import { isIP } from "node:net";
import { type Korisnik, type Odakle, Odbijeno, type Ured } from "../ured.ts";

const SAT = 3_600_000;
const TRAJE = 12 * SAT;
export const NAJDULJE_DANA = 30;
const POKUSAJA = 5;
const CEKANJE = 60_000;
const NAJDULJE_CEKANJE = 15 * 60_000;
const PAMTI = SAT;
const ODJEDNOM = 2, U_REDU = 20;
const NAJVISE_IZMISLJENIH = 1000;
const TROSAK = { N: 2 ** 17, r: 8, p: 1 };

let racuna = 0;
const red: (() => void)[] = [];
async function izvedi(lozinka: string, sol: Buffer, t: typeof TROSAK): Promise<Buffer> {
  if (racuna >= ODJEDNOM) {
    if (red.length >= U_REDU) throw new PrevisePokusaja("Previše prijava odjednom. Pokušajte ponovno za nekoliko sekundi.");
    await new Promise<void>((r) => red.push(r));
  } else racuna++;
  try {
    return await new Promise<Buffer>((da, ne) =>
      scrypt(lozinka.normalize("NFKC"), sol, 32, { ...t, maxmem: 256 * t.N * t.r }, (e, k) => (e ? ne(e) : da(k))));
  } finally {
    const sljedeci = red.shift();
    if (sljedeci) sljedeci(); else racuna--;
  }
}

export async function sazmi(lozinka: string): Promise<string> {
  const sol = randomBytes(16);
  const k = await izvedi(lozinka, sol, TROSAK);
  return ["scrypt", TROSAK.N, TROSAK.r, TROSAK.p, sol.toString("base64"), k.toString("base64")].join("$");
}

async function odgovara(lozinka: string, sazetak: string): Promise<boolean> {
  const [, N, r, p, sol, k] = sazetak.split("$");
  const ocekivano = Buffer.from(k!, "base64");
  return timingSafeEqual(await izvedi(lozinka, Buffer.from(sol!, "base64"), { N: +N!, r: +r!, p: +p! }), ocekivano);
}

export const noviKljuc = () => `aldo_${randomBytes(32).toString("base64url")}`;
export const otisak = (zeton: string) => createHash("sha256").update(zeton).digest("base64");

export class PrevisePokusaja extends Error {}

export type Promasaji = Map<string, { n: number; zadnji: number; do: number }>;
export function brojiPokusaj(promasaji: Promasaji, tko: string, sada = Date.now(), najvise = Infinity): void {
  for (const [k, v] of promasaji) if (v.zadnji + PAMTI < sada) promasaji.delete(k);
  const p = promasaji.get(tko);
  if (p && p.do > sada) {
    const minuta = Math.ceil((p.do - sada) / 60_000);
    throw new PrevisePokusaja(`Previše pokušaja. Pokušajte ponovno za ${minuta} min.`);
  }
  const n = (p?.n ?? 0) + 1;
  promasaji.set(tko, { n, zadnji: sada, do: n < POKUSAJA ? 0 : sada + Math.min(CEKANJE * 2 ** (n - POKUSAJA), NAJDULJE_CEKANJE) });
  if (promasaji.size > najvise) promasaji.delete(promasaji.keys().next().value!);
}

const potvrde: Promasaji = new Map();
export async function provjeriLozinku(ured: Ured, osoba: Korisnik, lozinka: string): Promise<void> {
  brojiPokusaj(potvrde, osoba.id);
  const u = osoba.korisnickoIme ? await ured.zaPrijavu(osoba.korisnickoIme) : null;
  if (!u || u.id !== osoba.id || !(await odgovara(lozinka, u.lozinka))) throw new Odbijeno("Lozinka nije ispravna");
  potvrde.delete(osoba.id);
}

const PREGLEDNICI: [RegExp, string][] = [[/Electron\//, "Aldo"], [/Edg(?:e|A|iOS)?\//, "Edge"], [/OPR\//, "Opera"], [/Firefox\/|FxiOS\//, "Firefox"], [/Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"]];
const SUSTAVI: [RegExp, string][] = [[/iPhone/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/Mac OS X|Macintosh/, "Mac"], [/CrOS/, "ChromeOS"], [/Linux/, "Linux"]];
export function opisUredjaja(agent = ""): string {
  const nadji = (popis: [RegExp, string][]) => popis.find(([r]) => r.test(agent))?.[1];
  return [nadji(PREGLEDNICI), nadji(SUSTAVI)].filter(Boolean).join(", ");
}
export function adresaZahtjeva(izravna: string | undefined, prosljedjeno: string | undefined, posrednik: boolean): string | null {
  const a = ((posrednik && prosljedjeno?.split(",").at(-1)?.trim()) || izravna || "").replace(/^::ffff:/, "");
  return isIP(a) ? a : null;
}

export async function provjeriKod(ured: Ured, korisnikId: string, tajna: string | null, kod: string): Promise<boolean> {
  const korak = tajna ? korakKoda(tajna, kod) : null;
  return korak !== null ? ured.iskoristiKorak(korisnikId, korak) : ured.iskoristiRezervni(korisnikId, otisak(cistRezervni(kod)));
}

export class Prijava {
  readonly #ured: Ured;
  readonly #promasaji = new Map() as Promasaji;
  readonly #izmisljena = new Map() as Promasaji;
  #prazan: Promise<string> | undefined;

  constructor(ured: Ured) {
    this.#ured = ured;
  }

  async prijavi(korisnickoIme: string, lozinka: string, odakle: Odakle, kod?: string): Promise<{ zeton: string } | "krivo" | "treba-kod" | "krivi-kod"> {
    const ime = korisnickoIme.trim().toLowerCase();
    const u = await this.#ured.zaPrijavu(ime);
    if (u) brojiPokusaj(this.#promasaji, ime);
    else brojiPokusaj(this.#izmisljena, ime, Date.now(), NAJVISE_IZMISLJENIH);
    const dobro = await odgovara(lozinka, u?.lozinka ?? (await (this.#prazan ??= sazmi("nitko"))));
    if (!u || !dobro) {
      await this.#ured.zabiljeziPrijavu(u?.id ?? null, "neuspjela", odakle);
      return "krivo";
    }
    if (u.dvokorak) {
      if (!kod) return "treba-kod";
      if (!(await provjeriKod(this.#ured, u.id, u.dvokorak.tajna, kod))) {
        await this.#ured.zabiljeziPrijavu(u.id, "kod", odakle);
        return "krivi-kod";
      }
    }
    this.#promasaji.delete(ime);
    return { zeton: await this.otvori(u.id, odakle) };
  }

  obnovljeno(korisnickoIme: string): void { this.#promasaji.delete(korisnickoIme); }

  async otvori(korisnikId: string, odakle: Odakle): Promise<string> {
    const zeton = randomBytes(32).toString("base64url");
    await this.#ured.otvoriSjednicu(otisak(zeton), korisnikId, Date.now() + TRAJE, odakle);
    await this.#ured.zabiljeziPrijavu(korisnikId, "uspjela", odakle);
    return zeton;
  }

  async agent(zaglavlje: string | undefined): Promise<Korisnik | null> {
    const m = /^Bearer (aldo_[\w-]{43})$/.exec(zaglavlje ?? "");
    return m ? this.#ured.poKljucu(otisak(m[1]!)) : null;
  }

  async tko(zeton: string | undefined): Promise<Korisnik | null> {
    if (!zeton) return null;
    const sada = Date.now(), s = await this.#ured.sjednica(otisak(zeton), sada);
    if (!s) return null;
    const kraj = s.stvorena + NAJDULJE_DANA * 24 * SAT;
    if (kraj <= sada) return null;
    if (sada - s.koristena > SAT) await this.#ured.produljiSjednicu(otisak(zeton), sada, Math.min(sada + TRAJE, kraj));
    return s.korisnik;
  }

  odjavi(zeton: string): Promise<void> {
    return this.#ured.obrisiSjednicu(otisak(zeton));
  }
}
