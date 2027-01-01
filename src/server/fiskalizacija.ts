import { createHash, createPrivateKey, randomUUID, sign, X509Certificate } from "node:crypto";
import { request } from "node:https";
import { XMLParser } from "fast-xml-parser";
import forge from "node-forge";
import { SignedXml } from "xml-crypto";
import { type FiskalniZapis, type Okolina, type PodaciFiskalizacije, rokNapojnice } from "../fiskal.ts";
import { type Centi, type Napojnica, type NoviRacun, Prekrsaj, type Racun } from "../knjige.ts";
import { ispravanOib } from "../provjere.ts";
import { type Sastavljen, VRSTE_PDV } from "../racuni.ts";
import type { Certifikat, Korisnik, Ured } from "../ured.ts";
import { FINA, FINA_DEMO } from "./fina.ts";

const ADRESE: Record<Okolina, string> = {
  test: "https://cistest.apis-it.hr:8449/FiskalizacijaServiceTest",
  produkcija: "https://cis.porezna-uprava.hr:8449/FiskalizacijaService",
};
const F73 = "http://www.apis-it.hr/fin/2012/types/f73", C14N = "http://www.w3.org/2001/10/xml-exc-c14n#";
const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

export const uHrvatskoj = (kada: string | Date) => new Date(kada).toLocaleString("sv-SE", { timeZone: "Europe/Zagreb" }).replace(" ", "T");
const hrvatski = (v: string) => `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}T${v.slice(11, 19)}`;
const eura = (c: Centi) => `${c < 0 ? "-" : ""}${Math.trunc(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;

const oibIz = (c: X509Certificate) => [...c.subject.matchAll(/HR-?(\d{11})(?!\d)/g)].map((m) => m[1]!).find(ispravanOib);

export function procitajCertifikat(p12: Uint8Array, lozinka: string): Omit<Certifikat, "okolina"> & { oib: string } {
  let kljuc: string | undefined, svi: X509Certificate[];
  try {
    const p = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(Buffer.from(p12).toString("binary")), lozinka);
    const vrece = p.safeContents.flatMap((s) => s.safeBags), k = vrece.find((v) => v.key)?.key;
    kljuc = k && forge.pki.privateKeyToPem(k);
    svi = vrece.flatMap((v) => (v.cert ? [new X509Certificate(forge.pki.certificateToPem(v.cert))] : []));
  } catch (e) {
    throw new Prekrsaj("KN004", "Certifikat se ne može otvoriti. Provjerite datoteku i lozinku", { cause: e });
  }
  const privatni = kljuc ? createPrivateKey(kljuc) : odbij("U datoteci nema privatnog ključa"), c = svi.find((x) => x.checkPrivateKey(privatni)) ?? odbij("U datoteci nema certifikata koji pripada ključu");
  const oib = oibIz(c) ?? odbij("Certifikat nema OIB, pa nije za fiskalizaciju");
  if (new Date(c.validTo) < new Date()) odbij("Certifikat je istekao");
  const ime = (dn: string) => /^CN=(.*)$/m.exec(dn)?.[1] ?? dn.replaceAll("\n", ", ");
  return { kljuc: privatni.export({ type: "pkcs8", format: "pem" }) as string, certifikat: c.toString(), vlasnik: ime(c.subject), izdao: ime(c.issuer), vrijediDo: uHrvatskoj(c.validTo).slice(0, 10), oib };
}

export function izracunajZki(kljuc: string, r: { oib: string; vrijeme: string; broj: number; prostor: string; uredaj: string; iznos: Centi }): string {
  const podaci = `${r.oib}${hrvatski(r.vrijeme).replace("T", " ")}${r.broj}${r.prostor}${r.uredaj}${eura(r.iznos)}`;
  return createHash("md5").update(sign(r.vrijeme < "2027" ? "RSA-SHA1" : "RSA-SHA256", Buffer.from(podaci, "utf8"), kljuc)).digest("hex");
}

export const potpisnik = (c: Certifikat, osoba: Korisnik) => (r: Sastavljen): NonNullable<NoviRacun["fiskaliziraj"]> => {
  const { izdavatelj, partner, nacinPlacanja: nacin = "T" } = r.sadrzaj;
  const operaterOib = osoba.oib ?? odbij("Porezna uprava traži OIB osobe koja izdaje račun. Upisuje ga administrator na ekranu Korisnici");
  if (c.vrijediDo < uHrvatskoj(new Date()).slice(0, 10)) odbij("Certifikat za fiskalizaciju je istekao. Učitajte novi na kartici Podaci tvrtke u postavkama klijenta");
  if (oibIz(new X509Certificate(c.certifikat)) !== izdavatelj!.oib) odbij("Certifikat za fiskalizaciju glasi na drugi OIB");
  return ({ broj, kada }) => {
    const vrijeme = uHrvatskoj(kada);
    if (r.datum !== vrijeme.slice(0, 10)) odbij("Račun koji se fiskalizira mora imati današnji datum");
    const zki = izracunajZki(c.kljuc, { oib: izdavatelj!.oib, vrijeme, broj, prostor: r.prostor!, uredaj: r.uredaj!, iznos: r.iznos });
    return { okolina: c.okolina, vrijeme, zki, nacin, operaterOib, ...(!partner.potrosac && partner.oib && nacin !== "T" ? { oibPrimatelja: partner.oib } : {}) };
  };
};

type Sadrzaj = string | string[];
const cisti = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const el = (ime: string, s: Sadrzaj) => `<tns:${ime}>${Array.isArray(s) ? s.join("") : cisti(s)}</tns:${ime}>`;

export function racunZahtjev(r: Racun, f: PodaciFiskalizacije, naknadno: boolean, id: string = randomUUID(), sada = new Date(), napojnica?: Pick<Napojnica, "iznos" | "nacin">): string {
  const p = r.sadrzaj.izdavatelj!, [broj, prostor, uredaj] = r.oznaka.split("-") as [string, string, string];
  const zbroj = (uvjet: (v: string) => boolean) => r.porezi.filter((x) => !x.stopa && uvjet(x.vrsta)).reduce((a, x) => a + x.osnovica, 0);
  const oporezivo = r.porezi.filter((x) => x.stopa), nula = r.porezi.filter((x) => x.vrsta === "nula");
  const neOporezuje = (v: string) => ["prijenos", "eu-usluge", "strane-usluge"].includes(v), oslobodeno = zbroj((v) => v !== "nula" && v !== "izvan" && !neOporezuje(v)), nePodlijeze = zbroj(neOporezuje);
  const { pnp, povratnaNaknada } = r.sadrzaj, ime = napojnica ? "NapojnicaZahtjev" : "RacunZahtjev", porez = (stopa: string, osnovica: Centi, iznos: Centi) => el("Porez", [el("Stopa", stopa), el("Osnovica", eura(osnovica)), el("Iznos", eura(iznos))]);
  return `<tns:${ime} xmlns:tns="${F73}" Id="racun">${[
    el("Zaglavlje", [el("IdPoruke", id), el("DatumVrijeme", hrvatski(uHrvatskoj(sada)))]),
    el("Racun", [
      el("Oib", p.oib), el("USustPdv", String(p.uSustavuPdv)), el("DatVrijeme", hrvatski(f.vrijeme)), el("OznSlijed", "N"),
      el("BrRac", [el("BrOznRac", broj), el("OznPosPr", prostor), el("OznNapUr", uredaj)]),
      ...(oporezivo.length || nula.length ? [el("Pdv", [...oporezivo, ...nula].map((x) => porez(`${VRSTE_PDV[x.vrsta].stopa}.00`, x.osnovica, x.pdv)))] : []),
      ...(pnp ? [el("Pnp", [porez(eura(pnp.postotak), pnp.osnovica, pnp.iznos)])] : []),
      ...(oslobodeno ? [el("IznosOslobPdv", eura(oslobodeno))] : []), ...(nePodlijeze ? [el("IznosNePodlOpor", eura(nePodlijeze))] : []),
      ...(povratnaNaknada ? [el("Naknade", [el("Naknada", [el("NazivN", "Povratna naknada"), el("IznosN", eura(povratnaNaknada))])])] : []),
      el("IznosUkupno", eura(r.iznos)), el("NacinPlac", f.nacin), el("OibOper", f.operaterOib), el("ZastKod", f.zki), el("NakDost", String(naknadno)),
      ...(f.oibPrimatelja ? [el("OibPrimateljaRacuna", f.oibPrimatelja)] : []),
      ...(napojnica ? [el("Napojnica", [el("iznosNapojnice", eura(napojnica.iznos)), el("nacinPlacanjaNapojnice", napojnica.nacin)])] : []),
    ]),
  ].join("")}</tns:${ime}>`;
}

export function potpisi(xml: string, c: Pick<Certifikat, "kljuc" | "certifikat">): string {
  const x = new X509Certificate(c.certifikat), izdao = x.issuer.split("\n").reverse().join(",");
  const s = new SignedXml({
    privateKey: c.kljuc, publicCert: c.certifikat, canonicalizationAlgorithm: C14N, signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    getKeyInfoContent: () => `<X509Data><X509Certificate>${x.raw.toString("base64")}</X509Certificate><X509IssuerSerial><X509IssuerName>${cisti(izdao)}</X509IssuerName><X509SerialNumber>${BigInt(`0x${x.serialNumber}`)}</X509SerialNumber></X509IssuerSerial></X509Data>`,
  });
  s.addReference({ xpath: "/*", digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256", transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", C14N] });
  s.computeSignature(xml, { location: { reference: "/*", action: "append" } });
  return s.getSignedXml();
}
const omotnica = (xml: string) => `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>${xml}</soapenv:Body></soapenv:Envelope>`;

export interface Odgovor { jir?: string; greske: { sifra: string; poruka: string }[] }
const citac = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, parseTagValue: false, isArray: (n) => n === "Greska" });

const greskeIz = (o: any): Odgovor["greske"] => ((o.Greske?.Greska ?? []) as { SifraGreske?: string; PorukaGreske?: string }[]).map((g) => ({ sifra: String(g.SifraGreske ?? "").trim(), poruka: String(g.PorukaGreske ?? "").trim() }));

export function procitajOdgovorNapojnice(xml: string, idPoruke: string, izdavatelji: string[]): Odgovor["greske"] {
  const o = citac.parse(xml)?.Envelope?.Body?.NapojnicaOdgovor;
  if (!o) throw new Error("Porezna uprava vratila je nepoznat odgovor");
  const greske = greskeIz(o);
  if (greske.length) return greske;
  const sadrzaj = potpisano(xml, izdavatelji), p = sadrzaj && citac.parse(sadrzaj)?.NapojnicaOdgovor;
  if (!p || p.Zaglavlje?.IdPoruke?.trim().toLowerCase() !== idPoruke.toLowerCase() || !p.PorukaOdgovora) throw new Error("Potpis Porezne uprave na odgovoru nije ispravan");
  return [];
}

export function procitajOdgovor(xml: string, idPoruke: string, izdavatelji: string[]): Odgovor {
  const o = citac.parse(xml)?.Envelope?.Body?.RacunOdgovor;
  if (!o) throw new Error("Porezna uprava vratila je nepoznat odgovor");
  const greske = greskeIz(o);
  if (!o.Jir) return { greske: greske.length ? greske : [{ sifra: "", poruka: "Porezna uprava nije vratila JIR" }] };
  const sadrzaj = potpisano(xml, izdavatelji), p = sadrzaj && citac.parse(sadrzaj)?.RacunOdgovor, jir = String(p?.Jir ?? "").trim();
  if (!p || p.Zaglavlje?.IdPoruke?.trim().toLowerCase() !== idPoruke.toLowerCase() || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(jir)) throw new Error("Potpis Porezne uprave na odgovoru nije ispravan");
  return { jir, greske };
}
function potpisano(xml: string, izdavatelji: string[]): string | null {
  const [potpis, visak] = xml.match(/<(\w+:)?Signature[\s>][\s\S]*?<\/(\w+:)?Signature>/g) ?? [], b64 = potpis && /<(?:\w+:)?X509Certificate>([^<]+)</.exec(potpis)?.[1]?.replace(/\s/g, "");
  if (!potpis || visak || !b64) return null;
  try {
    const c = new X509Certificate(Buffer.from(b64, "base64"));
    if (!/^CN=fiskalcis/im.test(c.subject) || !izdavatelji.some((i) => { const x = new X509Certificate(i); return c.checkIssued(x) && c.verify(x.publicKey); })) return null;
    const s = new SignedXml({ publicCert: c.toString(), getCertFromKeyInfo: () => null });
    s.loadSignature(potpis);
    return s.checkSignature(xml) ? s.getSignedReferences()[0] ?? null : null;
  } catch { return null; }
}

const posalji = (okolina: Okolina, tijelo: string, radnja: "racuni" | "napojnica" = "racuni"): Promise<string> => new Promise((uspjeh, greska) => {
  const r = request(ADRESE[okolina], {
    method: "POST", ca: porezna.izdavatelji[okolina], minVersion: "TLSv1.2", timeout: 15_000,
    headers: { "content-type": "text/xml; charset=utf-8", soapaction: `http://e-porezna.porezna-uprava.hr/fiskalizacija/2012/services/FiskalizacijaService/${radnja}`, "content-length": Buffer.byteLength(tijelo) },
  }, (o) => {
    const dijelovi: Buffer[] = [];
    o.on("data", (d: Buffer) => dijelovi.push(d)).on("end", () => uspjeh(Buffer.concat(dijelovi).toString("utf8"))).on("error", greska);
  });
  r.on("timeout", () => r.destroy(new Error("Porezna uprava ne odgovara"))).on("error", greska).end(tijelo);
});

export const porezna = { posalji, izdavatelji: { test: [...FINA_DEMO, ...FINA], produkcija: FINA } satisfies Record<Okolina, string[]> };

const PROLAZNE = new Set(["s006", ""]);
const neprihvaceno = (greske: Odgovor["greske"]) => ({ greska: greske.map((g) => `${g.sifra} ${g.poruka}`.trim()).join("; ").slice(0, 1000), trajna: greske.some((g) => !PROLAZNE.has(g.sifra.toLowerCase())) });
const uTijeku = new Set<string>();

export async function posaljiRacun(ured: Ured, tvrtkaId: string, racunId: string): Promise<FiskalniZapis | null> {
  const knjige = await ured.knjigeZaAldo(tvrtkaId), r = await knjige.racun(racunId), f = r?.fiskalni ?? null;
  if (!r || !f || f.jir || uTijeku.has(racunId)) return f;
  uTijeku.add(racunId);
  try {
    const c = await ured.certifikat(tvrtkaId), id = randomUUID();
    if (!c || c.okolina !== f.okolina) await knjige.zabiljeziSlanje(racunId, { greska: "Nema certifikata za okolinu u kojoj je račun izdan", trajna: true });
    else {
      const naknadno = f.pokusaja > 0 || Date.now() - Date.parse(r.kada) > 60_000;
      const odgovor = await porezna.posalji(f.okolina, omotnica(potpisi(racunZahtjev(r, f, naknadno, id), c)));
      const { jir, greske } = procitajOdgovor(odgovor, id, porezna.izdavatelji[f.okolina]);
      await knjige.zabiljeziSlanje(racunId, jir ? { jir, naknadno } : neprihvaceno(greske));
    }
  } catch (e) {
    await knjige.zabiljeziSlanje(racunId, { greska: `Slanje nije uspjelo: ${(e as Error).message}`.slice(0, 1000), trajna: false });
  } finally { uTijeku.delete(racunId); }
  return (await knjige.racun(racunId))!.fiskalni;
}

export async function posaljiNapojnicu(ured: Ured, tvrtkaId: string, racunId: string): Promise<Napojnica | null> {
  const knjige = await ured.knjigeZaAldo(tvrtkaId), r = await knjige.racun(racunId), f = r?.fiskalni, n = r?.napojnica ?? null, kljuc = `napojnica ${racunId}`;
  if (!r || !f?.jir || !n || n.poslano || uTijeku.has(kljuc)) return n;
  uTijeku.add(kljuc);
  try {
    const c = await ured.certifikat(tvrtkaId), id = randomUUID();
    if (rokNapojnice(r.datum) < uHrvatskoj(new Date()).slice(0, 10)) await knjige.zabiljeziNapojnicu(racunId, { greska: "Prošao je rok od dva dana za prijavu napojnice", trajna: true });
    else if (!c || c.okolina !== f.okolina) await knjige.zabiljeziNapojnicu(racunId, { greska: "Nema certifikata za okolinu u kojoj je račun izdan", trajna: true });
    else {
      const naknadno = f.naknadno ?? f.pokusaja > 1, odgovor = await porezna.posalji(f.okolina, omotnica(potpisi(racunZahtjev(r, f, naknadno, id, new Date(), n), c)), "napojnica");
      const greske = procitajOdgovorNapojnice(odgovor, id, porezna.izdavatelji[f.okolina]);
      await knjige.zabiljeziNapojnicu(racunId, greske.length ? neprihvaceno(greske) : { poslano: true });
    }
  } catch (e) {
    await knjige.zabiljeziNapojnicu(racunId, { greska: `Slanje nije uspjelo: ${(e as Error).message}`.slice(0, 1000), trajna: false });
  } finally { uTijeku.delete(kljuc); }
  return (await knjige.racun(racunId))!.napojnica;
}

export async function posaljiZaostale(ured: Ured): Promise<void> {
  for (const tvrtkaId of await ured.fiskaliziraju())
    try {
      let neuspjeha = 0;
      const knjige = await ured.knjigeZaAldo(tvrtkaId);
      for (const r of await knjige.bezJira())
        if (!r.trajna && ((await posaljiRacun(ured, tvrtkaId, r.id))?.jir ? (neuspjeha = 0) : ++neuspjeha) === 3) break;
      if (!neuspjeha) for (const n of await knjige.napojniceZaSlanje()) if (!(await posaljiNapojnicu(ured, tvrtkaId, n.racunId))?.poslano) break;
    } catch (e) { console.error("Naknadna dostava računa nije uspjela", e); }
}

