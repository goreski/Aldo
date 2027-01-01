export type Vrijednost = string | number;
export type Upis = Record<string, Record<string, Vrijednost>>;

const KRAJ = 0xfffffffe, SLOBODNO = 0xffffffff, FAT = 0xfffffffd, NAJVISE = 8224;
const Z = { redak: 0x208, prazna: 0x201, prazne: 0xbe, broj: 0x203, rk: 0x27e, rkovi: 0xbd, tekst: 0xfd, formula: 6, list: 0x85, sst: 0xfc, nastavak: 0x3c, extsst: 0xff, izracun: 0x1c1, indeks: 0x20b, dbcell: 0xd7, eof: 10 };

export class NeispravanXls extends Error {}

const pogled = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
function spoji(d: Uint8Array[]): Uint8Array {
  const r = new Uint8Array(d.reduce((a, x) => a + x.length, 0));
  let n = 0;
  for (const x of d) { r.set(x, n); n += x.length; }
  return r;
}

interface Tok { redak: number; naziv: string; sadrzaj: Uint8Array }
interface Spremnik { zaglavlje: Uint8Array; mapa: Uint8Array; tokovi: Tok[] }

function otvoriSpremnik(datoteka: Uint8Array): Spremnik {
  const b = new Uint8Array(datoteka);
  if (b.length < 1024 || pogled(b).getUint32(0) !== 0xd0cf11e0 || pogled(b).getUint16(30, true) !== 9) throw new NeispravanXls("Datoteka nije Excel 97-2003 (.xls)");
  const d = pogled(b), sektor = (n: number) => b.subarray((n + 1) * 512, (n + 2) * 512), fat: number[] = [];
  if (d.getUint32(72, true)) throw new NeispravanXls("Datoteka je prevelika");
  for (let i = 0; i < d.getUint32(44, true); i++) { const s = pogled(sektor(d.getUint32(76 + i * 4, true))); for (let j = 0; j < 128; j++) fat.push(s.getUint32(j * 4, true)); }
  const lanac = (n: number) => { const r: Uint8Array[] = []; for (let s = n; s < SLOBODNO - 5; s = fat[s]!) { if (r.length > fat.length) throw new NeispravanXls("Datoteka je oštećena"); r.push(sektor(s)); } return spoji(r); };
  const mapa = lanac(d.getUint32(48, true)), m = pogled(mapa), tokovi: Tok[] = [];
  for (let o = 0; o < mapa.length; o += 128) {
    const vrsta = mapa[o + 66], velicina = m.getUint32(o + 120, true), duljina = Math.max(m.getUint16(o + 64, true) - 2, 0);
    const naziv = new TextDecoder("utf-16le").decode(mapa.subarray(o, o + duljina));
    if (vrsta !== 2) { if (vrsta === 5 && velicina) throw new NeispravanXls("Datoteka ima male tokove"); continue; }
    if (velicina < 4096) throw new NeispravanXls("Datoteka ima male tokove");
    tokovi.push({ redak: o / 128, naziv, sadrzaj: lanac(m.getUint32(o + 116, true)).slice(0, velicina) });
  }
  return { zaglavlje: b.slice(0, 512), mapa, tokovi };
}

function zatvoriSpremnik({ zaglavlje, mapa, tokovi }: Spremnik): Uint8Array {
  const dijelovi: Uint8Array[] = [], fat: number[] = [], nova = mapa.slice(), h = zaglavlje.slice();
  const dodaj = (x: Uint8Array): number => {
    const prvi = fat.length, n = Math.ceil(x.length / 512), puno = new Uint8Array(n * 512);
    puno.set(x);
    dijelovi.push(puno);
    for (let i = 1; i <= n; i++) fat.push(i === n ? KRAJ : prvi + i);
    return prvi;
  };
  for (const t of tokovi) { const o = t.redak * 128, m = pogled(nova), prvi = dodaj(t.sadrzaj); m.setUint32(o + 116, prvi, true); m.setUint32(o + 120, t.sadrzaj.length, true); }
  const d = pogled(h);
  d.setUint32(48, dodaj(nova), true);
  let n = 0;
  while (n * 128 < fat.length + n) n++;
  if (n > 109) throw new NeispravanXls("Datoteka je prevelika");
  const prviFat = fat.length;
  for (let i = 0; i < n; i++) fat.push(FAT);
  while (fat.length % 128) fat.push(SLOBODNO);
  const zapis = new Uint8Array(fat.length * 4), f = pogled(zapis);
  fat.forEach((x, i) => f.setUint32(i * 4, x, true));
  d.setUint32(44, n, true);
  for (let i = 0; i < 109; i++) d.setUint32(76 + i * 4, i < n ? prviFat + i : SLOBODNO, true);
  return spoji([h, ...dijelovi, zapis]);
}

interface Zapis { vrsta: number; mjesto: number; podaci: Uint8Array }

function zapisi(b: Uint8Array): Zapis[] {
  const d = pogled(b), r: Zapis[] = [];
  for (let p = 0; p + 4 <= b.length;) {
    const n = d.getUint16(p + 2, true);
    if (p + 4 + n > b.length) throw new NeispravanXls("Datoteka je oštećena");
    r.push({ vrsta: d.getUint16(p, true), mjesto: p, podaci: b.subarray(p + 4, p + 4 + n) });
    p += 4 + n;
  }
  return r;
}
function zapis(vrsta: number, podaci: Uint8Array): Uint8Array {
  const r = new Uint8Array(podaci.length + 4), d = pogled(r);
  d.setUint16(0, vrsta, true); d.setUint16(2, podaci.length, true); r.set(podaci, 4);
  return r;
}

function tekstovi(dijelovi: Uint8Array[]): string[] {
  const r: string[] = [];
  let k = 0, p = 8, b = dijelovi[0]!;
  const broj = pogled(b).getUint32(4, true);
  const dalje = () => { b = dijelovi[++k]!; p = 0; if (!b) throw new NeispravanXls("Datoteka je oštećena"); };
  const preskoci = (n: number) => { while (n) { if (p >= b.length) dalje(); const x = Math.min(n, b.length - p); p += x; n -= x; } };
  while (r.length < broj) {
    if (p >= b.length) dalje();
    let n = pogled(b).getUint16(p, true), o = b[p + 2]!, t = "";
    p += 3;
    const oblika = o & 8 ? pogled(b).getUint16(p, true) : 0;
    if (o & 8) p += 2;
    const dodatno = o & 4 ? pogled(b).getUint32(p, true) : 0;
    if (o & 4) p += 4;
    while (n) {
      if (p >= b.length) { dalje(); o = b[p++]!; }
      const siroko = o & 1 ? 2 : 1, x = Math.min(n, Math.floor((b.length - p) / siroko));
      t += new TextDecoder(siroko === 2 ? "utf-16le" : "latin1").decode(b.subarray(p, p + x * siroko));
      p += x * siroko; n -= x;
    }
    preskoci(oblika * 4 + dodatno);
    r.push(t);
  }
  return r;
}

const stupac = (n: number): string => (n > 25 ? stupac(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));
const oznaka = (r: number, s: number) => `${stupac(s)}${r + 1}`;
const izRk = (x: number): number => { const d = new DataView(new ArrayBuffer(8)); let v = x >> 2; if (!(x & 2)) { d.setInt32(4, x & ~3, true); v = d.getFloat64(0, true); } return x & 1 ? v / 100 : v; };

interface List { naziv: string; od: number; do: number }
function raspored(z: Zapis[]): { listovi: List[]; sst: number; krajSst: number } {
  const listovi = z.filter((x) => x.vrsta === Z.list).map((x): List => {
    const d = pogled(x.podaci), n = x.podaci[6]!, od = z.findIndex((y) => y.mjesto === d.getUint32(0, true));
    if (od < 0) throw new NeispravanXls("Datoteka je oštećena");
    return { naziv: new TextDecoder(x.podaci[7]! & 1 ? "utf-16le" : "latin1").decode(x.podaci.subarray(8, 8 + n * (x.podaci[7]! & 1 ? 2 : 1))), od, do: z.findIndex((y, i) => i > od && y.vrsta === Z.eof) };
  });
  const sst = z.findIndex((x) => x.vrsta === Z.sst);
  let krajSst = sst + 1;
  while (z[krajSst]?.vrsta === Z.nastavak) krajSst++;
  if (sst < 0 || !listovi.length) throw new NeispravanXls("Datoteka je oštećena");
  return { listovi, sst, krajSst };
}
function radnaKnjiga(b: Uint8Array) {
  const spremnik = otvoriSpremnik(b), tok = spremnik.tokovi.find((t) => t.naziv === "Workbook");
  if (!tok) throw new NeispravanXls("Datoteka nije Excel 97-2003 (.xls)");
  const z = zapisi(tok.sadrzaj);
  return { spremnik, tok, z, ...raspored(z) };
}

export function procitajXls(b: Uint8Array): Record<string, Record<string, Vrijednost>> {
  const { z, listovi, sst, krajSst } = radnaKnjiga(b), t = tekstovi(z.slice(sst, krajSst).map((x) => x.podaci));
  return Object.fromEntries(listovi.map((l) => {
    const c: Record<string, Vrijednost> = {};
    for (const x of z.slice(l.od, l.do)) {
      const d = pogled(x.podaci), r = x.podaci.length >= 6 ? d.getUint16(0, true) : 0, s = x.podaci.length >= 6 ? d.getUint16(2, true) : 0;
      if (x.vrsta === Z.tekst) c[oznaka(r, s)] = t[d.getUint32(6, true)] ?? "";
      else if (x.vrsta === Z.broj) c[oznaka(r, s)] = d.getFloat64(6, true);
      else if (x.vrsta === Z.rk) c[oznaka(r, s)] = izRk(d.getInt32(6, true));
      else if (x.vrsta === Z.rkovi) for (let i = 0; 4 + i * 6 + 6 <= x.podaci.length - 2; i++) c[oznaka(r, s + i)] = izRk(d.getInt32(6 + i * 6, true));
    }
    return [l.naziv, c];
  }));
}

export function upisiXls(b: Uint8Array, upis: Upis): Uint8Array {
  const { spremnik, tok, z, listovi, sst, krajSst } = radnaKnjiga(b);
  const novi: string[] = [], brojTekstova = pogled(z[sst]!.podaci).getUint32(4, true), indeks = new Map<string, number>();
  const redniTeksta = (t: string) => indeks.get(t) ?? (indeks.set(t, brojTekstova + novi.length), novi.push(t), brojTekstova + novi.length - 1);
  const celija = (r: number, s: number, oblik: number, x: Vrijednost): Uint8Array => {
    const p = new Uint8Array(typeof x === "number" ? 14 : 10), d = pogled(p);
    d.setUint16(0, r, true); d.setUint16(2, s, true); d.setUint16(4, oblik, true);
    if (typeof x === "number") d.setFloat64(6, x, true); else d.setUint32(6, redniTeksta(x), true);
    return zapis(typeof x === "number" ? Z.broj : Z.tekst, p);
  };

  const zamjene = new Map<number, Uint8Array>();
  for (const [naziv, celije] of Object.entries(upis)) {
    const l = listovi.find((x) => x.naziv === naziv), ostalo = new Map(Object.entries(celije));
    if (!l) throw new NeispravanXls(`U obrascu nema lista ${naziv}`);
    for (let i = l.od; i < l.do; i++) {
      const x = z[i]!, d = pogled(x.podaci);
      if (![Z.prazna, Z.broj, Z.rk, Z.tekst, Z.prazne].includes(x.vrsta)) continue;
      const r = d.getUint16(0, true), s = d.getUint16(2, true), n = x.vrsta === Z.prazne ? (x.podaci.length - 6) / 2 : 1;
      if (!Array.from({ length: n }, (_, j) => ostalo.has(oznaka(r, s + j))).some(Boolean)) continue;
      const dijelovi: Uint8Array[] = [];
      for (let j = 0; j < n; j++) {
        const o = oznaka(r, s + j), oblik = d.getUint16(4 + j * 2, true), v = ostalo.get(o);
        if (v === undefined) { const p = new Uint8Array(6), q = pogled(p); q.setUint16(0, r, true); q.setUint16(2, s + j, true); q.setUint16(4, oblik, true); dijelovi.push(zapis(Z.prazna, p)); }
        else { dijelovi.push(celija(r, s + j, oblik, v)); ostalo.delete(o); }
      }
      zamjene.set(i, spoji(dijelovi));
    }
    if (ostalo.size) throw new NeispravanXls(`U obrascu nema polja ${naziv} ${[...ostalo.keys()].join(", ")}`);
  }

  const dodatak: Uint8Array[] = [], mjestaTekstova: { zapis: number; u: number }[] = [];
  let skupljeno: Uint8Array[] = [], duljina = 0;
  const zakljuci = () => { if (duljina) dodatak.push(zapis(Z.nastavak, spoji(skupljeno))); skupljeno = []; duljina = 0; };
  for (const t of novi) {
    const p = new Uint8Array(3 + t.length * 2), d = pogled(p);
    d.setUint16(0, t.length, true); p[2] = 1;
    for (let i = 0; i < t.length; i++) d.setUint16(3 + i * 2, t.charCodeAt(i), true);
    if (p.length > NAJVISE) throw new NeispravanXls("Tekst je predugačak");
    if (duljina + p.length > NAJVISE) zakljuci();
    mjestaTekstova.push({ zapis: dodatak.length, u: duljina + 4 });
    skupljeno.push(p); duljina += p.length;
  }
  zakljuci();
  const upisanihTekstova = Object.values(upis).flatMap((c) => Object.values(c)).filter((x) => typeof x === "string").length;

  const izlaz: Uint8Array[] = [], mjesto = new Map<number, number>();
  let p = 0;
  const pisi = (x: Uint8Array) => { izlaz.push(x); p += x.length; };
  z.forEach((x, i) => {
    if (i === krajSst) {
      const pocetci = dodatak.map((y) => { const o = p; pisi(y); return o; });
      if (x.vrsta === Z.extsst && novi.length) {
        const uSkupini = pogled(x.podaci).getUint16(0, true), dodano = mjestaTekstova.filter((_, j) => (brojTekstova + j) % uSkupini === 0).map((m) => { const e = new Uint8Array(8), d = pogled(e); d.setUint32(0, pocetci[m.zapis]! + m.u, true); d.setUint16(4, m.u, true); return e; });
        mjesto.set(x.mjesto, p);
        pisi(zapis(x.vrsta, spoji([x.podaci, ...dodano])));
        return;
      }
    }
    mjesto.set(x.mjesto, p);
    const podaci = x.podaci.slice(), d = pogled(podaci);
    if (i === sst) { d.setUint32(0, d.getUint32(0, true) + upisanihTekstova, true); d.setUint32(4, brojTekstova + novi.length, true); }
    if (x.vrsta === Z.izracun) d.setUint32(4, 0, true);
    pisi(zamjene.get(i) ?? zapis(x.vrsta, podaci));
  });
  const cijelo = spoji(izlaz), d = pogled(cijelo), novo = (staro: number) => { const n = mjesto.get(staro); if (n === undefined) throw new NeispravanXls("Datoteka je oštećena"); return n; };
  for (const x of z) {
    const tu = novo(x.mjesto) + 4, s = pogled(x.podaci);
    if (x.vrsta === Z.list) d.setUint32(tu, novo(s.getUint32(0, true)), true);
    else if (x.vrsta === Z.indeks) for (let o = 12; o + 4 <= x.podaci.length; o += 4) d.setUint32(tu + o, novo(s.getUint32(o, true)), true);
    else if (x.vrsta === Z.dbcell) {
      const prviRedak = x.mjesto - s.getUint32(0, true);
      d.setUint32(tu, novo(x.mjesto) - novo(prviRedak), true);
      let staro = prviRedak + 20, prije = novo(prviRedak) + 20;
      for (let o = 4; o + 2 <= x.podaci.length; o += 2) { staro += s.getUint16(o, true); const sad = novo(staro); d.setUint16(tu + o, sad - prije, true); prije = sad; }
    }
  }
  tok.sadrzaj = cijelo;
  return zatvoriSpremnik(spremnik);
}
