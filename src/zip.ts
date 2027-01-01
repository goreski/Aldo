import { type FileHandle, open, rename, rm, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32, createDeflateRaw } from "node:zlib";

const NAJVECI = 0xffff_ffff;
const VELIKO = 0xf000_0000;
const SAZETO = /\.(pdf|jpe?g|png|webp|heic|gif|zip|7z|xlsx|docx|p7m|asice)$/i;

type Dijelovi = AsyncIterable<Uint8Array | string> | Iterable<Uint8Array | string>;
interface Zapis { naziv: Buffer; sazeto: boolean; crc: number; velicina: number; uZipu: number; pocetak: number }

const dosVrijeme = (d: Date) => [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()] as const;

export class Zip {
  readonly #d: FileHandle;
  readonly #put: string;
  readonly #zapisi: Zapis[] = [];
  readonly #vrijeme = dosVrijeme(new Date());
  #mjesto = 0;

  private constructor(d: FileHandle, put: string) {
    this.#d = d;
    this.#put = put;
  }

  static async novi(put: string): Promise<Zip> {
    return new Zip(await open(`${put}.dio`, "wx", 0o600), put);
  }

  async #pisi(b: Uint8Array): Promise<void> {
    for (let i = 0; i < b.length;) i += (await this.#d.write(b, i, b.length - i, this.#mjesto + i)).bytesWritten;
    this.#mjesto += b.length;
  }

  async dodajDatoteku(naziv: string, put: string): Promise<void> {
    await this.dodaj(naziv, createReadStream(put, { highWaterMark: 1 << 18 }), (await stat(put)).size);
  }

  async dodaj(naziv: string, sadrzaj: Dijelovi, velicina = 0): Promise<void> {
    const z: Zapis = { naziv: Buffer.from(naziv), sazeto: !SAZETO.test(naziv), crc: 0, velicina: 0, uZipu: 0, pocetak: this.#mjesto }, veliko = velicina >= VELIKO;
    const zaglavlje = () => {
      const b = Buffer.alloc(30 + z.naziv.length + (veliko ? 20 : 0));
      b.writeUInt32LE(0x04034b50, 0);
      this.#zajednicko(b, 4, z, veliko);
      b.writeUInt32LE(veliko ? NAJVECI : z.uZipu, 18);
      b.writeUInt32LE(veliko ? NAJVECI : z.velicina, 22);
      b.writeUInt16LE(z.naziv.length, 26);
      b.writeUInt16LE(veliko ? 20 : 0, 28);
      z.naziv.copy(b, 30);
      if (veliko) dodatak([z.velicina, z.uZipu]).copy(b, 30 + z.naziv.length);
      return b;
    };
    await this.#pisi(zaglavlje());
    const izvor = async function* () {
      for await (const x of sadrzaj) {
        const b = typeof x === "string" ? Buffer.from(x) : x;
        z.crc = crc32(b, z.crc);
        z.velicina += b.length;
        yield b;
      }
    };
    const upis = async (dijelovi: AsyncIterable<Uint8Array>) => {
      for await (const b of dijelovi) {
        await this.#pisi(b);
        z.uZipu += b.length;
      }
    };
    if (z.sazeto) await pipeline(Readable.from(izvor(), { objectMode: false }), createDeflateRaw(), upis);
    else await upis(izvor());
    if (!veliko && (z.velicina > NAJVECI || z.uZipu > NAJVECI)) throw new Error(`Datoteka ${naziv} je prevelika`);
    const kraj = this.#mjesto;
    this.#mjesto = z.pocetak;
    await this.#pisi(zaglavlje());
    this.#mjesto = kraj;
    this.#zapisi.push(z);
  }

  #zajednicko(b: Buffer, i: number, z: Zapis, veliko: boolean): void {
    b.writeUInt16LE(veliko ? 45 : 20, i);
    b.writeUInt16LE(0x0800, i + 2);
    b.writeUInt16LE(z.sazeto ? 8 : 0, i + 4);
    b.writeUInt16LE(this.#vrijeme[0], i + 6);
    b.writeUInt16LE(this.#vrijeme[1], i + 8);
    b.writeUInt32LE(z.crc, i + 10);
  }

  async zavrsi(): Promise<number> {
    const popis = this.#mjesto, n = this.#zapisi.length;
    for (const z of this.#zapisi) {
      const veliki = [z.velicina, z.uZipu, z.pocetak].map((x) => x >= NAJVECI), uz = dodatak([z.velicina, z.uZipu, z.pocetak].filter((_, i) => veliki[i]));
      const b = Buffer.alloc(46);
      b.writeUInt32LE(0x02014b50, 0);
      b.writeUInt16LE(uz.length ? 45 : 20, 4);
      this.#zajednicko(b, 6, z, uz.length > 0);
      b.writeUInt32LE(Math.min(z.uZipu, NAJVECI), 20);
      b.writeUInt32LE(Math.min(z.velicina, NAJVECI), 24);
      b.writeUInt16LE(z.naziv.length, 28);
      b.writeUInt16LE(uz.length, 30);
      b.writeUInt32LE(Math.min(z.pocetak, NAJVECI), 42);
      await this.#pisi(Buffer.concat([b, z.naziv, uz]));
    }
    const velicinaPopisa = this.#mjesto - popis;
    if (n >= 0xffff || popis >= NAJVECI || velicinaPopisa >= NAJVECI) {
      const b = Buffer.alloc(76), kraj64 = this.#mjesto;
      b.writeUInt32LE(0x06064b50, 0);
      b.writeBigUInt64LE(44n, 4);
      b.writeUInt16LE(45, 12);
      b.writeUInt16LE(45, 14);
      b.writeBigUInt64LE(BigInt(n), 24);
      b.writeBigUInt64LE(BigInt(n), 32);
      b.writeBigUInt64LE(BigInt(velicinaPopisa), 40);
      b.writeBigUInt64LE(BigInt(popis), 48);
      b.writeUInt32LE(0x07064b50, 56);
      b.writeBigUInt64LE(BigInt(kraj64), 64);
      b.writeUInt32LE(1, 72);
      await this.#pisi(b);
    }
    const b = Buffer.alloc(22);
    b.writeUInt32LE(0x06054b50, 0);
    b.writeUInt16LE(Math.min(n, 0xffff), 8);
    b.writeUInt16LE(Math.min(n, 0xffff), 10);
    b.writeUInt32LE(Math.min(velicinaPopisa, NAJVECI), 12);
    b.writeUInt32LE(Math.min(popis, NAJVECI), 16);
    await this.#pisi(b);
    await this.#d.sync();
    await this.#d.close();
    await rename(`${this.#put}.dio`, this.#put);
    return this.#mjesto;
  }

  async odustani(): Promise<void> {
    await this.#d.close().catch(() => {});
    await rm(`${this.#put}.dio`, { force: true });
  }
}

function dodatak(brojevi: number[]): Buffer {
  if (!brojevi.length) return Buffer.alloc(0);
  const b = Buffer.alloc(4 + 8 * brojevi.length);
  b.writeUInt16LE(1, 0);
  b.writeUInt16LE(8 * brojevi.length, 2);
  brojevi.forEach((x, i) => b.writeBigUInt64LE(BigInt(x), 4 + 8 * i));
  return b;
}

export async function napraviZip(put: string, sastavi: (z: Zip) => Promise<void>): Promise<number> {
  const z = await Zip.novi(put);
  try {
    await sastavi(z);
    return await z.zavrsi();
  } catch (e) {
    await z.odustani();
    throw e;
  }
}
