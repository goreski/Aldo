import { type MessagePort, workerData } from "node:worker_threads";
import pg from "pg";

const { signal, vrata } = workerData as { signal: Int32Array; vrata: MessagePort };
const klijenti = new Map<number, pg.Client>();
const broj = (t: string) => Number(t), vrste: Record<number, (t: string) => unknown> = { 16: (t) => (t === "t" ? 1 : 0), 20: broj, 21: broj, 23: broj, 700: broj, 701: broj, 1700: broj, 17: (t) => new Uint8Array(Buffer.from(t.slice(2), "hex")) };
const types = { getTypeParser: (oid: number) => vrste[oid] ?? ((t: string) => t) } as pg.CustomTypesConfig;

export type Zahtjev = { id: number } & ({ sto: "spoji"; url: string } | { sto: "zatvori" } | { sto: "upit"; sql: string; parametri: unknown[] | null });
export type Odgovor = { redovi: Record<string, unknown>[]; promjena: number } | { greska: string; kod: string | null };

async function izvrsi(z: Zahtjev): Promise<Odgovor> {
  if (z.sto === "spoji") {
    const k = new pg.Client({ connectionString: z.url, types, application_name: "Aldo", connectionTimeoutMillis: 10_000, keepAlive: true });
    k.on("error", () => klijenti.delete(z.id));
    k.on("end", () => klijenti.delete(z.id));
    await k.connect();
    klijenti.set(z.id, k);
    return { redovi: [], promjena: 0 };
  }
  const k = klijenti.get(z.id);
  if (z.sto === "zatvori") { await k?.end(); return { redovi: [], promjena: 0 }; }
  if (!k) return { greska: "Veza s bazom je prekinuta", kod: "08006" };
  const r = z.parametri ? await k.query(z.sql, z.parametri) : await k.query(z.sql), zadnji = Array.isArray(r) ? r.at(-1) : r;
  return { redovi: zadnji.rows, promjena: zadnji.rowCount ?? 0 };
}

vrata.on("message", async (z: Zahtjev) => {
  let o: Odgovor;
  try { o = await izvrsi(z); } catch (e) { o = { greska: (e as Error).message || String((e as { code?: string }).code), kod: (e as { code?: string }).code ?? null }; }
  vrata.postMessage(o);
  Atomics.add(signal, 0, 1);
  Atomics.notify(signal, 0);
});
