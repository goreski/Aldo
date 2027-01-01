import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATOTEKA = "obnova-pristupa.json";
export const OBNOVA_MINUTA = 15;
const otisak = (kod: string) => createHash("sha256").update(kod).digest();

export function izdajKod(podaci: string, sada = Date.now()): string {
  if (!existsSync(podaci)) throw new Error(`Mapa s podacima ne postoji: ${podaci}`);
  const kod = randomBytes(24).toString("base64url"), put = join(podaci, DATOTEKA);
  rmSync(put, { force: true });
  writeFileSync(put, JSON.stringify({ otisak: otisak(kod).toString("base64"), do: sada + OBNOVA_MINUTA * 60_000 }), { flag: "wx", mode: 0o600 });
  return kod;
}

export function vrijediKod(podaci: string, kod: string, sada = Date.now()): boolean {
  try {
    const z = JSON.parse(readFileSync(join(podaci, DATOTEKA), "utf8")) as { otisak: string; do: number }, o = Buffer.from(z.otisak, "base64");
    return o.length === 32 && z.do > sada && timingSafeEqual(o, otisak(kod));
  } catch { return false; }
}
export const potrosiKod = (podaci: string) => rmSync(join(podaci, DATOTEKA), { force: true });
