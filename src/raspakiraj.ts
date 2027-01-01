import { createReadStream, createWriteStream, mkdirSync } from "node:fs";
import { type FileHandle, open } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32, createInflateRaw } from "node:zlib";

export interface PorukeZipa { nijeZip: () => Error; ostecen: (uzrok?: unknown) => Error }

interface Zapis { naziv: string; sazeto: boolean; crc: number; uZipu: number; velicina: number; pocetak: number }

async function popis(d: FileHandle, { nijeZip, ostecen }: PorukeZipa): Promise<Zapis[]> {
  const { size } = await d.stat();
  const citaj = async (mjesto: number, koliko: number) => {
    if (mjesto < 0 || koliko < 0 || mjesto + koliko > size) throw ostecen();
    const b = Buffer.alloc(koliko);
    for (let i = 0; i < koliko;) { const { bytesRead } = await d.read(b, i, koliko - i, mjesto + i); if (!bytesRead) throw ostecen(); i += bytesRead; }
    return b;
  };
  if (size < 22 || (await citaj(0, 4)).readUInt32LE() !== 0x04034b50) throw nijeZip();
  const rep = await citaj(Math.max(0, size - 65_557), Math.min(size, 65_557)), k = rep.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (k < 0 || k + 22 > rep.length) throw ostecen();
  let n = rep.readUInt16LE(k + 10), duljina = rep.readUInt32LE(k + 12), pocetak = rep.readUInt32LE(k + 16);
  if (k >= 20 && rep.readUInt32LE(k - 20) === 0x07064b50) {
    const b = await citaj(Number(rep.readBigUInt64LE(k - 12)), 56);
    [n, duljina, pocetak] = [32, 40, 48].map((i) => Number(b.readBigUInt64LE(i))) as [number, number, number];
  }
  const b = await citaj(pocetak, duljina), zapisi: Zapis[] = [];
  try {
    for (let i = 0; zapisi.length < n;) {
      if (b.readUInt32LE(i) !== 0x02014b50) throw new Error();
      const [zaNaziv, zaDodatak, zaOpis] = [28, 30, 32].map((x) => b.readUInt16LE(i + x)) as [number, number, number], od = i + 46 + zaNaziv;
      const brojevi = [24, 20, 42].map((x) => b.readUInt32LE(i + x));
      for (let j = od; j < od + zaDodatak; j += 4 + b.readUInt16LE(j + 2))
        if (b.readUInt16LE(j) === 1) for (let x = 0, m = j + 4; x < 3; x++) if (brojevi[x] === 0xffff_ffff) { brojevi[x] = Number(b.readBigUInt64LE(m)); m += 8; }
      const nacin = b.readUInt16LE(i + 10);
      if (nacin !== 0 && nacin !== 8) throw new Error();
      zapisi.push({ naziv: b.toString("utf8", i + 46, od), sazeto: nacin === 8, crc: b.readUInt32LE(i + 16), velicina: brojevi[0]!, uZipu: brojevi[1]!, pocetak: brojevi[2]! });
      i = od + zaDodatak + zaOpis;
    }
  } catch (e) { throw ostecen(e); }
  for (const z of zapisi) { const g = await citaj(z.pocetak, 30); z.pocetak += 30 + g.readUInt16LE(26) + g.readUInt16LE(28); }
  return zapisi;
}

export async function raspakiraj(zip: string, cilj: string, poruke: PorukeZipa, odaberi: (nazivi: string[]) => string[]): Promise<void> {
  const d = await open(zip);
  let zapisi: Zapis[];
  try { zapisi = await popis(d, poruke); } finally { await d.close(); }
  const uzmi = new Set(odaberi(zapisi.map((z) => z.naziv)));
  for (const z of zapisi.filter((x) => uzmi.has(x.naziv))) {
    const put = join(cilj, z.naziv);
    let crc = 0, velicina = 0;
    mkdirSync(dirname(put), { recursive: true });
    const provjera = new Transform({ transform(b: Buffer, _, dalje) {
      crc = crc32(b, crc);
      dalje((velicina += b.length) > z.velicina ? poruke.ostecen() : null, b);
    } });
    const izvor = z.uZipu ? createReadStream(zip, { start: z.pocetak, end: z.pocetak + z.uZipu - 1 }) : Readable.from([]), upis = createWriteStream(put, { flags: "wx", mode: 0o600, flush: true });
    try {
      await (z.sazeto ? pipeline(izvor, createInflateRaw(), provjera, upis) : pipeline(izvor, provjera, upis));
    } catch (e) {
      throw String((e as NodeJS.ErrnoException).code).startsWith("Z_") ? poruke.ostecen(e) : e;
    }
    if (crc !== z.crc || velicina !== z.velicina) throw poruke.ostecen();
  }
}
