import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { z } from "zod";
import type { Plan } from "./prijenos.ts";
import { type OpisLista, type ProcitanaTablica, procitajTablice, uzorci } from "./programi/predlozi.ts";
import { PROGRAMI } from "./programi/index.ts";
import { Nx1Greska } from "./nexusdb.ts";
import { Necitljivo } from "./tablica.ts";

interface Poslovi {
  tablice: { ulaz: { mapa: string; opisi?: OpisLista[] }; izlaz: ProcitanaTablica[] };
  uzorci: { ulaz: { mapa: string; redaka: number }; izlaz: Awaited<ReturnType<typeof uzorci>> };
  plan: { ulaz: { mapa: string; program: string; tvrtka: string; radna: string }; izlaz: Plan };
}
const POSLOVI: { [K in keyof Poslovi]: (u: Poslovi[K]["ulaz"]) => Promise<Poslovi[K]["izlaz"]> } = {
  tablice: (u) => procitajTablice(u.mapa, u.opisi),
  uzorci: (u) => uzorci(u.mapa, u.redaka),
  plan: async (u) => PROGRAMI[u.program]!.pripremi(u.mapa, u.tvrtka, u.radna),
};

export function uDretvi<K extends keyof Poslovi>(posao: K, ulaz: Poslovi[K]["ulaz"]): Promise<Poslovi[K]["izlaz"]> {
  return new Promise((gotovo, greska) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { posao, ulaz } });
    w.once("message", (m: { ishod: Poslovi[K]["izlaz"] } | { poruka: string }) => ("poruka" in m ? greska(new Necitljivo(m.poruka)) : gotovo(m.ishod)));
    w.once("error", (e) => greska((e as { code?: string }).code === "ERR_WORKER_OUT_OF_MEMORY" ? new Necitljivo("Podaci su preveliki za memoriju ovog računala", { cause: e }) : e));
    w.once("exit", () => greska(new Error("Čitanje je prekinuto")));
  });
}

export function porukaUvoza(e: unknown): string | null {
  if (e instanceof z.ZodError) return e.issues.slice(0, 10).map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
  if ((e as { code?: string } | null)?.code === "ENOSPC") return new Necitljivo("Na disku nema dovoljno mjesta za prijenos").message;
  return e instanceof Necitljivo || e instanceof Nx1Greska || (e instanceof Error && e.constructor === Error && !("code" in e)) ? e.message : null;
}

if (!isMainThread && workerData?.posao in POSLOVI) {
  const { posao, ulaz } = workerData as { posao: keyof Poslovi; ulaz: never };
  POSLOVI[posao](ulaz).then((ishod) => parentPort!.postMessage({ ishod }), (e) => {
    const poruka = porukaUvoza(e);
    if (poruka === null) throw e;
    parentPort!.postMessage({ poruka });
  });
}
