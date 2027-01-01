import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright-core";

const [program, stara, nove] = process.argv.slice(2) as [string, string, string];
if (!nove) throw new Error("Upotreba: node proba-nadogradnje.ts <program> <stara instalacija> <mapa s novom verzijom>");
const windows = process.platform === "win32", postavke = join(dirname(program), "resources/app-update.yml");
const korisnikove = join(windows ? process.env.LOCALAPPDATA! : process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "Aldo"), zapamceno = join(korisnikove, "nova-verzija.txt");
const podaci = join(mkdtempSync(join(tmpdir(), "aldo-nadogradnja-")), "podaci"), env = { ...process.env as Record<string, string>, ALDO_PODACI: podaci, ...(process.env.ALDO_BEZ_PJESCANIKA && { ELECTRON_DISABLE_SANDBOX: "1" }) };
const NOVA = /^version: (.+)$/m.exec(readFileSync(join(nove, windows ? "latest.yml" : "latest-linux.yml"), "utf8"))![1]!, LOZINKA = "Lozinka za probu 1";
const IZVOR = `provider: generic\nurl: http://127.0.0.1:8123/${NOVA}\nuseMultipleRangeRequest: false\nupdaterCacheDirName: aldo-updater\n`;
const provjeri = (uvjet: unknown, sto: string) => { if (!uvjet) throw new Error(`Nije prošlo: ${sto}`); console.log(`✓ ${sto}`); };
const odspavaj = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function dok(uvjet: () => unknown, sto: string, sekundi = 180): Promise<void> {
  for (let i = 0; i < sekundi * 2; i++) { if (await uvjet()) return; await odspavaj(500); }
  throw new Error(`Nije se dočekalo: ${sto}`);
}

let objavljeno = true, preuzeto = 0;
const izdanja = createServer((z, o) => {
  const [, izdanje, datoteka] = decodeURIComponent(z.url!.split("?")[0]!).split("/"), put = join(izdanje === NOVA ? nove : dirname(stara), basename(datoteka ?? ""));
  if (!objavljeno || !existsSync(put)) return void o.writeHead(404).end();
  const duljina = statSync(put).size, dio = /^bytes=(\d+)-(\d+)$/.exec(z.headers.range ?? ""), od = Number(dio?.[1] ?? 0), do_ = Number(dio?.[2] ?? duljina - 1);
  o.writeHead(dio ? 206 : 200, { "content-length": do_ - od + 1, ...(dio && { "content-range": `bytes ${od}-${do_}/${duljina}` }) });
  createReadStream(put, { start: od, end: do_ }).on("data", (d) => { preuzeto += d.length; }).pipe(o);
}).listen(8123, "127.0.0.1");

const postaviStaru = () => {
  if (windows) { execFileSync(stara, ["/S"]); writeFileSync(postavke, IZVOR); } else copyFileSync(stara, program);
};
const ugasiSve = () => { try { if (windows) execFileSync("taskkill", ["/F", "/T", "/IM", "Aldo.exe"], { stdio: "ignore" }); else execFileSync("pkill", ["-KILL", "-x", "aldo"]); } catch { } };
const zamijenjena = () => (windows ? existsSync(postavke) && readFileSync(postavke, "utf8") !== IZVOR : existsSync(program) && statSync(program).size !== statSync(stara).size);
async function otvori(): Promise<[ElectronApplication, Page, string]> {
  const a = await _electron.launch({ executablePath: program, env, timeout: 120_000 }), p = await a.firstWindow();
  await p.waitForURL(/^http:/, { timeout: 120_000 });
  return [a, p, await a.evaluate(({ app }) => app.getVersion())];
}

const spreman = async () => (await fetch("http://127.0.0.1:4180/api/v1/sjednica").catch(() => null))?.ok;

try {
  rmSync(zapamceno, { force: true });
  postaviStaru();
  objavljeno = false;
  let [a, p, verzija] = await otvori();
  provjeri(verzija !== NOVA, `radi stara verzija ${verzija}`);
  for (const [i, v] of ["Proba", "proba", LOZINKA].entries()) await p.locator("form input").nth(i).fill(v);
  await p.locator("form button.go").click();
  await p.getByText("Testna tvrtka").first().waitFor({ timeout: 60_000 });
  await a.close();

  objavljeno = true;
  preuzeto = 0;
  const pocetak = Date.now();
  spawn(program, [], { env, detached: true, stdio: "ignore" }).unref();
  await dok(zamijenjena, "instalacija pri pokretanju");
  console.log(`  zamijenjena nakon ${Math.round((Date.now() - pocetak) / 1000)} s`);
  await dok(spreman, "pokretanje nove verzije");
  provjeri(preuzeto < 30e6, `pri pokretanju postavila se i otvorila sama za ${Math.round((Date.now() - pocetak) / 1000)} s, a preuzeto je ${Math.round(preuzeto / 1e6)} MB`);
  ugasiSve();
  await odspavaj(3000);
  [a, p, verzija] = await otvori();
  await p.getByText("Testna tvrtka").first().waitFor({ timeout: 60_000 });
  provjeri(verzija === NOVA, `radi ${verzija}, s istim podacima i prijavom`);
  await a.close();

  postaviStaru();
  writeFileSync(zapamceno, NOVA);
  preuzeto = 0;
  [a, p] = await otvori();
  await p.getByText("Testna tvrtka").first().waitFor({ timeout: 60_000 });
  await dok(() => preuzeto > 1e6 || existsSync(join(korisnikove, "../aldo-updater/pending/update-info.json")), "preuzimanje u pozadini");
  await odspavaj(20_000);
  await a.close();
  await dok(zamijenjena, "instalacija nakon zatvaranja");
  provjeri(true, "nova verzija postavi se i kad osoba zatvori Aldo");
} finally {
  ugasiSve();
  izdanja.closeAllConnections();
  izdanja.close();
  await odspavaj(2000);
  rmSync(dirname(podaci), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
