import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { azuriraj, type Okolina } from "../src/azuriranje.ts";
import { izdanja, izvornost, provjeri } from "../src/izvornost.ts";

let mapa: string, izvor: string, kopija: string, podaci: string, kljucevi: string[], poruke: string[];
const git = (u: string, ...a: string[]) => execFileSync("git", ["-c", "user.name=Proba", "-c", "user.email=proba@example.com", "-c", "gpg.format=ssh", "-c", "gpg.ssh.program=ssh-keygen", "-c", "commit.gpgsign=false", ...a], { cwd: u, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const pisi = (u: string, f: string, t: string) => { mkdirSync(join(u, f, ".."), { recursive: true }); writeFileSync(join(u, f), t); };
const noviKljuc = (ime: string) => { execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "proba", "-f", join(mapa, ime)]); return readFileSync(join(mapa, `${ime}.pub`), "utf8").trim(); };
const objavi = (program: string) => { pisi(izvor, "src/program", program); git(izvor, "add", "-A"); git(izvor, "commit", "-qm", program); };
const potpisi = (oznaka: string, kljuc = "vlasnik") => git(izvor, "-c", `user.signingkey=${join(mapa, kljuc)}`, "tag", "-s", oznaka, "-m", oznaka);
const izgradi = (u: string) => {
  const p = readFileSync(join(u, "src/program"), "utf8");
  for (const f of ["dist/index", "dist-most/index", "node_modules/paket/index.js"]) pisi(u, f, p);
};
const okolina = (): Okolina => ({ javi: (p) => { poruke.push(p); }, npm: (u, ...a) => { izgradi(u); }, kljucevi });
const potpuna = () => { const n = provjeri(kopija, { izvor, kljucevi, javi: () => {}, pripremi: izgradi }); return n && [n.izdanje.oznaka, n.najnovije.oznaka, n.datoteke]; };

beforeEach(() => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  [izvor, kopija, podaci, poruke] = [join(mapa, "izvor"), join(mapa, "kopija"), join(mapa, "kopija/podaci"), []];
  kljucevi = [noviKljuc("vlasnik")];
  noviKljuc("tudi");
  mkdirSync(izvor);
  git(izvor, "init", "-qb", "main");
  for (const f of ["src/sqlite/migrations/ured/001.sql", "src/sqlite/migrations/tvrtka/001.sql", "package-lock.json"]) pisi(izvor, f, "{}");
  pisi(izvor, ".gitignore", "node_modules\ndist\ndist-most\npodaci*/\n.aldo-nova*\n");
  objavi("jedan\n");
  potpisi("v0.1.1");
  git(mapa, "clone", "-q", izvor, kopija);
  izgradi(kopija);
  pisi(kopija, "podaci/ured", "moje");
});
afterEach(() => rmSync(mapa, { recursive: true }));

test("priznaje samo oznake potpisane ključem vlasnika, pod svojim brojem", () => {
  objavi("dva\n");
  potpisi("v0.1.2", "tudi");
  git(izvor, "tag", "-a", "v0.1.3", "-m", "bez potpisa");
  git(izvor, "tag", "v0.1.4");
  git(izvor, "update-ref", "refs/tags/v9.0.0", git(izvor, "rev-parse", "refs/tags/v0.1.1"));
  const lazna = git(izvor, "cat-file", "tag", "v0.1.1").replace(/^object .+/, `object ${git(izvor, "rev-parse", "HEAD")}`).replace("tag v0.1.1", "tag v0.1.5");
  pisi(mapa, "lazna", `${lazna}\n`);
  git(izvor, "update-ref", "refs/tags/v0.1.5", git(izvor, "hash-object", "-t", "tag", "-w", join(mapa, "lazna")));
  expect(izdanja(izvor, kljucevi).map((i) => i.oznaka)).toEqual(["v0.1.1"]);
  potpisi("v0.1.10");
  expect(izdanja(izvor, kljucevi).map((i) => i.oznaka)).toEqual(["v0.1.10", "v0.1.1"]);
  expect(izdanja(izvor, [])).toEqual([]);
});

test("nova verzija povlači se tek kad je potpisana", () => {
  objavi("dva\n");
  potpisi("v0.1.2", "tudi");
  expect(azuriraj(kopija, podaci, okolina())).toBe(false);
  expect([readFileSync(join(kopija, "src/program"), "utf8"), poruke]).toEqual(["jedan\n", []]);
  git(izvor, "tag", "-d", "v0.1.2");
  potpisi("v0.1.2");
  objavi("tri\n");
  expect(azuriraj(kopija, podaci, okolina())).toBe(true);
  expect(readFileSync(join(kopija, "src/program"), "utf8")).toBe("dva\n");
  kljucevi = [readFileSync(join(mapa, "tudi.pub"), "utf8")];
  expect(azuriraj(kopija, podaci, okolina())).toBe(false);
  expect(poruke.at(-1)).toContain("nema izdanja s ispravnim potpisom");
});

test("brza provjera razlikuje izvorno, nepotpisano i izmijenjeno", () => {
  expect(izvornost(kopija, podaci, [])).toBeNull();
  expect(izvornost(kopija, podaci, kljucevi)).toEqual({ stanje: "izvorno", izdanje: "v0.1.1", datoteke: [] });
  pisi(kopija, "src/program", "jedan\r\n");
  expect(izvornost(kopija, podaci, kljucevi)?.stanje).toBe("izvorno");
  pisi(kopija, "src/program", "drugo\n");
  pisi(kopija, "web/vite.config.js", "");
  git(kopija, "update-index", "--assume-unchanged", "src/program");
  expect(izvornost(kopija, podaci, kljucevi)).toEqual({ stanje: "izmijenjeno", izdanje: "v0.1.1", datoteke: ["promijenjeno: src/program", "dodano: web/vite.config.js"] });
  git(kopija, "add", "-A");
  git(kopija, "commit", "-qm", "Moje");
  git(kopija, "update-index", "--no-assume-unchanged", "src/program");
  git(kopija, "commit", "-qam", "Moje");
  expect(izvornost(kopija, podaci, kljucevi)).toEqual({ stanje: "nepotpisano", datoteke: [] });
});

test("potpuna provjera nalazi izmjene u kodu, sučelju i paketima, i bez gita", () => {
  objavi("dva\n");
  potpisi("v0.1.2");
  expect(potpuna()).toEqual(["v0.1.1", "v0.1.2", []]);
  pisi(kopija, "dist/index", "podmetnuto");
  pisi(kopija, "node_modules/paket/index.js", "podmetnuto");
  pisi(kopija, "node_modules/paket/jos.js", "");
  symlinkSync(join(mapa, "izvor"), join(kopija, "src/veza"));
  rmSync(join(kopija, "dist-most"), { recursive: true });
  expect(potpuna()).toEqual(["v0.1.1", "v0.1.2", ["dodano: src/veza", "promijenjeno: dist/index", "nedostaje: dist-most", "promijenjeno: node_modules/paket/index.js", "dodano: node_modules/paket/jos.js"]]);
  rmSync(kopija, { recursive: true });
  cpSync(izvor, kopija, { recursive: true, filter: (f) => !f.endsWith(".git") });
  izgradi(kopija);
  expect(potpuna()).toEqual(["v0.1.2", "v0.1.2", []]);
  kljucevi = [];
  expect(potpuna()).toBeNull();
});
