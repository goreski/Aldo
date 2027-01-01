export interface Cvor {
  oznaka: number;
  sve: Uint8Array;
  sadrzaj: Uint8Array;
  djeca: Cvor[];
}

const NAJDUBLJE = 40;

export function procitajDer(b: Uint8Array, od = 0, dubina = 0): Cvor {
  if (dubina > NAJDUBLJE) throw new Error("DER je preduboko ugniježđen");
  const oznaka = bajt(b, od), prvi = bajt(b, od + 1);
  let i = od + 2, duljina = prvi;
  const djeca: Cvor[] = [], slozen = (oznaka & 0x20) !== 0;
  if (prvi === 0x80) {
    if (!slozen) throw new Error("Neispravan DER");
    while (bajt(b, i) || bajt(b, i + 1)) { const c = procitajDer(b, i, dubina + 1); djeca.push(c); i += c.sve.length; }
    return { oznaka, sve: b.subarray(od, i + 2), sadrzaj: b.subarray(od + 2, i), djeca };
  }
  if (prvi > 0x80) {
    if (prvi > 0x84) throw new Error("Neispravan DER");
    duljina = 0;
    for (let n = prvi & 0x7f; n; n--) duljina = duljina * 256 + bajt(b, i++);
  }
  const kraj = i + duljina;
  if (kraj > b.length) throw new Error("DER je prekinut");
  if (slozen) for (let j = i; j < kraj;) { const c = procitajDer(b.subarray(0, kraj), j, dubina + 1); djeca.push(c); j += c.sve.length; }
  return { oznaka, sve: b.subarray(od, kraj), sadrzaj: b.subarray(i, kraj), djeca };
}
function bajt(b: Uint8Array, i: number): number {
  const x = b[i];
  if (x === undefined) throw new Error("DER je prekinut");
  return x;
}

export function der(oznaka: number, ...dijelovi: Uint8Array[]): Uint8Array {
  const n = dijelovi.reduce((a, d) => a + d.length, 0), duljina: number[] = [];
  for (let x = n; x; x >>>= 8) duljina.unshift(x & 0xff);
  return Buffer.concat([Buffer.from(n < 0x80 ? [oznaka, n] : [oznaka, 0x80 | duljina.length, ...duljina]), ...dijelovi]);
}
export const niz = (...d: Uint8Array[]) => der(0x30, ...d);
export const skup = (...d: Uint8Array[]) => der(0x31, ...d.sort(Buffer.compare));
export const oktet = (b: Uint8Array) => der(0x04, b);
export const NISTA = der(0x05);
export const broj = (n: number) => der(0x02, Uint8Array.of(n));
export function oid(t: string): Uint8Array {
  const [a, b, ...ostalo] = t.split(".").map(Number) as [number, number, ...number[]], bajtovi = [a * 40 + b];
  for (const n of ostalo) {
    const d = [n % 128];
    for (let x = Math.floor(n / 128); x; x = Math.floor(x / 128)) d.unshift((x % 128) | 0x80);
    bajtovi.push(...d);
  }
  return der(0x06, Uint8Array.from(bajtovi));
}
export const jeOid = (c: Cvor | undefined, t: string) => !!c && Buffer.compare(c.sve, oid(t)) === 0;
