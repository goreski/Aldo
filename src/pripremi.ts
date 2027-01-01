import { execFileSync, type ExecFileSyncOptions } from "node:child_process";
import { join, resolve } from "node:path";
import { azuriraj, kopirajPrijeNadogradnje, type Okolina, pripremi, slobodno } from "./azuriranje.ts";
import { KLJUCEVI } from "./izvornost.ts";

const mapa = join(import.meta.dirname, ".."), podaci = resolve(process.env.ALDO_PODACI ?? "podaci");
const okolina: Okolina = {
  javi: (p) => console.log(p),
  kljucevi: process.env.ALDO_AZURIRAJ === "main" ? [] : KLJUCEVI,
  npm: (cwd, ...a) => {
    const o: ExecFileSyncOptions = { cwd, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, NODE_ENV: "" } }, npm = process.env.npm_execpath;
    try {
      if (npm) execFileSync(process.execPath, [npm, ...a], o);
      else execFileSync("npm", a, { ...o, shell: process.platform === "win32" });
    } catch (e) {
      throw new Error(`naredba npm ${a.join(" ")} nije uspjela`, { cause: e });
    }
  },
};

if (await slobodno(Number(process.env.ALDO_VRATA ?? 4180), process.env.ALDO_ADRESA ?? "127.0.0.1")) {
  const nova = process.env.ALDO_AZURIRAJ !== "0" && azuriraj(mapa, podaci, okolina);
  pripremi(mapa, okolina);
  const kopija = nova ? null : kopirajPrijeNadogradnje(podaci, mapa);
  if (kopija) console.log(`Prije nadogradnje podaci su kopirani u ${kopija}`);
}
