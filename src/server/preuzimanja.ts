import { randomBytes } from "node:crypto";
import { createReadStream, rmSync } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

export const VRIJEDI_MINUTA = 10;
interface Pripremljeno { korisnikId: string; put: string; naziv: string; mapa?: string }
const cekaju = new Map<string, Pripremljeno>();

const obrisi = (d: Pripremljeno) => { if (d.mapa) try { rmSync(d.mapa, { recursive: true, force: true }); } catch (e) { console.error(`Mapa ${d.mapa} nije obrisana:`, (e as Error).message); } };

export function ponudi(d: Pripremljeno): string {
  const zeton = randomBytes(32).toString("base64url");
  cekaju.set(zeton, d);
  setTimeout(() => { cekaju.delete(zeton); obrisi(d); }, VRIJEDI_MINUTA * 60_000).unref();
  return zeton;
}
process.on("exit", () => { for (const d of cekaju.values()) obrisi(d); });

export async function preuzmi(zeton: string, korisnikId: string): Promise<{ naziv: string; velicina: number; sadrzaj: ReadableStream } | null> {
  const d = cekaju.get(zeton);
  if (!d || d.korisnikId !== korisnikId) return null;
  const s = await stat(d.put).catch(() => null);
  return s && { naziv: d.naziv, velicina: s.size, sadrzaj: Readable.toWeb(createReadStream(d.put)) as ReadableStream };
}
