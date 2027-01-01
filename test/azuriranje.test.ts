import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, test } from "vitest";
import { azuriraj, type Okolina, pripremi } from "../src/azuriranje.ts";
import { preseliKopije } from "../src/kopije.ts";

let mapa: string, izvor: string, kopija: string, podaci: string, poruke: string[], pozivi: string[], pada: string;
const git = (u: string, ...a: string[]) => execFileSync("git", ["-c", "user.name=Proba", "-c", "user.email=proba@example.com", ...a], { cwd: u, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const pisi = (u: string, f: string, t: string) => { mkdirSync(join(u, f, ".."), { recursive: true }); writeFileSync(join(u, f), t); };
const citaj = (f: string) => readFileSync(join(kopija, f), "utf8");
const o: Okolina = {
  javi: (p) => { poruke.push(p); },
  npm: (u, ...a) => {
    pozivi.push(a[0]!);
    if (a[0] === pada) throw new Error("Naredba nije uspjela");
    if (a[0] === "ci") pisi(u, "node_modules/paket", readFileSync(join(u, "package-lock.json"), "utf8"));
    else for (const d of ["dist", "dist-most"]) pisi(u, `${d}/index`, readFileSync(join(u, "program"), "utf8"));
  },
};
const objavi = (f: Record<string, string>) => { for (const [k, v] of Object.entries(f)) pisi(izvor, k, v); git(izvor, "add", "-A"); git(izvor, "commit", "-qm", "Nova verzija"); };
const baza = (verzija: number) => { mkdirSync(podaci, { recursive: true }); const db = new DatabaseSync(join(podaci, "ured.sqlite")); db.exec(`pragma user_version = ${verzija}`); db.close(); };
const kopijePodataka = () => (existsSync(join(mapa, "backup")) ? readdirSync(join(mapa, "backup")) : []);

beforeEach(() => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  [izvor, kopija, podaci, poruke, pozivi, pada] = [join(mapa, "izvor"), join(mapa, "kopija"), join(mapa, "podaci"), [], [], ""];
  mkdirSync(izvor);
  git(izvor, "init", "-qb", "main");
  objavi({ program: "1", "package-lock.json": "1", ".gitignore": "node_modules\ndist\ndist-most\n.aldo-nova*\n", "src/sqlite/migrations/ured/001.sql": "", "src/sqlite/migrations/tvrtka/001.sql": "" });
  git(mapa, "clone", "-q", izvor, kopija);
  baza(1);
  pripremi(kopija, o);
  pozivi = [], poruke = [];
});
afterEach(() => {
  expect(readdirSync(kopija).filter((f) => f.startsWith(".aldo-nova"))).toEqual([]);
  rmSync(mapa, { recursive: true });
});

test("bez novosti ništa ne radi, a novu verziju povuče i izgradi", () => {
  expect(azuriraj(kopija, podaci, o)).toBe(false);
  pripremi(kopija, o);
  expect([pozivi, poruke]).toEqual([[], []]);
  objavi({ program: "2" });
  expect(azuriraj(kopija, podaci, o)).toBe(true);
  expect([citaj("program"), citaj("dist/index"), citaj("dist-most/index"), citaj("node_modules/paket"), pozivi]).toEqual(["2", "2", "2", "1", ["run"]]);
  pripremi(kopija, o);
  expect([pozivi, kopijePodataka(), git(kopija, "status", "--short")]).toEqual([["run"], [], ""]);
});

test("nove pakete instalira, a prije nadogradnje baze kopira podatke", () => {
  objavi({ program: "2", "package-lock.json": "2", "src/sqlite/migrations/ured/002.sql": "" });
  expect(azuriraj(kopija, podaci, o)).toBe(true);
  expect([citaj("node_modules/paket"), pozivi, kopijePodataka().length]).toEqual(["2", ["ci", "run"], 1]);
  expect(readdirSync(join(mapa, "backup", kopijePodataka()[0]!))).toEqual(["ured.sqlite"]);
});

test("starije kopije sele u backup, a podaci i ostale mape ostaju", () => {
  for (const f of ["podaci-prije-2026-12-23-1015", "podaci-prije-2026-12-23-1015-2", "backup/podaci-prije-2026-12-23-1015", "podaci-prije-selidbe", "drugi-prije-2026-12-23-1015"]) pisi(mapa, `${f}/znak`, f);
  pisi(mapa, "podaci-prije-2026-12-24-0900", "datoteka");
  const javi = (p: string) => { poruke.push(p); };
  preseliKopije(podaci, javi);
  preseliKopije(podaci, javi);
  expect(kopijePodataka().map((f) => readFileSync(join(mapa, "backup", f, "znak"), "utf8")).sort()).toEqual(["backup/podaci-prije-2026-12-23-1015", "podaci-prije-2026-12-23-1015", "podaci-prije-2026-12-23-1015-2"]);
  expect(readdirSync(mapa).sort()).toEqual(["backup", "drugi-prije-2026-12-23-1015", "izvor", "kopija", "podaci", "podaci-prije-2026-12-24-0900", "podaci-prije-selidbe"]);
  expect([readdirSync(podaci), poruke]).toEqual([["ured.sqlite"], [expect.stringContaining("(2)")]]);
});

test("kad instalacija ili gradnja ne uspije, ostaje postojeća verzija", () => {
  objavi({ program: "2", "package-lock.json": "2" });
  for (pada of ["ci", "run"]) {
    expect(azuriraj(kopija, podaci, o)).toBe(false);
    expect([citaj("program"), citaj("dist/index"), citaj("node_modules/paket"), git(kopija, "status", "--short")]).toEqual(["1", "1", "1", ""]);
    expect(poruke.at(-1)).toContain("Pokrećem postojeću verziju");
  }
  pada = "";
  expect(azuriraj(kopija, podaci, o)).toBe(true);
});

test("ne dira lokalne izmjene, drugu granu ni kopiju bez veze s GitHubom", () => {
  objavi({ program: "2" });
  pisi(kopija, "program", "moje");
  expect(azuriraj(kopija, podaci, o)).toBe(false);
  expect([citaj("program"), poruke.at(-1)]).toEqual(["moje", expect.stringContaining("mijenjane datoteke: program")]);
  git(kopija, "commit", "-qam", "Moje");
  expect(azuriraj(kopija, podaci, o)).toBe(false);
  expect(poruke.at(-1)).toContain("nema na GitHubu");
  git(kopija, "checkout", "-qb", "druga");
  poruke = [];
  expect([azuriraj(kopija, podaci, o), poruke]).toEqual([false, []]);
  git(kopija, "checkout", "-q", "main");
  rmSync(izvor, { recursive: true });
  expect(azuriraj(kopija, podaci, o)).toBe(false);
  expect(poruke.at(-1)).toContain("nema interneta");
  mkdirSync(izvor);
});

test("nakon ručnog git pull sam instalira i gradi", () => {
  objavi({ program: "2", "package-lock.json": "2" });
  git(kopija, "pull", "-q");
  pripremi(kopija, o);
  expect([citaj("dist/index"), citaj("node_modules/paket"), existsSync(join(kopija, "dist/.aldo"))]).toEqual(["2", "2", true]);
});

test("izgradnja i paketi bez oznake računaju se kao zastarjeli, a kad gradnja ne uspije ostaje stara", () => {
  for (const f of ["dist/.aldo", "node_modules/.aldo"]) rmSync(join(kopija, f));
  objavi({ program: "2", "package-lock.json": JSON.stringify({ packages: { "": {}, a: { version: "1" }, b: { version: "1", optional: true } } }) });
  git(kopija, "pull", "-q");
  pada = "ci";
  pripremi(kopija, o);
  expect([citaj("node_modules/paket"), citaj("dist/index"), pozivi, poruke.at(-2)]).toEqual(["1", "2", ["ci", "run"], expect.stringContaining("Pokrećem s onim što već postoji")]);
  pozivi = [], pada = "";
  pisi(kopija, "node_modules/.package-lock.json", JSON.stringify({ packages: { a: { version: "1" } } }));
  pripremi(kopija, o);
  expect([pozivi, existsSync(join(kopija, "node_modules/.aldo"))]).toEqual([[], true]);
  pisi(kopija, "program", "3");
  pripremi(kopija, o);
  pripremi(kopija, o);
  expect([pozivi, citaj("dist/index")]).toEqual([["run"], "3"]);
});

test("pokretanje koje povuče novu verziju ne miješa stare i nove datoteke", () => {
  const src = join(import.meta.dirname, "../src"), dijelovi = ["pokreni.ts", "pripremi.ts", "azuriranje.ts", "izvornost.ts", "kopije.ts"];
  objavi({ "package.json": '{"type":"module"}', "src/server/index.ts": 'console.log("server 1");', ...Object.fromEntries(dijelovi.map((f) => [`src/${f}`, readFileSync(join(src, f), "utf8")])) });
  git(kopija, "pull", "-q");
  objavi({ "src/kopije.ts": `${readFileSync(join(src, "kopije.ts"), "utf8")}\nexport const novo = "server 2";\n`, "src/server/index.ts": 'import { novo } from "../kopije.ts";\nconsole.log(novo);' });
  pisi(mapa, "npm.cjs", 'for (const d of ["dist", "dist-most"]) require("node:fs").mkdirSync(d, { recursive: true });');
  const ispis = execFileSync(process.execPath, ["--no-warnings", "src/pokreni.ts"], { cwd: kopija, encoding: "utf8", env: { ...process.env, npm_execpath: join(mapa, "npm.cjs"), ALDO_PODACI: podaci, ALDO_VRATA: "0", ALDO_AZURIRAJ: "main" } });
  expect(ispis).toContain("Nova verzija je spremna.");
  expect(ispis.trim().split("\n").at(-1)).toBe("server 2");
});
