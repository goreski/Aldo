import { gcm } from "@noble/ciphers/aes.js";
import { hmac } from "@noble/hashes/hmac.js";
import { md5, sha1 } from "@noble/hashes/legacy.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { PORUKA } from "./nema.ts";
import { Odbijeno } from "../../src/ured.ts";

const SAZECI = { md5, sha1, sha256, sha384, sha512 } as const;
const sazetak = (ime: string) => SAZECI[ime.toLowerCase().replace("-", "") as keyof typeof SAZECI] ?? nema();
const bajtovi = (x: string | Uint8Array, oblik: BufferEncoding = "utf8") => (typeof x === "string" ? new Uint8Array(Buffer.from(x, oblik)) : new Uint8Array(x));
function nema(): never { throw new Odbijeno(PORUKA); }

const racun = (h: { update(b: Uint8Array): unknown; digest(): Uint8Array }) => ({
  update(x: string | Uint8Array, oblik?: BufferEncoding) { h.update(bajtovi(x, oblik)); return this; },
  digest(oblik?: BufferEncoding) { const b = Buffer.from(h.digest()); return oblik ? b.toString(oblik) : b; },
});
export const createHash = (ime: string) => racun(sazetak(ime).create());
export const createHmac = (ime: string, kljuc: string | Uint8Array) => racun(hmac.create(sazetak(ime), bajtovi(kljuc)));

export const randomBytes = (n: number) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i += 65_536) crypto.getRandomValues(b.subarray(i, i + 65_536)); return b; };
export const randomUUID = () => crypto.randomUUID();
export function randomInt(od: number, doBroja?: number): number {
  const [a, b] = doBroja === undefined ? [0, od] : [od, doBroja], raspon = b - a, granica = 2 ** 32 - (2 ** 32 % raspon);
  for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]!; if (x < granica) return a + (x % raspon); }
}
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) throw new RangeError("Input buffers must have the same byte length");
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i]! ^ b[i]!;
  return r === 0;
}
export function scrypt(lozinka: string, sol: Uint8Array, duljina: number, o: { N: number; r: number; p: number }, gotovo: (e: Error | null, k?: Buffer) => void): void {
  scryptAsync(bajtovi(lozinka), bajtovi(sol), { N: o.N, r: o.r, p: o.p, dkLen: duljina }).then((k) => gotovo(null, Buffer.from(k)), gotovo);
}

const sifra = (kljuc: Uint8Array, iv: Uint8Array, otkljucaj: boolean) => {
  const dijelovi: Uint8Array[] = [];
  let uz: Uint8Array | undefined, oznaka = new Uint8Array(0);
  return {
    setAAD(b: Uint8Array) { uz = bajtovi(b); return this; },
    setAuthTag(b: Uint8Array) { oznaka = bajtovi(b); return this; },
    getAuthTag: () => Buffer.from(oznaka),
    update(x: string | Uint8Array, oblik?: BufferEncoding) { dijelovi.push(bajtovi(x, oblik)); return Buffer.alloc(0); },
    final() {
      const c = gcm(bajtovi(kljuc), bajtovi(iv), uz), sve = new Uint8Array(Buffer.concat(dijelovi));
      if (otkljucaj) return Buffer.from(c.decrypt(new Uint8Array(Buffer.concat([sve, oznaka]))));
      const r = c.encrypt(sve);
      oznaka = r.slice(-16);
      return Buffer.from(r.subarray(0, -16));
    },
  };
};
export const createCipheriv = (vrsta: string, k: Uint8Array, iv: Uint8Array) => (vrsta === "aes-256-gcm" ? sifra(k, iv, false) : nema());
export const createDecipheriv = (vrsta: string, k: Uint8Array, iv: Uint8Array) => (vrsta === "aes-256-gcm" ? sifra(k, iv, true) : nema());

export const sign = nema, verify = nema, createPrivateKey = nema, createPublicKey = nema, constants = {};
export class X509Certificate { constructor() { nema(); } }
