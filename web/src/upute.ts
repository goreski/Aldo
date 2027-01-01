import type { Modul } from "../../src/moduli.ts";
import { odgovara } from "./oblik.ts";

export const sidro = (naslov: string) => naslov.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s/g, "-");
export const bezOznaka = (t: string) => t.replace(/^\s*!\[[^\]]*\]\([^)]*\)\s*$/gm, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|`|^>\s?|^#+\s+/gm, "");

export interface Odjeljak { naslov: string; razina: number; tekst: string }
export function odjeljci(md: string): Odjeljak[] {
  const r: Odjeljak[] = [];
  for (const red of md.split("\n")) {
    const m = /^(#{1,3})\s+(.+)$/.exec(red);
    if (m) r.push({ naslov: bezOznaka(m[2]!), razina: m[1]!.length, tekst: "" });
    else if (r.length) r.at(-1)!.tekst += `${red}\n`;
  }
  return r.map((o) => ({ ...o, tekst: bezOznaka(o.tekst.replace(/^(?:-|\d+\.)\s+|^\|[-| ]+\|$/gm, "")).replace(/\s+/g, " ").trim() }));
}

export const redoslijed = (readme: string) => [...new Set([...readme.matchAll(/\]\(([\w-]+)\.md\)/g)].map((m) => m[1]!))];

export interface Nadjeno { poglavlje: string; naslovPoglavlja: string; naslov: string; isjecak: string }
export function trazi(poglavlja: [string, string][], upit: string): Nadjeno[] {
  const uNaslovu: Nadjeno[] = [], uTekstu: Nadjeno[] = [], prva = upit.trim().split(/\s+/)[0]!;
  for (const [poglavlje, md] of poglavlja) {
    const svi = odjeljci(md), naslovPoglavlja = svi[0]?.naslov ?? poglavlje;
    for (const o of svi) {
      const n = { poglavlje, naslovPoglavlja, naslov: o.naslov, isjecak: isjecak(o.tekst, prva) };
      if (odgovara(o.naslov, upit)) uNaslovu.push(n);
      else if (odgovara(`${naslovPoglavlja} ${o.naslov} ${o.tekst}`, upit)) uTekstu.push(n);
    }
  }
  return [...uNaslovu, ...uTekstu];
}
function isjecak(t: string, rijec: string): string {
  const rijeci = t.split(" "), i = Math.max(0, rijeci.findIndex((r) => odgovara(r, rijec)) - 8), dio = rijeci.slice(i, i + 26).join(" ");
  return `${i ? "… " : ""}${dio}${i + 26 < rijeci.length ? " …" : ""}`;
}

const POGLAVLJA: Record<Modul, string> = { proracun: "proracun", fakturiranje: "fakturiranje", partneri: "partneri", roba: "roba", novac: "novac", kadrovska: "kadrovska", putni: "putni-nalozi", place: "place", porezi: "pdv", imovina: "imovina", financijsko: "financijsko", ulaganja: "ulaganja", najam: "najam", dohodak: "godisnji-porez", budzet: "kucni-proracun", netoImovina: "pregled-imovine", arhiv: "osobni-arhiv" };
const EKRANI: Record<string, string> = { dokumenti: "dokumenti", provjera: "dokumenti", razgovor: "razgovor", korisnici: "korisnici", sigurnost: "korisnici", povezivanje: "povezivanje", povijest: "povezivanje", klijenti: "novi-klijent" };
export const poglavljeEkrana = (ekran: string, moduli: Modul[]): string | undefined => EKRANI[ekran] ?? (moduli[0] && POGLAVLJA[moduli[0]]);
