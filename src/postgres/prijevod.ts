type Vrsta = "praznina" | "tekst" | "navodnici" | "broj" | "rijec" | "parametar" | "znak";
interface Znak { v: Vrsta; t: string }

const OBLIK = /(?<praznina>\s+|--[^\n]*)|(?<tekst>'(?:[^']|'')*')|(?<navodnici>"(?:[^"]|"")*")|(?<broj>\d+(?:\.\d+)?)|(?<parametar>\?\d*|[$:@][A-Za-z_]\w*)|(?<rijec>[\p{L}_][\p{L}\p{N}_]*)|(?<znak>->>|->|\|\||<>|<=|>=|!=|==|.)/gsu;
const rastavi = (sql: string): Znak[] => [...sql.matchAll(OBLIK)].map((m) => { const [v, t] = Object.entries(m.groups!).find(([, x]) => x !== undefined)!; return { v: v as Vrsta, t }; });

const REZERVIRANO = new Set(["do", "user", "end_date"]);
const FUNKCIJE: Record<string, string> = { date: "sl_date", strftime: "sl_strftime", json_extract: "sl_json_extract", json_valid: "sl_json_valid", json_type: "sl_json_type", json_each: "sl_json_each", json_patch: "sl_json_patch", json_set: "sl_json_set", json: "sl_json", json_group_array: "sl_json_group_array", group_concat: "sl_group_concat", iif: "sl_iif", unixepoch: "sl_unixepoch", length: "sl_length" };
const BROJEVI = new Set(["'$.prviBroj.broj'", "'$.prviBroj.godina'", "'$.iznos'"]);

export interface Upit { sql: string; parametri: (string | number)[] }

const naziv = (t: string) => (/\p{Lu}/u.test(t) || REZERVIRANO.has(t.toLowerCase()) || /[^\x00-\x7f]/.test(t) ? `"${t}"` : t);

class Prevoditelj {
  readonly z: Znak[];
  readonly parametri: (string | number)[] = [];
  #i = 0;
  #redom = 0;

  constructor(z: Znak[]) { this.z = z; }

  dalje(i: number): number { while (i < this.z.length && this.z[i]!.v === "praznina") i++; return i; }
  rijec(i: number): string { const x = this.z[i]; return x?.v === "rijec" ? x.t.toLowerCase() : x?.t ?? ""; }

  #parametar(t: string): string {
    const kljuc = t === "?" ? this.#redom++ : t.startsWith("?") ? Number(t.slice(1)) - 1 : t.slice(1);
    let n = this.parametri.indexOf(kljuc);
    if (n < 0) n = this.parametri.push(kljuc) - 1;
    return `$${n + 1}`;
  }

  dio(): string {
    let ven = "", poredak: { smjer: string } | null = null;
    const zavrsiStavku = () => { if (poredak) { const p = /\s*$/.exec(ven)!.index; ven = `${ven.slice(0, p)} nulls ${poredak.smjer === "desc" ? "last" : "first"}${ven.slice(p)}`; } };
    for (; this.#i < this.z.length; this.#i++) {
      const { v, t } = this.z[this.#i]!, j = this.dalje(this.#i + 1), iduca = this.rijec(j);
      if (v === "praznina") { ven += t.startsWith("--") ? "" : t; continue; }
      if (t === ")") break;
      if (t === ",") { zavrsiStavku(); if (poredak) poredak = { smjer: "asc" }; ven += ","; continue; }
      if (t === ";") { zavrsiStavku(); poredak = null; ven += ";"; continue; }
      if (t === "(") { this.#i++; ven += `(${this.dio()})`; continue; }
      if (v === "parametar") { ven += this.#parametar(t); continue; }
      if (v !== "rijec") { ven += t === "==" ? "=" : t; continue; }
      const r = t.toLowerCase();
      if (poredak && ["limit", "offset", "union", "rows", "range"].includes(r)) { zavrsiStavku(); poredak = null; }
      if (poredak && (r === "asc" || r === "desc")) poredak = { smjer: r };
      if (r === "order" && iduca === "by") { ven += "order by"; this.#i = j; poredak = { smjer: "asc" }; continue; }
      if (r === "do" && ["update", "nothing"].includes(iduca) && /conflict|\)/.test(ven.trimEnd().slice(-8))) { ven += "do"; continue; }
      if (r === "glob") {
        const nije = /\bnot\s*$/.test(ven), prije = nije ? ven.replace(/not\s*$/, "") : ven, x = this.z[j]!;
        ven = `${prije}${nije ? "!~" : "~"} sl_glob(${x.v === "parametar" ? this.#parametar(x.t) : x.t})`;
        this.#i = j;
        continue;
      }
      if (r === "like") { ven += "ilike"; continue; }
      if (r === "is") {
        const ne = iduca === "not", k = ne ? this.dalje(j + 1) : j;
        if (this.rijec(k) === "null") { ven += t; continue; }
        ven += ne ? "is distinct from" : "is not distinct from";
        this.#i = ne ? j : this.#i;
        continue;
      }
      if ((r === "integer" || r === "real") && /\bas\s*$/.test(ven)) { ven += r === "real" ? "double precision" : "bigint"; continue; }
      if (iduca === "(" && !/\.$/.test(ven)) {
        const funkcija = FUNKCIJE[r], put = r === "json_extract" ? this.#zadnjiArgument(j) : "";
        if (r === "date" && this.#zadnjiArgument(j) === "'now'") { ven += "sl_date_sada()"; while (this.z[this.#i]!.t !== ")") this.#i++; continue; }
        if (funkcija || r === "max" || r === "min") {
          const f = funkcija ?? (this.#argumenata(j) > 1 ? `sl_${r}` : r);
          this.#i = j + 1;
          const poziv = `${f}(${this.dio()})`;
          ven += BROJEVI.has(put) ? `cast(${poziv} as bigint)` : poziv;
          continue;
        }
      }
      ven += naziv(t);
    }
    zavrsiStavku();
    return ven;
  }

  #argumenti(i: number): Znak[][] {
    const a: Znak[][] = [[]];
    for (let dubina = 0; i < this.z.length; i++) {
      const x = this.z[i]!;
      if (x.t === ")" && --dubina === 0) break;
      if (dubina === 1 && x.t === ",") a.push([]);
      else if (dubina > 0 && x.v !== "praznina") a.at(-1)!.push(x);
      if (x.t === "(") dubina++;
    }
    return a;
  }
  #argumenata(i: number): number { return this.#argumenti(i).length; }
  #zadnjiArgument(i: number): string { const a = this.#argumenti(i).at(-1)!; return a.length === 1 ? a[0]!.t : ""; }
}

const upamceno = new Map<string, Upit>();
export function prevediUpit(sql: string): Upit {
  let u = upamceno.get(sql);
  if (!u) {
    const p = new Prevoditelj(rastavi(sql));
    u = { sql: p.dio(), parametri: p.parametri };
    if (upamceno.size > 5000) upamceno.clear();
    upamceno.set(sql, u);
  }
  return u;
}
const prevedi = (z: Znak[]) => new Prevoditelj(z).dio().trim();
const tekst = (z: Znak[]) => z.map((x) => x.t).join("");
const bezPraznina = (z: Znak[]) => z.filter((x) => x.v !== "praznina");

function naredbe(z: Znak[]): Znak[][] {
  const sve: Znak[][] = [[]];
  let okidac = false, slucaj = 0;
  for (const x of z) {
    const r = x.v === "rijec" ? x.t.toLowerCase() : "", ova = sve.at(-1)!;
    if (r === "begin") okidac = true;
    if (r === "case") slucaj++;
    if (r === "end") { if (slucaj) slucaj--; else okidac = false; }
    if (x.t === ";" && !okidac) sve.push([]); else ova.push(x);
  }
  return sve.map((n) => { let i = 0; while (n[i]?.v === "praznina") i++; return n.slice(i); }).filter((n) => n.length);
}

const VRSTE: Record<string, string> = { text: 'text collate "C"', integer: "bigint", real: "double precision", blob: "bytea" };
function stupac(z: Znak[]): string {
  const b = bezPraznina(z), prva = b[0]!.t.toLowerCase();
  if (["primary", "unique", "check"].includes(prva)) return prevedi(z);
  if (prva === "foreign") return `${prevedi(z)} deferrable`;
  const vrsta = b[1]!.t.toLowerCase(), i = z.indexOf(b[1]!);
  if (!VRSTE[vrsta]) throw new Error(`Nepoznata vrsta stupca ${tekst(z)}`);
  let ostatak = prevedi(z.slice(i + 1));
  const kljuc = vrsta === "integer" && /^primary key/.test(ostatak);
  ostatak = ostatak.replace(/ autoincrement\b/, "");
  if (/\breferences\b/.test(ostatak)) ostatak = /\bdeferrable\b/.test(ostatak) ? ostatak : ostatak.replace(/\breferences "?\w+"?(\s*\([^)]*\))?(\s+on delete cascade)?/, "$& deferrable");
  return `${naziv(b[0]!.t)} ${VRSTE[vrsta]}${kljuc ? " generated by default as identity" : ""} ${ostatak}`;
}

function tablica(n: Znak[]): string {
  const b = bezPraznina(n), od = n.findIndex((x) => x.t === "(");
  let kraj = n.length;
  while (n[kraj - 1]!.t !== ")") kraj--;
  const dijelovi: Znak[][] = [[]];
  let dubina = 0;
  for (const x of n.slice(od + 1, kraj - 1)) {
    if (x.t === "(") dubina++;
    if (x.t === ")") dubina--;
    if (x.t === "," && !dubina) dijelovi.push([]); else dijelovi.at(-1)!.push(x);
  }
  const stupci = dijelovi.filter((d) => bezPraznina(d).length).map(stupac), bezRednog = /without\s+rowid/i.test(tekst(n.slice(kraj))) || stupci.some((s) => s.includes("as identity"));
  if (!bezRednog) stupci.push("rowid bigint generated by default as identity");
  return `create table ${naziv(b[2]!.t)} (\n  ${stupci.join(",\n  ")}\n)`;
}

function okidac(n: Znak[]): string {
  const pocetak = n.findIndex((x) => x.v === "rijec" && x.t.toLowerCase() === "begin"), kraj = n.findLastIndex((x) => x.v === "rijec" && x.t.toLowerCase() === "end");
  const glava = n.slice(0, pocetak), b = bezPraznina(glava), ime = b[2]!.t, kada = b[3]!.t.toLowerCase(), sto = b[4]!.t.toLowerCase();
  const uz = b.findIndex((x) => x.t.toLowerCase() === "on"), uvjet = glava.findIndex((x) => x.v === "rijec" && x.t.toLowerCase() === "when");
  const tijelo = naredbeTijela(n.slice(pocetak + 1, kraj)).map((s) => {
    const c = bezPraznina(s);
    if (c[0]!.t.toLowerCase() !== "select" || c[1]?.t.toLowerCase() !== "raise") return `${prevedi(s)};`;
    const poruka = c.find((x) => x.v === "tekst")!.t, zatvorena = s.findIndex((x) => x.t === ")"), ostatak = prevedi(s.slice(zatvorena + 1));
    const greska = `raise exception using message = ${poruka};`;
    return ostatak ? `if exists (select 1 ${ostatak}) then ${greska} end if;` : greska;
  });
  const vrati = kada === "after" ? "null" : sto === "delete" ? "old" : "new", provjere = tijelo.join("\n  ");
  return `create or replace function ${ime}() returns trigger language plpgsql as $okidac$ begin
  ${uvjet >= 0 ? `if ${prevedi(glava.slice(uvjet + 1))} then\n  ${provjere}\n  end if;` : provjere}
  return ${vrati};
end $okidac$;
create trigger ${ime} ${kada} ${b.slice(4, uz).map((x) => x.t).join(" ")} on ${naziv(b[uz + 1]!.t)} for each row execute function ${ime}()`;
}
function naredbeTijela(z: Znak[]): Znak[][] {
  const sve: Znak[][] = [[]];
  for (const x of z) if (x.t === ";") sve.push([]); else sve.at(-1)!.push(x);
  return sve.filter((s) => bezPraznina(s).length);
}

export interface Migracija { naredbe: string[]; pogledi: Map<string, string | null> }

export function prevediMigraciju(sql: string, prazna: boolean): Migracija {
  const m: Migracija = { naredbe: [], pogledi: new Map() };
  for (const n of naredbe(rastavi(sql))) {
    const b = bezPraznina(n).map((x) => x.t.toLowerCase()), sto = `${b[0]} ${b[1]}`;
    if (sto === "create table") m.naredbe.push(tablica(n));
    else if (sto === "create trigger") m.naredbe.push(okidac(n));
    else if (sto === "create view") m.pogledi.set(b[2]!, prevedi(n));
    else if (sto === "drop view") m.pogledi.set(b[2]!, null);
    else if (sto === "drop trigger") m.naredbe.push(`drop function ${b[2]}() cascade`);
    else if (sto === "alter table" && b[3] === "add") { const i = n.findIndex((x) => x.t.toLowerCase() === "column"); m.naredbe.push(`alter table ${naziv(b[2]!)} add column ${stupac(n.slice(i + 1))}`); }
    else if (["insert", "update", "delete"].includes(b[0]!)) { if (!prazna) m.naredbe.push(prevedi(n)); }
    else m.naredbe.push(prevedi(n));
  }
  return m;
}
