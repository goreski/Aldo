import { readFileSync } from "node:fs";

const OD_2027 = "2027-01-01";
interface Proizvod { id: string; naziv: string }

let popisi: { prije: Map<string, string>; poslije: Map<string, string> } | undefined;
function popis(datum: string): Map<string, string> {
  if (!popisi) {
    popisi = { prije: new Map(), poslije: new Map() };
    for (const redak of readFileSync(new URL("./kpd.txt", import.meta.url), "utf8").trimEnd().split("\n")) {
      const [sifra, prije, poslije = prije] = redak.split("\t") as [string, string, string?];
      if (prije) popisi.prije.set(sifra, prije);
      if (poslije) popisi.poslije.set(sifra, poslije);
    }
  }
  return datum < OD_2027 ? popisi.prije : popisi.poslije;
}

export const vrijediKpd = (kpd: string, datum: string): boolean => popis(datum).has(kpd);
export const proizvodi = (godina: number): Proizvod[] => Array.from(popis(`${godina}-01-01`), ([id, naziv]) => ({ id, naziv }));

const ISTO: Record<string, string> = {
  najam: "iznajmljiv", iznajmljivanj: "iznajmljiv", programiranj: "it dizajn", program: "softver", web: "aplikacij", stolac: "sjedal", stolic: "sjedal", fotelj: "sjedal",
  nocenj: "smjestaj", reklam: "promidzb", oglasavanj: "promidzb", sisanj: "frizersk", prijevod: "prevoden", auto: "automobil",
};
const osnova = (r: string) => (r.length > 4 ? r.replace(/(?:ama|ima|om|em|og|ih|im|[aeiou])$/, "") : r);
export function poSlicnosti<T extends Proizvod>(svi: T[], rijeci: string[], cisto: (t: string) => string): T[] {
  const nazivi = svi.map((s) => ` ${cisto(s.naziv).replace(/[^a-z0-9]+/g, " ")}`);
  const uvjeti = [...new Set(rijeci.map(osnova))].filter((r) => r.length > 1).map((r) => {
    const isto = ISTO[r], ima = svi.map((s, i) => s.id.startsWith(r) || nazivi[i]!.includes(` ${r}`) || (!!isto && nazivi[i]!.includes(` ${isto}`))), broj = ima.filter(Boolean).length;
    return { ima, tezina: broj ? Math.log(1 + svi.length / broj) : 0 };
  });
  const ukupno = svi.map((s, i) => ({ s, i, ocjena: uvjeti.reduce((z, u) => z + (u.ima[i] ? u.tezina : 0), 0) }));
  const poSifri = /^\d/.test(rijeci[0] ?? ""), pocinje = (i: number) => Number(nazivi[i]!.startsWith(` ${osnova(rijeci[0] ?? "")}`));
  const najvise = Math.max(...ukupno.map((x) => x.ocjena));
  return ukupno.filter((x) => x.ocjena > 0 && x.ocjena >= najvise / 2).sort((a, b) => b.ocjena - a.ocjena || pocinje(b.i) - pocinje(a.i) || (poSifri ? 0 : nazivi[a.i]!.length - nazivi[b.i]!.length) || a.i - b.i).slice(0, 50).map((x) => x.s);
}
