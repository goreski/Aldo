import { ispisiDatum } from "../../datum.ts";
import type { X509Certificate } from "node:crypto";
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString } from "@cantoo/pdf-lib";
import { Necitljivo } from "../../uvoz/tablica.ts";
import { noviPapir } from "../../obrasci/papir.ts";
import { provjeriCms, sastaviCms, sha256, zaPotpis } from "./cms.ts";
import { imeIz } from "./potpis.ts";

export const OZNAKA = { w: 200, h: 54 } as const;
export interface Mjesto { stranica: number; x: number; y: number }

const n = PDFName.of, RUPA = 9_999_999_999;

async function otvori(pdf: Uint8Array): Promise<PDFDocument> {
  let d: PDFDocument;
  try { d = await PDFDocument.load(pdf, { forIncrementalUpdate: true, updateMetadata: false, ignoreEncryption: true }); } catch (e) { throw new Necitljivo("PDF je oštećen i ne može se pročitati", { cause: e }); }
  if (d.isEncrypted) throw new Necitljivo("PDF je zaštićen lozinkom, pa se ne može potpisati");
  return d;
}

export async function potpisiPdf(pdf: Uint8Array, o: { lanac: X509Certificate[]; kada: Date; mjesto?: Mjesto; potpisi: (podaci: Uint8Array) => Promise<Uint8Array> }): Promise<Uint8Array> {
  const d = await otvori(pdf), k = d.context, snimka = d.takeSnapshot(), stranice = d.getPages();
  if (zakljucan(d)) throw new Necitljivo("Autor je zaključao ovaj PDF, pa se ne smije dopuniti novim potpisom");
  const s = stranice[(o.mjesto?.stranica ?? 1) - 1];
  if (!s) throw new Necitljivo("Ta stranica ne postoji");
  const c = o.lanac[0]!, mjesta = 2 * (4096 + o.lanac.reduce((a, x) => a + x.raw.length, 0));
  const potpis = k.register(k.obj({
    Type: "Sig", Filter: "Adobe.PPKLite", SubFilter: "ETSI.CAdES.detached", ByteRange: [0, RUPA, RUPA, RUPA], Contents: PDFHexString.of("0".repeat(mjesta)),
    M: PDFString.fromDate(o.kada), Name: PDFHexString.fromText(imeIz(c.subject)),
  }));
  const polje = k.obj({ Type: "Annot", Subtype: "Widget", FT: "Sig", T: PDFHexString.fromText(slobodanNaziv(d)), V: potpis, F: 132, P: s.ref, Rect: [0, 0, 0, 0] });
  if (o.mjesto) {
    const { x, y, width, height } = s.getCropBox(), kut = ((s.getRotation().angle % 360) + 360) % 360, polozeno = kut % 180 !== 0, [w, h] = polozeno ? [height, width] : [width, height];
    const lijevo = Math.max(0, Math.min(o.mjesto.x * w, w - OZNAKA.w)), gore = Math.max(0, Math.min(o.mjesto.y * h, h - OZNAKA.h));
    const uPdf = (a: number, b: number) => (kut === 90 ? [x + b, y + a] : kut === 180 ? [x + width - a, y + b] : kut === 270 ? [x + width - b, y + height - a] : [x + a, y + height - b]) as [number, number];
    const [[x1, y1], [x2, y2]] = [uPdf(lijevo, gore), uPdf(lijevo + OZNAKA.w, gore + OZNAKA.h)], r = (kut * Math.PI) / 180;
    polje.set(n("Rect"), k.obj([Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)]));
    const slika = await d.embedPage((await PDFDocument.load(await oznaka(c, o.kada))).getPage(0), undefined, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]);
    await slika.embed();
    polje.set(n("AP"), k.obj({ N: slika.ref }));
  }
  const ref = k.register(polje);

  const biljeske = s.node.lookupMaybe(n("Annots"), PDFArray);
  s.node.set(n("Annots"), k.obj([...(biljeske?.asArray() ?? []), ref]));
  const obrazac = d.catalog.lookupMaybe(n("AcroForm"), PDFDict) ?? k.obj({ Fields: [] });
  obrazac.set(n("Fields"), k.obj([...(obrazac.lookupMaybe(n("Fields"), PDFArray)?.asArray() ?? []), ref]));
  obrazac.set(n("SigFlags"), PDFNumber.of(3));
  d.catalog.set(n("AcroForm"), k.getObjectRef(obrazac) ?? obrazac);
  snimka.markRefsForSave([s.ref, k.getObjectRef(d.catalog)!, ...[k.getObjectRef(obrazac)].filter((x) => x !== undefined)]);

  const dopuna = Buffer.from(await d.saveIncremental(snimka, { useObjectStreams: false })), novi = Buffer.concat([pdf, dopuna]);
  const prazno = `<${"0".repeat(mjesta)}>`, od = novi.indexOf(prazno, pdf.length, "latin1"), poslije = od + prazno.length;
  const raspon = /\/ByteRange\s*\[[^\]]*\]/.exec(dopuna.toString("latin1"));
  if (od < 0 || !raspon) throw new Error("Mjesto za potpis nije pronađeno u PDF-u");
  novi.write(`/ByteRange [0 ${od} ${poslije} ${novi.length - poslije}]`.padEnd(raspon[0].length), pdf.length + raspon.index, "latin1");
  const svojstva = zaPotpis(sha256(novi.subarray(0, od), novi.subarray(poslije)), c);
  const cms = Buffer.from(sastaviCms(svojstva, await o.potpisi(svojstva), o.lanac)).toString("hex");
  if (cms.length > mjesta) throw new Error("Potpis je veći od mjesta u PDF-u");
  novi.write(cms, od + 1, "latin1");
  return new Uint8Array(novi);
}

async function oznaka(c: X509Certificate, kada: Date): Promise<Uint8Array> {
  const p = (await noviPapir({ naslov: "Potpis", pismo: "Arimo" })).nova(OZNAKA.w, OZNAKA.h), ime = imeIz(c.subject), mjera = Math.min(11, (11 * (OZNAKA.w - 20)) / p.sirina(ime, 11, 700));
  const vrijeme = ((t) => `${ispisiDatum(t)} ${t.slice(11, 16)}`)(kada.toLocaleString("sv-SE", { timeZone: "Europe/Zagreb" }));
  const izdao = `Izdavatelj certifikata: ${imeIz(c.issuer)}`;
  return p.okvir(0.5, 0.5, OZNAKA.w - 1, OZNAKA.h - 1, 0.75, "#fff").tekst("Digitalno potpisano", 10, 13, { vel: 7, boja: "#444" }).tekst(ime, 10, 27, { vel: mjera, b: true })
    .tekst(vrijeme, 10, 38, { vel: 7.5 }).tekst(izdao, 10, 48, { vel: Math.min(6.5, (6.5 * (OZNAKA.w - 20)) / p.sirina(izdao, 6.5)), boja: "#444" }).pdf();
}

function* polja(d: PDFDocument): Generator<PDFDict> {
  const obrazac = d.catalog.lookupMaybe(n("AcroForm"), PDFDict), red = [...(obrazac?.lookupMaybe(n("Fields"), PDFArray)?.asArray() ?? [])], vidjeno = new Set<unknown>();
  for (let x = red.shift(); x; x = red.shift()) {
    const p = x instanceof PDFRef ? d.context.lookup(x) : x;
    if (!(p instanceof PDFDict) || vidjeno.has(p)) continue;
    vidjeno.add(p);
    yield p;
    const djeca = p.lookup(n("Kids"));
    if (djeca instanceof PDFArray) red.push(...djeca.asArray());
  }
}
function slobodanNaziv(d: PDFDocument): string {
  const zauzeti = new Set([...polja(d)].map((p) => { const t = p.lookup(n("T")); return t instanceof PDFString || t instanceof PDFHexString ? t.decodeText() : ""; }));
  let i = 1;
  while (zauzeti.has(`Potpis${i}`)) i++;
  return `Potpis${i}`;
}
function zakljucan(d: PDFDocument): boolean {
  const ovjera = d.catalog.lookupMaybe(n("Perms"), PDFDict)?.lookupMaybe(n("DocMDP"), PDFDict)?.lookupMaybe(n("Reference"), PDFArray);
  return !!ovjera?.asArray().some((_, i) => { const p = ovjera.lookupMaybe(i, PDFDict)?.lookupMaybe(n("TransformParams"), PDFDict)?.lookup(n("P")); return p instanceof PDFNumber && p.asNumber() === 1; });
}

export interface PotpisDokumenta {
  vlasnik: string | null;
  izdao: string | null;
  kada: string | null;
  ispravan: boolean | null;
  zadnji: boolean;
}

export async function procitajPotpise(pdf: Uint8Array): Promise<PotpisDokumenta[]> {
  const b = Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength);
  if (!b.includes("/ByteRange")) return [];
  const potpisi: { kraj: number; p: PotpisDokumenta }[] = [];
  for (const polje of polja(await otvori(pdf))) {
    const v = polje.lookup(n("V")), raspon = v instanceof PDFDict ? v.lookup(n("ByteRange")) : undefined;
    if (!(v instanceof PDFDict) || !(raspon instanceof PDFArray) || v.lookup(n("SubFilter")) === n("ETSI.RFC3161")) continue;
    const [a, duljina, od, ostatak] = raspon.asArray().map((x) => (x instanceof PDFNumber ? x.asNumber() : NaN)) as [number, number, number, number], kraj = od + ostatak, m = v.lookup(n("M"));
    const p: PotpisDokumenta = { vlasnik: null, izdao: null, kada: m instanceof PDFString ? vrijeme(m) : null, ispravan: null, zadnji: b.subarray(kraj).toString("latin1").trim() === "" };
    const rupa = b.subarray(duljina, od).toString("latin1");
    if (a !== 0 || !(duljina > 0 && od > duljina && ostatak >= 0 && kraj <= b.length) || !/^<[0-9a-fA-F\s]*>$/.test(rupa)) p.ispravan = false;
    else try {
      const { certifikat, ispravan } = provjeriCms(Buffer.from(rupa.replace(/[<>\s]/g, ""), "hex"), [b.subarray(0, duljina), b.subarray(od, kraj)]);
      Object.assign(p, { ispravan, vlasnik: imeIz(certifikat.subject), izdao: imeIz(certifikat.issuer) });
    } catch { }
    potpisi.push({ kraj, p });
  }
  return potpisi.sort((x, y) => x.kraj - y.kraj).map((x) => x.p);
}
const vrijeme = (m: PDFString): string | null => { try { return m.decodeDate().toISOString(); } catch { return null; } };
