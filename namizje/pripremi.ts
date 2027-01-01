import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ovdje = import.meta.dirname, aldo = join(ovdje, ".."), program = join(ovdje, "program");
const npm = (mapa: string, ...a: string[]) => execFileSync("npm", a, { cwd: mapa, stdio: "inherit", shell: process.platform === "win32" });
const git = (...a: string[]) => execFileSync("git", a, { cwd: aldo, encoding: "utf8" }).trim();

if (!existsSync(join(aldo, "node_modules"))) npm(aldo, "ci");
npm(aldo, "run", "build");
rmSync(program, { recursive: true, force: true });
for (const d of ["src", "dist", "dist-most", "package.json", "package-lock.json", ".npmrc", "LICENSE"]) cpSync(join(aldo, d), join(program, d), { recursive: true });
npm(program, "ci", "--omit=dev", "--no-audit", "--no-fund");

const { name: _n, scripts: _s, devDependencies: _d, version, ...ostalo } = JSON.parse(readFileSync(join(aldo, "package.json"), "utf8"));
const broj = version.replace(/\d+$/, (n: string) => String(Number(n) + Number(git("rev-list", "--count", "--first-parent", "HEAD"))));
writeFileSync(join(program, "package.json"), JSON.stringify({ name: "aldo", productName: "Aldo", desktopName: "aldo.desktop", version: broj, description: "Knjigovodstvo", author: { name: "Goran Oreški i zajednica", email: "49119892+goreski@users.noreply.github.com" }, homepage: ostalo.repository, main: "namizje/glavni.js", ...ostalo }, null, 2));
npm(ovdje, "exec", "--", "vite", "build");
console.log(`Program ${broj} je složen.`);
