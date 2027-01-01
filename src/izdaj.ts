import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { izdanja, IZVOR, KLJUCEVI } from "./izvornost.ts";

const mapa = resolve(process.argv[2] ?? join(import.meta.dirname, "..")), kljuc = process.env.ALDO_KLJUC_IZDANJA ?? join(homedir(), ".ssh", "aldo-izdanja");
const IZDAVAC = ["-c", "user.name=Goran Oreški", "-c", "user.email=49119892+goreski@users.noreply.github.com"];
const git = (...a: string[]) => execFileSync("git", a, { cwd: mapa, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
const stani = (t: string): never => { console.error(t); process.exit(1); };

if (!KLJUCEVI.length) stani("U src/izvornost.ts još nema javnog ključa. Pogledajte IZDAVANJE.md.");
if (!existsSync(kljuc)) stani(`Ključ za potpis nije u ${kljuc}. Drugo mjesto zadaje se s ALDO_KLJUC_IZDANJA.`);
git("fetch", "--quiet", "origin", "main", "+refs/tags/v*:refs/tags/v*");
if (git("symbolic-ref", "--short", "HEAD") !== "main" || git("status", "--porcelain") || git("rev-parse", "HEAD") !== git("rev-parse", "origin/main"))
  stani("Izdaje se samo grana main bez izmjena, jednaka onoj na GitHubu. Prvo pokrenite git pull.");

const { version } = JSON.parse(readFileSync(join(mapa, "package.json"), "utf8")) as { version: string };
const oznaka = `v${version.replace(/\d+$/, (n) => String(Number(n) + Number(git("rev-list", "--count", "--first-parent", "HEAD"))))}`, commit = git("rev-parse", "HEAD"), prethodno = izdanja(mapa)[0];
if (git("tag", "--list", oznaka)) stani(`Izdanje ${oznaka} već postoji.`);

console.log(`Novo izdanje: ${oznaka}, prethodno: ${prethodno?.oznaka ?? "nema"}\n`);
console.log(git("log", "--first-parent", "--format=%h %s%n        %b", ...(prethodno ? [`${prethodno.commit}..HEAD`] : ["-20"])).split("\n").filter((r) => r.trim() && !/^\s*[A-Z][a-z]+(-[A-Z][a-z]+)+: /.test(r)).join("\n"));
console.log(`\nIzmjene: ${prethodno ? `${IZVOR}/compare/${prethodno.oznaka}...${commit}` : `${IZVOR}/commits/${commit}`}`);
console.log(`Testovi: ${IZVOR}/commit/${commit}/checks`);
const pitanje = createInterface({ input: process.stdin, output: process.stdout }), odgovor = await pitanje.question("\nSvi koji koriste Aldo dobit će ovo izdanje. Potpisati i objaviti? (da/ne) ");
pitanje.close();
if (odgovor.trim().toLowerCase() !== "da") stani("Ništa nije objavljeno.");

execFileSync("git", [...IZDAVAC, "-c", "gpg.format=ssh", "-c", `user.signingkey=${kljuc}`, "tag", "--sign", oznaka, "-m", `Aldo ${oznaka.slice(1)}`, commit], { cwd: mapa, stdio: "inherit" });
if (izdanja(mapa)[0]?.oznaka !== oznaka) {
  git("tag", "--delete", oznaka);
  stani("Potpis ne odgovara ključu u src/izvornost.ts, pa izdanje nije objavljeno.");
}
git("push", "--quiet", "origin", `refs/tags/${oznaka}`);
console.log(`Izdanje ${oznaka} je objavljeno.`);
