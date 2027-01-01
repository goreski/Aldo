import type { Centi } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";

export interface Izdanje {
  id: string;
  vrijeme: string;
  autor: string;
}
export const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const cisti = (t: string) => t.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
type Sadrzaj = string | string[];
export const el = (ime: string, sadrzaj: Sadrzaj, atributi = "") => `<${ime}${atributi}>${Array.isArray(sadrzaj) ? `\n${sadrzaj.join("\n")}\n` : cisti(sadrzaj)}</${ime}>`;
export const eura = (c: Centi) => `${c < 0 ? "-" : ""}${Math.trunc(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
export const niz = (t: string, naziv: string) => (t.trim().length >= 2 && t.trim().length <= 128 ? t.trim() : odbij(`${naziv} za ePoreznu mora imati od 2 do 128 znakova`));

export function razdvojiAdresu(adresa: string): { ulica: string; broj: string } {
  const m = /^(.*\S)[\s,]+(\d\S{0,8}(?<!\.)|\d+ [a-z]|b\.?b\.?)$/i.exec(adresa.trim());
  return m ? { ulica: m[1]!.replace(/,$/, ""), broj: m[2]!.replace(/ /g, "") } : { ulica: adresa.trim(), broj: "" };
}

export const SHEME = "http://e-porezna.porezna-uprava.hr/sheme";

export function imeIPrezime(autor: string): [string, string] {
  const [ime, ...prezime] = autor.trim().split(/\s+/);
  if (!prezime.length) odbij("Obrazac traži ime i prezime osobe koja ga sastavlja. Dopunite svoje ime u popisu korisnika");
  return [niz(ime!, "Ime"), niz(prezime.join(" "), "Prezime")];
}

export function metapodaci(naslov: string, uskladjenost: string, izdanje: Izdanje): string {
  const dc = (e: string, opis: string, t: string) => el(e, t, ` dc="http://purl.org/dc/${opis}"`);
  return el("Metapodaci", [
    dc("Naslov", "elements/1.1/title", naslov), dc("Autor", "elements/1.1/creator", izdanje.autor.trim()), dc("Datum", "elements/1.1/date", izdanje.vrijeme),
    dc("Format", "elements/1.1/format", "text/xml"), dc("Jezik", "elements/1.1/language", "hr-HR"), dc("Identifikator", "elements/1.1/identifier", izdanje.id.toLowerCase()),
    dc("Uskladjenost", "terms/conformsTo", uskladjenost), dc("Tip", "elements/1.1/type", "Elektronički obrazac"), el("Adresant", "Ministarstvo Financija, Porezna uprava, Zagreb"),
  ], ` xmlns="${SHEME}/Metapodaci/v2-0"`);
}
