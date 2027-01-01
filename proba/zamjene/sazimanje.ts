import { Deflate, Inflate } from "fflate";
import { Transform } from "./tokovi.ts";

const TABLICA = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
export function crc32(b: Uint8Array | string, pocetni = 0): number {
  let c = ~pocetni;
  for (const x of typeof b === "string" ? new TextEncoder().encode(b) : b) c = TABLICA[(c ^ x) & 255]! ^ (c >>> 8);
  return ~c >>> 0;
}

const tok = (Vrsta: typeof Deflate | typeof Inflate) => () => {
  const v = new (Vrsta as typeof Inflate)();
  const radi = (t: any, b: Uint8Array, kraj: boolean, dalje: (e?: Error | null) => void) => {
    v.ondata = (d) => { if (d.length) t.push(Buffer.from(d)); };
    try { v.push(new Uint8Array(b), kraj); dalje(); } catch (e) { dalje(Object.assign(e as Error, { code: "Z_DATA_ERROR" })); }
  };
  return new Transform({
    transform(this: any, b: Uint8Array, _: string, dalje: (e?: Error | null) => void) { radi(this, b, false, dalje); },
    flush(this: any, dalje: (e?: Error | null) => void) { radi(this, new Uint8Array(0), true, dalje); },
  });
};
export const createDeflateRaw = tok(Deflate), createInflateRaw = tok(Inflate);
