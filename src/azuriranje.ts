import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { izdanja } from "./izvornost.ts";
import { putKopije } from "./kopije.ts";

const NOVA = ".aldo-nova", IZGRADNJE = ["dist", "dist-most"];
export interface Okolina {
  npm: (mapa: string, ...a: string[]) => void;
  javi: (poruka: string) => void;
  kljucevi?: readonly string[];
}

const git = (mapa: string, ...a: string[]): string =>
  execFileSync("git", a, { cwd: mapa, encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" } }).trim();
const pokusaj = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };
const obrisi = (put: string) => rmSync(put, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

const otisakPaketa = (mapa: string) => createHash("sha256").update(readFileSync(join(mapa, "package-lock.json"), "utf8").replaceAll("\r\n", "\n")).digest("hex");
const oznakaPaketa = (mapa: string) => join(mapa, "node_modules/.aldo"), oznakaIzgradnje = (mapa: string) => join(mapa, "dist/.aldo");
const zastarjelo = (oznaka: string, sada: string) => !existsSync(oznaka) || readFileSync(oznaka, "utf8") !== sada;
function paketiOdgovaraju(mapa: string): boolean {
  if (!zastarjelo(oznakaPaketa(mapa), otisakPaketa(mapa))) return true;
  type Popis = Record<string, { version?: string; optional?: boolean }>;
  const popis = (f: string): Popis => (pokusaj(() => JSON.parse(readFileSync(join(mapa, f), "utf8")))?.packages ?? {}) as Popis, treba = popis("package-lock.json"), ima = popis("node_modules/.package-lock.json");
  const { "": _, ...paketi } = treba, odgovara = Object.keys(paketi).length > 0 && Object.keys(ima).every((k) => k in paketi) && Object.entries(paketi).every(([k, p]) => (ima[k] ? ima[k].version === p.version : p.optional));
  if (odgovara) pokusaj(() => writeFileSync(oznakaPaketa(mapa), otisakPaketa(mapa)));
  return odgovara;
}
const verzijaKoda = (mapa: string): string => {
  const izmjene = pokusaj(() => git(mapa, "diff", "HEAD")) ?? "";
  return (pokusaj(() => git(mapa, "rev-parse", "HEAD")) ?? "") + (izmjene && `+${createHash("sha256").update(izmjene).digest("hex").slice(0, 12)}`);
};

const instaliraj = (o: Okolina, mapa: string) => { o.npm(mapa, "ci", "--ignore-scripts", "--no-audit", "--no-fund"); writeFileSync(oznakaPaketa(mapa), otisakPaketa(mapa)); };
const izgradi = (o: Okolina, mapa: string, verzija: string) => { o.npm(mapa, "run", "build"); writeFileSync(oznakaIzgradnje(mapa), verzija); };

export function pripremi(mapa: string, o: Okolina): void {
  const uz = (ima: boolean, f: () => void) => { try { f(); } catch (e) { if (!ima) throw e; o.javi(`${(e as Error).message.split("\n")[0]}. Pokrećem s onim što već postoji.`); } };
  if (!paketiOdgovaraju(mapa)) {
    o.javi("Instaliram pakete.");
    const ima = existsSync(join(mapa, "node_modules")), nm = join(mapa, NOVA), stari = `${nm}-stari-node_modules`;
    uz(ima, () => {
      try {
        obrisi(nm);
        mkdirSync(nm);
        for (const f of ["package.json", "package-lock.json"]) if (existsSync(join(mapa, f))) copyFileSync(join(mapa, f), join(nm, f));
        instaliraj(o, nm);
        obrisi(stari);
        if (ima) renameSync(join(mapa, "node_modules"), stari);
        try { renameSync(join(nm, "node_modules"), join(mapa, "node_modules")); } catch (e) { if (ima) renameSync(stari, join(mapa, "node_modules")); throw e; }
      } finally {
        pokusaj(() => obrisi(nm));
        pokusaj(() => obrisi(stari));
      }
    });
  }
  const verzija = verzijaKoda(mapa), izgradeno = IZGRADNJE.every((d) => existsSync(join(mapa, d)));
  if (!izgradeno || zastarjelo(oznakaIzgradnje(mapa), verzija)) {
    o.javi("Gradim sučelje.");
    uz(izgradeno, () => izgradi(o, mapa, verzija));
  }
}

export function kopirajPrijeNadogradnje(podaci: string, program: string): string | null {
  const migracija = (vrsta: string) => readdirSync(join(program, "src/sqlite/migrations", vrsta)).filter((f) => f.endsWith(".sql")).length;
  const starija = (put: string, vrsta: string) => {
    if (!existsSync(put)) return false;
    const db = new DatabaseSync(put, { readOnly: true });
    try { return (db.prepare("pragma user_version").get()!.user_version as number) < migracija(vrsta); } finally { db.close(); }
  };
  const tvrtke = join(podaci, "tvrtke");
  if (!starija(join(podaci, "ured.sqlite"), "ured") && !(existsSync(tvrtke) && readdirSync(tvrtke).some((t) => starija(join(tvrtke, t, "knjige.sqlite"), "tvrtka")))) return null;
  const kopija = putKopije(podaci);
  try {
    cpSync(podaci, kopija, { recursive: true });
  } catch (e) {
    pokusaj(() => obrisi(kopija));
    throw e;
  }
  return kopija;
}

export function azuriraj(mapa: string, podaci: string, o: Okolina): boolean {
  if (!existsSync(join(mapa, ".git")) || pokusaj(() => git(mapa, "symbolic-ref", "--short", "HEAD")) !== "main") return false;
  const ostaje = (razlog: string) => { o.javi(`${razlog} Pokrećem postojeću verziju.`); return false; };
  const kljucevi = o.kljucevi ?? [];
  if (pokusaj(() => git(mapa, "fetch", "--quiet", "origin", "main", ...(kljucevi.length ? ["+refs/tags/v*:refs/tags/v*"] : []))) === null) return ostaje("Nova verzija ne može se provjeriti. Možda nema interneta ili prijave na GitHub.");
  const stara = git(mapa, "rev-parse", "HEAD"), nova = kljucevi.length ? izdanja(mapa, kljucevi)[0]?.commit : git(mapa, "rev-parse", "FETCH_HEAD");
  if (!nova) return ostaje("Na GitHubu nema izdanja s ispravnim potpisom.");
  if (stara === nova || pokusaj(() => git(mapa, "merge-base", "--is-ancestor", nova, stara)) !== null) return false;
  if (pokusaj(() => git(mapa, "merge-base", "--is-ancestor", stara, nova)) === null) return ostaje("U ovoj kopiji ima izmjena kojih nema na GitHubu, pa se nova verzija ne povlači.");
  const popis = (...a: string[]) => git(mapa, "diff", "--name-only", ...a).split("\n").filter(Boolean), dolaze = new Set(popis(stara, nova)), mijenjane = popis("HEAD").filter((f) => dolaze.has(f));
  if (mijenjane.length) return ostaje(`Nova verzija ne može se povući jer su ovdje mijenjane datoteke: ${mijenjane.join(", ")}.`);

  o.javi("Povlačim novu verziju. Može potrajati koju minutu.");
  const nm = join(mapa, NOVA), ocisti = () => { pokusaj(() => obrisi(nm)); pokusaj(() => git(mapa, "worktree", "prune")); };
  const zamijenjene: string[] = [], stari = (d: string) => join(mapa, `${NOVA}-stari-${d}`);
  let povuceno = false;
  try {
    ocisti();
    git(mapa, "worktree", "add", "--quiet", "--force", "--detach", nm, nova);
    const paketi = otisakPaketa(nm) !== otisakPaketa(mapa) || !paketiOdgovaraju(mapa);
    if (paketi) instaliraj(o, nm);
    izgradi(o, nm, nova);
    const kopija = kopirajPrijeNadogradnje(podaci, nm);
    if (kopija) o.javi(`Prije nadogradnje podaci su kopirani u ${kopija}`);
    git(mapa, "merge", "--quiet", "--ff-only", nova);
    povuceno = true;
    for (const d of [...IZGRADNJE, ...(paketi ? ["node_modules"] : [])]) {
      obrisi(stari(d));
      if (existsSync(join(mapa, d))) renameSync(join(mapa, d), stari(d));
      zamijenjene.push(d);
      renameSync(join(nm, d), join(mapa, d));
    }
  } catch (e) {
    for (const d of zamijenjene) if (existsSync(stari(d))) { obrisi(join(mapa, d)); renameSync(stari(d), join(mapa, d)); }
    if (povuceno) git(mapa, "reset", "--quiet", "--keep", stara);
    ocisti();
    return ostaje(`Nova verzija nije povučena: ${(e as Error).message.split("\n")[0]}.`);
  }
  for (const d of zamijenjene) pokusaj(() => obrisi(stari(d)));
  ocisti();
  o.javi("Nova verzija je spremna.");
  return true;
}

export const slobodno = (vrata: number, adresa: string) => new Promise<boolean>((r) => {
  const s = createServer().once("error", () => r(false)).once("listening", () => s.close(() => r(true)));
  s.listen(vrata, adresa);
});
