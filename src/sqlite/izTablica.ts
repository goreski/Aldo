import { type Baza, datotekeSheme, makniOkidace, otvoriBazu, tablice } from "./baza.ts";

export type Redak = Record<string, unknown>;
export interface IzvorTablica {
  nazivi: string[];
  redovi(tablica: string): Iterable<Redak>;
}
export class NeispravnaTablica extends Error {
  readonly tablica: string;
  readonly redak: number;
  constructor(tablica: string, redak: number, uzrok?: unknown) {
    super(`Tablica ${tablica}, redak ${redak}`, { cause: uzrok });
    this.tablica = tablica;
    this.redak = redak;
  }
}

const OSOBNE = new Set(["razgovor", "razgovor_poruka"]);
const sheme = (b: Baza) => new Map(tablice(b).filter((t) => !OSOBNE.has(t.tablica)).map((t) => [t.tablica, t.stupci.filter((s) => s !== "rowid")]));
const sviStupci = (b: Baza, tablica: string) => new Set((b.prepare("select name from pragma_table_xinfo(?)").all(tablica) as { name: string }[]).map((s) => s.name));

export function prepoznajShemu(i: IzvorTablica, od: number): number | null {
  const potrebno = i.nazivi.map((n) => { for (const r of i.redovi(n)) return [n, Object.keys(r)] as const; return [n, []] as const; });
  for (let v = od; v <= datotekeSheme("tvrtka").length; v++) {
    const b = otvoriBazu(":memory:", "tvrtka", v);
    try {
      const s = sheme(b);
      if (potrebno.every(([n, stupci]) => { if (!s.has(n)) return false; const ima = sviStupci(b, n); return stupci.every((x) => ima.has(x)); })) return v;
    } finally { b.close(); }
  }
  return null;
}

export function izTablica(put: string, shema: number, i: IzvorTablica): { redaka: Record<string, number>; prekinuto: string[] } {
  const b = otvoriBazu(put, "tvrtka", shema), redaka: Record<string, number> = {};
  try {
    b.exec("pragma foreign_keys = off; begin");
    const vratiOkidace = makniOkidace(b), s = sheme(b);
    for (const t of s.keys()) b.exec(`delete from "${t}"`);
    for (const t of i.nazivi) {
      const stupci = s.get(t);
      if (!stupci) throw new NeispravnaTablica(t, 0);
      const poznati = sviStupci(b, t), upis = b.prepare(`insert into "${t}" (${stupci.map((x) => `"${x}"`).join(", ")}) values (${stupci.map(() => "?").join(", ")})`);
      let n = 0;
      for (const r of i.redovi(t)) {
        n++;
        try {
          if (Object.keys(r).length !== poznati.size || !Object.keys(r).every((x) => poznati.has(x))) throw new Error("Stupci ne odgovaraju shemi");
          upis.run(...(stupci.map((x) => r[x]) as never[]));
        } catch (e) { throw new NeispravnaTablica(t, n, e); }
      }
      redaka[t] = n;
    }
    vratiOkidace();
    b.exec("commit");
    const prekinuto = [...new Set(b.prepare("pragma foreign_key_check").all().map((x) => x.table as string))].sort();
    return { redaka, prekinuto };
  } finally { b.close(); }
}
