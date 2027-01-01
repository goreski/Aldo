import { createReadStream, createWriteStream } from "node:fs";
import { open, rename, rm, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebTok } from "node:stream/web";
import { Decrypter, Encrypter } from "age-encryption";
import { Prekrsaj } from "./knjige.ts";

export const NASTAVAK = ".age";
const POCETAK = "age-encryption.org/v1\n";
const uredi = (lozinka: string) => lozinka.normalize("NFC");
const web = (r: Readable) => Readable.toWeb(r) as unknown as ReadableStream<Uint8Array>;
const izWeba = (r: ReadableStream<Uint8Array>) => Readable.fromWeb(r as unknown as WebTok);

export async function zakljucajDatoteku(izvor: string, cilj: string, lozinka: string): Promise<number> {
  const e = new Encrypter(), dio = `${cilj}.dio`;
  e.setPassphrase(uredi(lozinka));
  try {
    await pipeline(izWeba(await e.encrypt(web(createReadStream(izvor, { highWaterMark: 1 << 18 })))), createWriteStream(dio, { flags: "wx", mode: 0o600, flush: true }));
    await rename(dio, cilj);
    return (await stat(cilj)).size;
  } catch (g) {
    await rm(dio, { force: true });
    throw g;
  }
}

async function jeZakljucana(put: string): Promise<boolean> {
  const d = await open(put);
  try { return (await d.read(Buffer.alloc(POCETAK.length), 0, POCETAK.length, 0)).buffer.equals(Buffer.from(POCETAK)); } finally { await d.close(); }
}

export async function otkljucajKopiju(izvor: string, lozinka: string | undefined): Promise<string> {
  if (!(await jeZakljucana(izvor))) return izvor;
  if (!lozinka) throw new Prekrsaj("KN004", "Kopija je zaključana. Upišite lozinku koja je zadana pri izradi kopije");
  const d = new Decrypter(), cilj = `${izvor}.otkljucano`, citac = createReadStream(izvor, { highWaterMark: 1 << 18 });
  d.addPassphrase(uredi(lozinka));
  try {
    const otvoreno = await d.decrypt(web(citac)).catch((e) => { throw new Prekrsaj("KN004", "Lozinka ne otvara ovu kopiju. Upišite onu koja je zadana pri izradi kopije", { cause: e }); });
    await pipeline(izWeba(otvoreno), createWriteStream(cilj, { flags: "wx", mode: 0o600 }));
  } catch (e) {
    citac.destroy();
    throw e instanceof Prekrsaj || (e as NodeJS.ErrnoException).code ? e : new Prekrsaj("KN004", "Sigurnosna kopija je oštećena ili nije cijela. Preuzmite je ponovno", { cause: e });
  }
  return cilj;
}
