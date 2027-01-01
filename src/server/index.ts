import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Readable } from "node:stream";
import { serve } from "@hono/node-server";
import { odaberiPohranu, opisAdrese, prijediNa } from "../izborBaze.ts";
import { izvornost } from "../izvornost.ts";
import { preseliKopije } from "../kopije.ts";
import { opisBaze, provjeriUred } from "../sqlite/baza.ts";
import { SqliteUred } from "../sqlite/ured.ts";
import { dodajTestnu } from "../testna.ts";
import { pripremiVracanje, zamijeniPodatke } from "../vracanje.ts";
import { aplikacija } from "./aplikacija.ts";
import { redovno } from "./otprema.ts";
import { danas } from "./radnja.ts";
import { Prekrsaj } from "../knjige.ts";
import { upravljanje } from "./radnjeBaze.ts";
import { racunalo } from "./potpisi/potpis.ts";

const mapa = resolve(process.env.ALDO_PODACI ?? "podaci");
const adresa = process.env.ALDO_ADRESA ?? "127.0.0.1";
const vrata = Number(process.env.ALDO_VRATA ?? 4180);
const web = join(import.meta.dirname, "../../dist");
if (!existsSync(join(web, "index.html"))) throw new Error("Sučelje nije izgrađeno. Pokrenite: npm run build");

const lokalno = ["127.0.0.1", "::1", "localhost"].includes(adresa), samoOvo = racunalo.samoOvo = lokalno && process.env.ALDO_HTTPS !== "1";
const program = (process as { parentPort?: { postMessage(p: { url: string; kod: string | null }): void; once(d: "message", f: () => void): void } }).parentPort;
const provjera = program || process.env.ALDO_PAKET === "1" ? null : izvornost(join(import.meta.dirname, "../.."), mapa);
preseliKopije(mapa, (p) => console.log(p));
if (process.platform !== "win32") {
  process.umask(0o077);
  mkdirSync(mapa, { recursive: true });
  for (const m of [mapa, join(dirname(mapa), "backup")])
    try { if (existsSync(m)) chmodSync(m, 0o700); } catch (e) { console.warn(`Pristup mapi ${m} nije ograničen:`, (e as Error).message); }
}
if (!lokalno && process.env.ALDO_HTTPS !== "1") console.warn("Upozorenje: Aldo je otvoren drugim računalima bez HTTPS-a, pa lozinke mrežom putuju nezaštićene. Stavite ga iza HTTPS-a i pokrenite s ALDO_HTTPS=1.");
const testna = process.env.ALDO_TESTNA !== "0";
const pokretanje = program ? "program" : process.env.ALDO_PAKET === "1" ? "server" : "kod";
async function otvori(staroga?: string) {
  const pohrana = await odaberiPohranu(mapa), ured = new SqliteUred(mapa, pohrana);
  await ured.odbaciPrekinute();
  if (testna) await dodajTestnu(ured, danas());
  return { ured, ...(await aplikacija(ured, { kod: staroga ?? null, vrati, podaci: mapa, pokretanje, web, testna, samoOvo, most: join(web, "../dist-most/index.js"), https: process.env.ALDO_HTTPS === "1", sustav: { mapa, ...opisBaze(pohrana) }, izvornost: provjera && { stanje: provjera.stanje, ...(provjera.izdanje && { izdanje: provjera.izdanje }) } })) };
}
let otvoreno = await otvori();
let zamjena: Promise<unknown> = Promise.resolve(), mijenja = false, uTijeku = 0, otprema: Promise<unknown> = Promise.resolve();
const NAJDULJE_CEKA = 30_000;
async function prijedi(nova: string | null, korisnikId: string): Promise<void> {
  if (mijenja) throw new Prekrsaj("KN003", "Prelazak na drugu bazu već je u tijeku");
  mijenja = true;
  const posao = (async () => {
    const rok = Date.now() + NAJDULJE_CEKA;
    let otpremljeno = false;
    void otprema.finally(() => { otpremljeno = true; });
    do await new Promise((r) => setTimeout(r, 50)); while ((uTijeku > 1 || !otpremljeno) && Date.now() < rok);
    if (uTijeku > 1 || !otpremljeno) throw new Prekrsaj("KN003", "Aldo upravo radi nešto drugo. Pokušajte ponovno za koju minutu");
    await otvoreno.ured.zatvori();
    try { await prijediNa(mapa, nova); } finally { otvoreno = await otvori(); }
    await otvoreno.ured.zabiljezi({ korisnikId, tvrtkaId: null, radnja: "baza_prijedi", ulaz: JSON.stringify(nova ? opisAdrese(nova) : { baza: "SQLite" }), greska: null });
  })();
  zamjena = posao.catch(() => {});
  try { await posao; } finally { mijenja = false; }
  console.log(`Podaci su sada u bazi ${(await otvoreno.ured.baza()).naziv}.`);
}
Object.assign(upravljanje, { podaci: mapa, pokretanje, prijedi });
async function vrati(kopija: Readable, kod: string, lozinka?: string): Promise<string[]> {
  const { mapa: pripremljeno, nalaz } = await pripremiVracanje(mapa, kopija, provjeriUred, lozinka);
  const posao = (async () => {
    await otvoreno.ured.zatvori();
    try { zamijeniPodatke(mapa, pripremljeno); } finally { otvoreno = await otvori(kod); }
  })();
  zamjena = posao.catch(() => {});
  await posao;
  console.log("Podaci su vraćeni iz sigurnosne kopije.");
  return nalaz;
}
const { kod } = otvoreno;
const server = serve({ fetch: async (z, o) => {
  await zamjena;
  uTijeku++;
  try { return await otvoreno.app.fetch(z, o); } finally { uTijeku--; }
}, hostname: adresa, port: vrata, serverOptions: { requestTimeout: 3_600_000 } }, () => {
  const url = process.env.ALDO_URL || `http://${adresa === "0.0.0.0" ? "localhost" : adresa}:${vrata}/`;
  console.log(`Aldo radi na ${url}`);
  console.log(`Podaci su u ${mapa}`);
  if (provjera?.stanje === "izvorno") console.log(`Kod je jednak potpisanom izdanju ${provjera.izdanje}`);
  if (provjera?.stanje === "nepotpisano") console.log("Ova verzija nije potpisano izdanje.");
  if (provjera?.stanje === "izmijenjeno") console.log(`Kod je izmijenjen u odnosu na izvornik:\n${provjera.datoteke.slice(0, 20).map((f) => `  ${f}`).join("\n")}`);
  if (kod && !program) console.log(`\nPrvo postavljanje: ${url}#/postavljanje/${kod}`);
  program?.postMessage({ url, kod });
});
server.on("error", (e: NodeJS.ErrnoException) => {
  console.error(e.code === "EADDRINUSE" ? `Vrata ${vrata} su zauzeta. Možda Aldo već radi, ili zadajte druga s ALDO_VRATA.` : e);
  process.exit(1);
});

const otpremi = () => { otprema = zamjena.then(() => redovno(otvoreno.ured)); };
otpremi();
setInterval(() => { if (!mijenja) otpremi(); }, 10 * 60_000).unref();

const ugasi = () => void server.close(async () => {
  await otvoreno.ured.zatvori();
  process.exit(0);
});
for (const s of ["SIGINT", "SIGTERM"] as const) process.once(s, ugasi);
program?.once("message", ugasi);
