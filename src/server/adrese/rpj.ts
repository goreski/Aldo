import { readFileSync } from "node:fs";
import { cisto } from "../../sifre/index.ts";
import { stopeOpcine, ZADNJA_GODINA } from "../../stopeDohotka.ts";
import type { IzvorAdresa, Mjesto } from "./izvor.ts";

type Rijeci = string[];
interface Naselje extends Mjesto { rijeci: Rijeci; sve: Rijeci; ulice: { naziv: string; posta?: string; rijeci: Rijeci }[] }

const uRijeci = (t: string): Rijeci => cisto(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const ima = (naziv: Rijeci, trazi: Rijeci) => trazi.every((t) => naziv.some((r) => r.startsWith(t)));

let ucitano: Naselje[] | undefined, stanje = "";
function naselja(): Naselje[] {
  if (ucitano) return ucitano;
  const sva: Naselje[] = [];
  for (const redak of readFileSync(new URL("./rpj.txt", import.meta.url), "utf8").split("\n")) {
    const d = redak.split("\t");
    if (!redak) continue;
    if (redak.startsWith("#")) stanje = redak.slice(1);
    else if (d[0]) {
      const [mjesto, postanskiBroj, posta, opcina] = d as [string, string, string, string], rijeci = uRijeci(mjesto);
      sva.push({ mjesto, postanskiBroj, ...(posta !== mjesto && { posta }), opcina, rijeci, sve: [...rijeci, ...uRijeci(posta), ...uRijeci(stopeOpcine(opcina, ZADNJA_GODINA)?.naziv ?? "")], ulice: [] });
    } else sva.at(-1)!.ulice.push({ naziv: d[1]!, ...(d[2] && { posta: d[2] }), rijeci: uRijeci(d[1]!) });
  }
  for (const n of sva) if (n.ulice.some((u) => u.naziv.includes(" - Via "))) for (const u of n.ulice) { const kraj = u.naziv.lastIndexOf(" - "); if (kraj > 0) u.naziv = u.naziv.slice(0, kraj); }
  return ucitano = sva;
}
const mjesto = ({ mjesto, postanskiBroj, posta, opcina }: Naselje): Mjesto => ({ mjesto, postanskiBroj, ...(posta && { posta }), opcina: opcina! });

const mjera = (naziv: Rijeci, trazi: Rijeci) => { const n = `${naziv.join(" ")} `, t = trazi.join(" "); return n.startsWith(`${t} `) ? 0 : n.startsWith(t) ? 1 : 2; };
const najbolji = <T>(zapisi: { zapis: T; mjera: number }[], koliko: number): T[] => zapisi.sort((a, b) => a.mjera - b.mjera).slice(0, koliko).map((z) => z.zapis);

function ondje(gdje: string): Naselje[] {
  const t = uRijeci(gdje), naziv = t.join(" ");
  if (!t.length) return naselja();
  const brojevi = t.filter((r) => /^\d+$/.test(r)), rijeci = t.filter((r) => !/^\d+$/.test(r)), rijec = rijeci.join(" ");
  const poBroju = (n: Naselje) => brojevi.every((b) => n.postanskiBroj.startsWith(b) || n.ulice.some((u) => u.posta?.startsWith(b)));
  const tocno = naselja().filter((n) => n.rijeci.join(" ") === (rijec || naziv) && poBroju(n));
  return tocno.length ? tocno : naselja().filter((n) => ima(n.sve, rijeci) && poBroju(n));
}

export const rpj: IzvorAdresa = {
  naziv: "Registar prostornih jedinica, Državna geodetska uprava",
  stanje: () => (naselja(), stanje),
  async mjesta(trazi, koliko) {
    const t = uRijeci(trazi), broj = /^\d+$/.test(t[0] ?? "") ? t[0]! : "", naziv = broj ? t.slice(1) : t;
    if (!t.length) return [];
    return najbolji(naselja().filter((n) => n.postanskiBroj.startsWith(broj) && ima(n.sve, naziv)).map((n) => ({ zapis: mjesto(n), mjera: (ima(n.rijeci, naziv) ? 0 : 3) + mjera(n.rijeci, naziv) })), koliko);
  },
  async ulice(trazi, gdje, koliko) {
    const t = uRijeci(trazi);
    if (!t.length) return [];
    return najbolji(ondje(gdje).flatMap((n) => n.ulice.filter((u) => ima(u.rijeci, t))
      .map((u) => ({ zapis: { ...mjesto(n), ulica: u.naziv, ...(u.posta && { postanskiBroj: u.posta }) }, mjera: mjera(u.rijeci, t) }))), koliko);
  },
};
