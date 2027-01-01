import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright-core";
import { kodZa, vremenskiKorak } from "../src/server/dvokorak.ts";

const [program, slike = "slike"] = process.argv.slice(2);
if (!program) throw new Error("Upotreba: node proba.ts <program> <mapa za slike>");
const podaci = join(mkdtempSync(join(tmpdir(), "aldo-proba-")), "podaci");
mkdirSync(slike, { recursive: true });
const provjeri = (uvjet: unknown, sto: string) => { if (!uvjet) throw new Error(`Nije prošlo: ${sto}`); console.log(`✓ ${sto}`); };

const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj
4 0 obj<</Length 42>>stream
BT /F 24 Tf 20 100 Td (Proba Alda) Tj ET  
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>`;

async function otvori(mapa = podaci): Promise<[ElectronApplication, Page]> {
  const a = await _electron.launch({ executablePath: program, args: process.env.ALDO_BEZ_PJESCANIKA ? ["--no-sandbox"] : [], env: { ...process.env as Record<string, string>, ALDO_PODACI: mapa }, timeout: 120_000 });
  const p = await a.firstWindow();
  await p.waitForURL(/^http:/, { timeout: 120_000 });
  return [a, p];
}

let [a, p] = await otvori();
async function prijavi(): Promise<void> {
  await p.getByLabel("Korisničko ime").fill("proba", { timeout: 60_000 });
  await p.getByLabel("Lozinka").fill("Lozinka za probu 1");
  await p.locator("form button.go").click();
  await p.getByText("Testna tvrtka").first().waitFor({ timeout: 60_000 });
}
try {
  await p.locator("input").first().waitFor();
  await p.screenshot({ path: join(slike, "prvo-pokretanje.png") });
  provjeri(p.url().includes("#/postavljanje/"), "prvo pokretanje otvara izradu administratora");
  const polja = p.locator("form input");
  for (const [i, v] of ["Proba", "proba", "Lozinka za probu 1"].entries()) await polja.nth(i).fill(v);
  await p.locator("form button.go").click();
  await p.getByText("Testna tvrtka").first().waitFor({ timeout: 60_000 });
  await p.screenshot({ path: join(slike, "nakon-prijave.png") });
  provjeri(true, "administrator je izrađen, a testna tvrtka dodana");

  const prosirenje = await p.evaluate(async () => { const o = await fetch("/api/v1/aldo.mcpb"); return o.ok && (await o.text()).startsWith("PK"); });
  provjeri(prosirenje, "proširenje za Claude može se preuzeti");
  const slika = await p.evaluate(async (pdf) => {
    const [t] = await (await fetch("/api/v1/tvrtke")).json(), put = `/api/v1/tvrtke/${t.id}/dokumenti`;
    const d = await (await fetch(`${put}?naziv=proba.pdf`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: pdf })).json();
    const o = await fetch(`${put}/${d.dokumentId}/slika/1`);
    return `${o.status} ${o.headers.get("content-type")} ${(await o.arrayBuffer()).byteLength > 1000}`;
  }, PDF);
  provjeri(slika === "200 image/jpeg true", `PDF se prikazuje (${slika})`);
  await a.close();
  provjeri(readdirSync(podaci).includes("ured.sqlite") && !readdirSync(podaci).some((f) => f.endsWith("-wal")), "baza je uredno zatvorena");
  [a, p] = await otvori();
  await p.getByText("Testna tvrtka").first().waitFor({ timeout: 60_000 });
  provjeri(true, "nakon ponovnog pokretanja podaci su ostali");

  const kopija = await p.evaluate(async () => {
    const zovi = async (put: string, tijelo: object) => (await fetch(`/api/v1${put}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(tijelo) })).json();
    const { zeton } = await zovi("/kopija", { mojaLozinka: "Lozinka za probu 1", lozinka: "sedam plavih čamaca" });
    return (await (await fetch(`/api/v1/preuzimanja/${zeton}`)).text()).slice(0, 21);
  });
  provjeri(kopija === "age-encryption.org/v1", "sigurnosna kopija je zaključana");

  await p.goto(new URL("/#/upute/odrzavanje", p.url()).href);
  const [mala] = await Promise.all([a.waitForEvent("window"), p.locator("a.slika-uputa").first().click()]);
  await mala.waitForLoadState();
  provjeri(mala.url().startsWith("http://127.0.0.1"), "slika iz uputa otvara se u prozoru programa");
  await mala.close();

  const preuzeto = join(podaci, "../preuzeto.zip.age");
  await a.evaluate(({ session }, put) => { session.defaultSession.on("will-download", (_, d) => d.setSavePath(put)); }, preuzeto);
  await p.goto(new URL("/#/o-aplikaciji", p.url()).href);
  await p.getByRole("button", { name: "Napravi sigurnosnu kopiju" }).click();
  for (const [naziv, v] of [["Lozinka kopije, barem 10 znakova", "sedam plavih čamaca"], ["Ponovite lozinku kopije", "sedam plavih čamaca"], ["Vaša lozinka za Aldo", "Lozinka za probu 1"]] as const) await p.getByLabel(naziv).fill(v);
  await p.getByRole("button", { name: "Napravi kopiju", exact: true }).click();
  await p.getByRole("link", { name: "Preuzmi kopiju" }).click();
  for (let i = 0; i < 100 && !(existsSync(preuzeto) && statSync(preuzeto).size > 1000); i++) await p.waitForTimeout(100);
  provjeri(existsSync(preuzeto), "kopija se preuzima gumbom");
  await a.close();
  [a, p] = await otvori(join(podaci, "../drugo/podaci"));
  await p.context().clearCookies();
  await p.getByRole("button", { name: "Već imam Aldo, vrati iz kopije" }).click();
  await p.locator("input[type=file]").setInputFiles(preuzeto);
  await p.getByLabel("Lozinka kopije").fill("sedam plavih čamaca");
  await p.screenshot({ path: join(slike, "vracanje.png") });
  await p.getByRole("button", { name: "Vrati podatke" }).click();
  await prijavi();
  provjeri(true, "kopija je vraćena u prazan Aldo, uz istu prijavu");
  await a.close();
  [a, p] = await otvori();
  await prijavi();
  if (process.env.ALDO_PROBA_BAZA) {
    const u = new URL(process.env.ALDO_PROBA_BAZA), klijenti = () => p.evaluate(async () => (await (await fetch("/api/v1/tvrtke")).json()).length);
    const prijedi = (nova: object) => p.evaluate(async (nova) => {
      const o = await fetch("/api/v1/baza", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mojaLozinka: "Lozinka za probu 1", nova }) });
      return `${o.status} ${await o.text()} ${(await (await fetch("/api/v1/baza")).json()).naziv}`;
    }, nova);
    const tamo = await prijedi({ vrsta: "postgres", posluzitelj: u.hostname, vrata: u.port || 5432, baza: u.pathname.slice(1), korisnik: u.username, lozinka: decodeURIComponent(u.password), sifrirano: false });
    provjeri(tamo.includes("null PostgreSQL") && await klijenti() === 1, `prelazak na PostgreSQL (${tamo})`);
    await a.close();
    [a, p] = await otvori();
    await p.getByText("Testna tvrtka").first().waitFor({ timeout: 60_000 });
    provjeri(true, "i nakon ponovnog pokretanja koristi se PostgreSQL");
    const natrag = await prijedi({ vrsta: "sqlite" });
    provjeri(natrag.includes("null SQLite") && await klijenti() === 1, `povratak na SQLite (${natrag})`);
  }
  const { tajna } = await p.evaluate(async () => (await fetch("/api/v1/ja/dvokorak/pocni", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mojaLozinka: "Lozinka za probu 1" }) })).json());
  const ukljuceno = await p.evaluate(async (kod) => (await fetch("/api/v1/ja/dvokorak/ukljuci", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kod }) })).status, kodZa(tajna, vremenskiKorak(Date.now())));
  provjeri(ukljuceno === 200 && existsSync(`${podaci}.kljuc`), "drugi korak je uključen, a njegova tajna šifrirana");
  await a.evaluate(({ dialog, Menu }) => {
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as unknown as typeof dialog.showMessageBox;
    Menu.getApplicationMenu()!.getMenuItemById("obnova")!.click();
  });
  await p.waitForURL(/#\/obnova\//);
  for (const i of [0, 1]) await p.locator("form input[type=password]").nth(i).fill("tri zelena bicikla");
  await p.screenshot({ path: join(slike, "obnova-pristupa.png") });
  await p.locator("form button.go").click();
  await p.waitForURL(/#\/sigurnost/);
  provjeri((await p.evaluate(async () => (await (await fetch("/api/v1/sjednica")).json()).korisnik))?.dvokorak === undefined, "pristup se obnavlja iz izbornika, bez mobitela");
  await a.close();
} catch (e) {
  await p.screenshot({ path: join(slike, "greska.png") }).catch(() => {});
  await a.close().catch(() => {});
  throw e;
} finally {
  rmSync(join(podaci, ".."), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
