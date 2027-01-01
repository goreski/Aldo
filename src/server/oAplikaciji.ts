import { readFileSync } from "node:fs";
import { release, type } from "node:os";
import { IZVORI_ADRESA, ZADANI_IZVOR_ADRESA } from "./adrese/index.ts";

export interface Sustav { mapa: string; baza: string; sheme: string }
export interface Paket { naziv: string; verzija: string; licenca: string }
export interface OAplikaciji { paketi: Paket[]; adrese: { izvor: string; stanje: string | null }; sustav: (Sustav & { node: string; racunalo: string; pokrenuto: string }) | null }

function paketi(): Paket[] {
  try {
    const { packages } = JSON.parse(readFileSync(new URL("../../package-lock.json", import.meta.url), "utf8")) as { packages: Record<string, { version: string; license?: string; dev?: boolean; optional?: boolean; devOptional?: boolean }> };
    return Object.entries(packages).filter(([put, p]) => put && !p.dev && !p.optional && !p.devOptional)
      .map(([put, p]) => ({ naziv: put.split("node_modules/").at(-1)!, verzija: p.version, licenca: p.license ?? "" })).sort((a, b) => a.naziv.localeCompare(b.naziv, "en"));
  } catch { return []; }
}

const pokrenuto = new Date(Date.now() - process.uptime() * 1000).toISOString();
export const oAplikaciji = (administrator: boolean, sustav?: Sustav): OAplikaciji => ({
  paketi: paketi(),
  adrese: { izvor: IZVORI_ADRESA[ZADANI_IZVOR_ADRESA]!.naziv, stanje: IZVORI_ADRESA[ZADANI_IZVOR_ADRESA]!.stanje?.() ?? null },
  sustav: administrator && sustav ? { ...sustav, node: process.versions.node, racunalo: `${type()} ${release()}, ${process.arch}`, pokrenuto } : null,
});
