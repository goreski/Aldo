import { execFileSync } from "node:child_process";
import { createPublicKey, generateKeyPairSync, sign, X509Certificate } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { degrees, PDFDocument } from "@cantoo/pdf-lib";
import forge from "node-forge";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { noviPapir } from "../src/obrasci/papir.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { der, niz, oid, procitajDer } from "../src/server/potpisi/der.ts";
import { OZNAKA, potpisiPdf, procitajPotpise } from "../src/server/potpisi/pades.ts";
import { kvalificiran, racunalo } from "../src/server/potpisi/potpis.ts";
import { izWindowsa, windows } from "../src/server/potpisi/windows.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { stranica } from "../src/uvoz/slika.ts";

const LOZINKA = "tajna", stvarno = { ...racunalo }, stvarniWindows = { ...windows };
type Par = { kljuc: forge.pki.rsa.PrivateKey; cert: forge.pki.Certificate; pem: string };
const uBinarno = (b: Uint8Array) => Buffer.from(b).toString("binary");
const QC = uBinarno(niz(niz(oid("0.4.0.1862.1.1")), niz(oid("0.4.0.1862.1.4"))));
function izdaj(cn: string, od?: Par, o: { do?: number; ext?: object[] } = {}): Par {
  const k = forge.pki.rsa.generateKeyPair(2048), c = forge.pki.createCertificate(), g = new Date().getFullYear(), dn = [{ shortName: "CN", value: cn, valueTagClass: forge.asn1.Type.UTF8 as any }, { shortName: "C", value: "HR" }];
  c.publicKey = k.publicKey; c.serialNumber = "0a1b2c";
  c.validity.notBefore = new Date(g - 3, 0, 1); c.validity.notAfter = new Date(o.do ?? g + 2, 0, 1);
  c.setSubject(dn); c.setIssuer(od ? od.cert.subject.attributes : dn);
  c.setExtensions([{ name: "basicConstraints", cA: !od }, { name: "subjectKeyIdentifier" }, ...(o.ext ?? [])]);
  c.sign(od?.kljuc ?? k.privateKey, forge.md.sha256.create());
  return { kljuc: k.privateKey, cert: c, pem: forge.pki.certificateToPem(c) };
}
const uP12 = (p: Par, lanac: Par[] = [ca]) => Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(p.kljuc, [p.cert, ...lanac.map((x) => x.cert)], LOZINKA, { algorithm: "3des" })).getBytes(), "binary").toString("base64");
const zaPotpis = { name: "keyUsage", nonRepudiation: true };

let ca: Par, ana: Par, ivo: Par;
beforeAll(() => {
  ca = izdaj("Fina Demo CA");
  ana = izdaj("ANA ŠIMIĆ ĐURĐEVIĆ", ca, { ext: [zaPotpis, { id: "1.3.6.1.5.5.7.1.3", value: QC }] });
  ivo = izdaj("Ivo Ivić", ca, { ext: [zaPotpis] });
}, 60_000);

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, drugi: string, agent: string, tvrtkaId: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba", { korisnickoIme: "ana", lozinka: "x", administrator: true });
  drugi = await ured.dodajKorisnika("Ivo", "osoba", { korisnickoIme: "ivo", lozinka: "x" });
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(drugi, tvrtkaId, "cita");
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
});
afterEach(async () => { Object.assign(racunalo, stvarno); Object.assign(windows, stvarniWindows); await ured.zatvori(); rmSync(mapa, { recursive: true, maxRetries: 5 }); });

const zovi = async (ime: string, u: object = {}, tko = osoba): Promise<any> => izvediRadnju(ured, (await ured.korisnici()).find((x) => x.id === tko)!, radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const dodaj = async (p: Par, tko = osoba): Promise<string> => {
  const unos = { p12: uP12(p), lozinka: LOZINKA }, [c] = await zovi("potpis_pronadji", { nacin: "datoteka", unos }, tko);
  return (await zovi("potpis_dodaj", { nacin: "datoteka", unos, otisak: c.otisak }, tko)).id;
};
const papir = async (stranica = 2) => {
  const p = await noviPapir({ naslov: "Ugovor", pismo: "Arimo" });
  for (let i = 0; i < stranica; i++) p.nova().tekst(`Ugovor, stranica ${i + 1}`, 60, 80, { vel: 14 });
  return p.pdf();
};
const potpisi = (pdf: Uint8Array, p: Par, x: object = {}) => potpisiPdf(pdf, { lanac: [new X509Certificate(p.pem), new X509Certificate(ca.pem)], kada: new Date("2026-12-24T17:00:00Z"), potpisi: async (b) => new Uint8Array(sign("sha256", b, forge.pki.privateKeyToPem(p.kljuc))), ...x });
const biljeske = async (pdf: Uint8Array, stranica: number) => {
  const d = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise, s = await d.getPage(stranica);
  try { return { okvir: s.getViewport({ scale: 1 }), polja: (await s.getAnnotations()).filter((a) => a.fieldType === "Sig") }; } finally { await d.loadingTask.destroy(); }
};

test("potpis iz datoteke: novi dokument, izvornik netaknut, lozinka se ne sprema", async () => {
  const pdf = await papir(), { id } = await k.dodajDokument("ugovor.pdf", pdf, osoba, "pdf"), certifikatId = await dodaj(ana);
  expect((await zovi("potpisi_moji")).certifikati).toMatchObject([{ id: certifikatId, vlasnik: "ANA ŠIMIĆ ĐURĐEVIĆ", izdao: "Fina Demo CA", kvalificiran: true, upotrebljiv: true, uzPotpis: [{ ime: "lozinka" }] }]);
  expect(JSON.stringify(await ured.potpisniCertifikati(osoba))).not.toContain(LOZINKA);
  expect(JSON.stringify(await zovi("potpisi_moji"))).not.toContain(uP12(ana).slice(0, 40));

  await expect(zovi("dokument_potpisi", { certifikatId, dokumentId: id, uz: { lozinka: "kriva" } })).rejects.toThrow("Provjerite datoteku i lozinku");
  await expect(zovi("dokument_potpisi", { certifikatId, dokumentId: id })).rejects.toThrow("Nedostaje podatak: Lozinka certifikata");
  expect(await k.dokumenti()).toHaveLength(1);

  const r = await zovi("dokument_potpisi", { certifikatId, dokumentId: id, uz: { lozinka: LOZINKA }, mjesto: { stranica: 2, x: 0.5, y: 0.8 } }), novi = (await k.dokument(r.dokumentId))!;
  expect([...(await (await stranica("pdf", novi.sadrzaj, 2)).slika()).subarray(0, 2)]).toEqual([0xff, 0xd8]);
  expect(r.naziv).toBe("ugovor-potpisano.pdf");
  expect(Buffer.from(novi.sadrzaj).subarray(0, pdf.length).equals(pdf)).toBe(true);
  expect(Buffer.from((await k.dokument(id))!.sadrzaj).equals(pdf)).toBe(true);
  expect((await k.dokumenti()).find((d) => d.id === r.dokumentId)).toMatchObject({ stanje: "spremljen", vrsta: "pdf", potpisao: "ANA ŠIMIĆ ĐURĐEVIĆ" });
  expect((await zovi("dokument_opis", { dokumentId: r.dokumentId })).potpisi).toMatchObject([{ vlasnik: "ANA ŠIMIĆ ĐURĐEVIĆ", izdao: "Fina Demo CA", ispravan: true, zadnji: true }]);
  expect((await zovi("dokument_opis", { dokumentId: id })).potpisi).toEqual([]);

  const izIspisa = await zovi("dokument_potpisi", { certifikatId, naziv: "Bruto bilanca.pdf", pdf: Buffer.from(pdf).toString("base64"), uz: { lozinka: LOZINKA } });
  expect(izIspisa.naziv).toBe("Bruto bilanca-potpisano.pdf");
});

test("svatko koristi samo svoj certifikat, a agent i osoba koja samo čita ne potpisuju", async () => {
  const certifikatId = await dodaj(ana), dokumentId = (await k.dodajDokument("a.pdf", await papir(), osoba, "pdf")).id, u = { certifikatId, dokumentId, uz: { lozinka: LOZINKA } };
  expect((await zovi("potpisi_moji", {}, drugi)).certifikati).toEqual([]);
  await expect(zovi("dokument_potpisi", u, drugi)).rejects.toThrow();
  await ured.dajPristup(drugi, tvrtkaId, "knjizi");
  await expect(zovi("dokument_potpisi", u, drugi)).rejects.toThrow("Certifikat ne postoji");
  await zovi("potpis_ukloni", { id: certifikatId }, drugi);
  expect((await zovi("potpisi_moji")).certifikati).toHaveLength(1);
  expect(radnje.filter((r) => /potpis/.test(r.ime) && r.alat)).toEqual([]);
  await zovi("potpis_ukloni", { id: certifikatId });
  await expect(zovi("dokument_potpisi", u)).rejects.toThrow("Certifikat ne postoji");
});

test("ne prima istekli certifikat, onaj za prijavu ni datoteku koja nije PDF", async () => {
  const prona = (p: Par) => zovi("potpis_pronadji", { nacin: "datoteka", unos: { p12: uP12(p), lozinka: LOZINKA } });
  await expect(prona(izdaj("Istekao", ca, { do: new Date().getFullYear() - 1 }))).rejects.toThrow("Nema važećeg certifikata");
  await expect(prona(izdaj("Prijava", ca, { ext: [{ name: "keyUsage", keyEncipherment: true }] }))).rejects.toThrow("Nema važećeg certifikata");
  expect(await prona(ivo)).toMatchObject([{ vlasnik: "Ivo Ivić", kvalificiran: false }]);
  const certifikatId = await dodaj(ana), { id } = await k.dodajDokument("a.csv", new TextEncoder().encode("a;b"), osoba, "tablica");
  await expect(zovi("dokument_potpisi", { certifikatId, dokumentId: id, uz: { lozinka: LOZINKA } })).rejects.toThrow("samo PDF");
  expect(kvalificiran(new X509Certificate(ana.pem))).toBe(true);
});

test("drugi potpis ne kvari prvi, a svaka izmjena se vidi", async () => {
  const prvi = await potpisi(await papir(), ana), oba = await potpisi(prvi, ivo, { mjesto: { stranica: 1, x: 0, y: 0 } });
  expect(await procitajPotpise(oba)).toMatchObject([{ vlasnik: "ANA ŠIMIĆ ĐURĐEVIĆ", ispravan: true, zadnji: false, kada: "2026-12-24T17:00:00.000Z" }, { vlasnik: "Ivo Ivić", ispravan: true, zadnji: true }]);
  const izmijenjen = new Uint8Array(oba);
  izmijenjen[40]! ^= 1;
  expect((await procitajPotpise(izmijenjen)).map((p) => p.ispravan)).toEqual([false, false]);
  const d = await PDFDocument.load(prvi, { forIncrementalUpdate: true, updateMetadata: false });
  d.getPage(0).drawText("dopisano");
  expect(await procitajPotpise(await d.save())).toMatchObject([{ ispravan: true, zadnji: false }]);
});

test("ne vjeruje rasponu koji preskače dio dokumenta", async () => {
  const t = Buffer.from(await potpisi(await papir(), ana)), m = /\/ByteRange \[0 (\d+) (\d+) (\d+)\]\s*/.exec(t.toString("latin1"))!;
  const krivo = `/ByteRange [0 ${Number(m[1]) - 5} ${m[2]} ${m[3]}]`.padEnd(m[0].length);
  t.write(krivo, m.index, "latin1");
  expect((await procitajPotpise(t))[0]).toMatchObject({ ispravan: false });
});

test("PDF sa sažetim objektima i okrenutim stranicama: oznaka stoji uspravno, tamo gdje je stavljena", async () => {
  for (const kut of [0, 90, 180, 270]) {
    const d = await PDFDocument.create(), s = d.addPage([600, 400]);
    s.setRotation(degrees(kut)); s.drawText("Okrenuto", { x: 50, y: 50 });
    const pdf = await potpisi(await d.save({ useObjectStreams: true }), ana, { mjesto: { stranica: 1, x: 0.1, y: 0.2 } }), { okvir, polja } = await biljeske(pdf, 1);
    expect(await procitajPotpise(pdf)).toMatchObject([{ ispravan: true, zadnji: true }]);
    const [a, b, c, e] = polja[0]!.rect, [x1, y1] = okvir.convertToViewportPoint(a, b), [x2, y2] = okvir.convertToViewportPoint(c, e);
    [Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)].forEach((v, i) => expect(v).toBeCloseTo([0.1 * okvir.width, 0.2 * okvir.height, OZNAKA.w, OZNAKA.h][i]!, 1));
  }
});

test("eliptičke krivulje, kakve ima osobna iskaznica", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const [t] = procitajDer(new X509Certificate(ivo.pem).raw).djeca, dijelovi = t!.djeca.map((c, i) => (i === 6 ? new Uint8Array(publicKey.export({ type: "spki", format: "der" })) : c.sve));
  const tijelo = niz(...dijelovi), cert = new X509Certificate(niz(tijelo, t!.djeca[2]!.sve, der(0x03, Uint8Array.of(0), sign("sha256", tijelo, forge.pki.privateKeyToPem(ca.kljuc)))));
  expect(cert.publicKey.equals(createPublicKey(privateKey))).toBe(true);
  const pdf = await potpisiPdf(await papir(), { lanac: [cert], kada: new Date(), potpisi: async (b) => new Uint8Array(sign("sha256", b, privateKey)) });
  expect(await procitajPotpise(pdf)).toMatchObject([{ vlasnik: "Ivo Ivić", ispravan: true }]);
});

test("kartica se nudi samo na Windowsima, kad je Aldo na istom računalu", async () => {
  const nudi = async () => (await zovi("potpisi_moji")).nacini.map((n: { vrsta: string }) => n.vrsta);
  Object.assign(racunalo, { sustav: "win32", samoOvo: false });
  expect(await nudi()).toEqual(["datoteka"]);
  racunalo.samoOvo = true;
  expect(await nudi()).toEqual(["windows", "datoteka"]);
  racunalo.sustav = "linux";
  await expect(zovi("potpis_pronadji", { nacin: "windows", unos: {} })).rejects.toThrow("nije dostupan");
});

const ljuska = process.env.ALDO_PWSH ?? (process.platform === "win32" ? "powershell.exe" : undefined);
test.skipIf(!ljuska).each(["RSA", "ECC"])("potpis kroz spremište certifikata, %s", async (vrsta) => {
  windows.program = ljuska!;
  const ps = (s: string) => execFileSync(ljuska!, ["-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference='Stop';${s}`], { encoding: "utf8" }).trim();
  const X = "System.Security.Cryptography", kljuc = vrsta === "RSA" ? `[${X}.RSA]::Create(2048)` : `[${X}.ECDsa]::Create([${X}.ECCurve]::CreateFromFriendlyName('nistP256'))`;
  const otisak = ps(`$k=${kljuc};$z=if($k -is [${X}.RSA]){[${X}.X509Certificates.CertificateRequest]::new('CN=Aldo proba ${vrsta}',$k,[${X}.HashAlgorithmName]::SHA256,[${X}.RSASignaturePadding]::Pkcs1)}else{[${X}.X509Certificates.CertificateRequest]::new('CN=Aldo proba ${vrsta}',$k,[${X}.HashAlgorithmName]::SHA256)};` +
    `$z.CertificateExtensions.Add([${X}.X509Certificates.X509KeyUsageExtension]::new('NonRepudiation',$true));$c=$z.CreateSelfSigned([DateTimeOffset]::Now.AddDays(-1),[DateTimeOffset]::Now.AddDays(2));` +
    `$c=[${X}.X509Certificates.X509Certificate2]::new($c.Export('Pfx','x'),'x','PersistKeySet,Exportable');$m=[${X}.X509Certificates.X509Store]::new('My','CurrentUser');$m.Open('ReadWrite');$m.Add($c);$c.Thumbprint`);
  try {
    const n = (await izWindowsa.pronadji({})).find((x) => x.lanac[0]!.subject.includes(`Aldo proba ${vrsta}`))!, certifikat = n.lanac[0]!;
    const pdf = await potpisiPdf(await papir(), { lanac: n.lanac, kada: new Date(), potpisi: (b) => izWindowsa.potpisi({ pristup: n.pristup, uz: {}, certifikat }, b) });
    expect(await procitajPotpise(pdf)).toMatchObject([{ vlasnik: `Aldo proba ${vrsta}`, ispravan: true, zadnji: true }]);
  } finally { ps(`$m=[${X}.X509Certificates.X509Store]::new('My','CurrentUser');$m.Open('ReadWrite');$m.Certificates|?{$_.Thumbprint -eq '${otisak}'}|%{$m.Remove($_)}`); }
  await expect(izWindowsa.potpisi({ pristup: {}, uz: {}, certifikat: new X509Certificate(ivo.pem) }, new Uint8Array(1))).rejects.toThrow("Windows ne vidi");
}, 60_000);
