import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { izborBaze, odaberiPohranu } from "../izborBaze.ts";
import { SqliteUred } from "../sqlite/ured.ts";
import { prenesi, sazmi } from "./prijenos.ts";
import { PROGRAMI } from "./programi/index.ts";

const UPUTA = `Prenosi knjige jedne tvrtke iz drugog programa u Aldo, kao novu tvrtku. Stari program samo čita.

npm run uvoz -- --program ipos --mapa MAPA --tvrtka partner5 --naziv "Naziv d.o.o." --oib 12345678901 --korisnik KORISNICKO_IME

Programi:
${Object.entries(PROGRAMI).map(([k, p]) => `  ${k.padEnd(8)} ${p.naziv} (${p.mapa})`).join("\n")}

Aldovi podaci su u mapi ALDO_PODACI, a bez nje u mapi "podaci".`;

const { values: a } = parseArgs({ options: Object.fromEntries(["program", "mapa", "tvrtka", "naziv", "oib", "korisnik"].map((k) => [k, { type: "string" as const }])) }) as { values: Record<string, string | undefined> };
const program = a.program && Object.hasOwn(PROGRAMI, a.program) ? PROGRAMI[a.program]! : prekini(UPUTA), podaci = resolve(process.env.ALDO_PODACI ?? "podaci");
if (!a.mapa) prekini(UPUTA);
if (program.tvrtke && !a.tvrtka) prekini(`Navedite --tvrtka. U mapi su: ${program.tvrtke(a.mapa).join(", ") || "nijedna"}`);
if (!a.naziv || !a.korisnik) prekini(UPUTA);
if (!izborBaze(podaci).adresa && !existsSync(join(podaci, "ured.sqlite"))) prekini(`U mapi ${podaci} nema Aldovih podataka. Najprije pokrenite Aldo i izradite administratora.`);

const radna = mkdtempSync(join(tmpdir(), "aldo-uvoz-"));
process.on("exit", () => rmSync(radna, { recursive: true, force: true }));
const plan = await Promise.resolve().then(() => program.pripremi(a.mapa!, a.tvrtka ?? "", radna)).catch((e: Error) => prekini(`${e.message}\nNišta nije upisano.`));
const ured = new SqliteUred(podaci, await odaberiPohranu(podaci));
let ishod: string[] = [];
try {
  const osoba = (await ured.korisnici()).find((k) => k.korisnickoIme === a.korisnik && k.vrsta === "osoba");
  if (!osoba) ishod = [`Korisnik ${a.korisnik} ne postoji`];
  else if (!osoba.administrator) ishod = ["Novu tvrtku smije dodati samo administrator"];
  else {
    const r = await prenesi(ured, plan, osoba.id, { naziv: a.naziv, oib: a.oib });
    if ("razlike" in r) ishod = r.razlike.map((x) => `Razlika: ${x}`);
  }
} catch (e) {
  ishod = [(e as Error).message];
} finally {
  await ured.zatvori();
}
if (ishod.length) prekini([...ishod, "Prijenos nije prihvaćen i ništa nije spremljeno."].join("\n"));

const z = sazmi(plan);
console.log(`Temeljnica: ${z.temeljnica}, partnera: ${z.partnera}, konta: ${z.konta}`);
if ("baza" in plan) console.log(`Računa: ${z.racuna}, dokumenata: ${z.dokumenata}`);
else console.log(`Prijava PDV-a: ${z.pdv}, izvješća JOPPD: ${z.joppd}, sredstava: ${z.sredstava}`);
for (const x of plan.napomene) console.log(`Napomena: ${x}`);
console.log(`Prijenos se slaže sa starim programom. Usporedba na dan: ${z.provjera.join(", ") || "nema knjiženja"}`);
if (!("baza" in plan)) console.log("Dokumenti svih godina su na ekranu Prijenos.");

function prekini(poruka: string): never {
  console.error(poruka);
  process.exit(1);
}
