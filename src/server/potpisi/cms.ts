import { constants, createHash, type KeyObject, verify, X509Certificate } from "node:crypto";
import { broj, type Cvor, der, jeOid, NISTA, niz, oid, oktet, procitajDer, skup } from "./der.ts";

const DATA = "1.2.840.113549.1.7.1", SIGNED_DATA = "1.2.840.113549.1.7.2", VRSTA_SADRZAJA = "1.2.840.113549.1.9.3", SAZETAK = "1.2.840.113549.1.9.4", CERTIFIKAT_V2 = "1.2.840.113549.1.9.16.2.47";
const RSA = "1.2.840.113549.1.1.1", PSS = "1.2.840.113549.1.1.10", ECDSA_SHA256 = "1.2.840.10045.4.3.2";
const SAZECI: Record<string, string> = { "2.16.840.1.101.3.4.2.1": "sha256", "2.16.840.1.101.3.4.2.2": "sha384", "2.16.840.1.101.3.4.2.3": "sha512" };
const SHA256 = niz(oid("2.16.840.1.101.3.4.2.1"));

export const sha256 = (...b: Uint8Array[]) => { const h = createHash("sha256"); for (const x of b) h.update(x); return new Uint8Array(h.digest()); };

const tijelo = (raw: Uint8Array): Cvor[] => { const t = procitajDer(raw).djeca[0]!.djeca; return t[0]!.oznaka === 0xa0 ? t.slice(1) : t; };

export function zaPotpis(sazetak: Uint8Array, certifikat: X509Certificate): Uint8Array {
  const svojstvo = (vrsta: string, v: Uint8Array) => niz(oid(vrsta), der(0x31, v));
  return skup(svojstvo(VRSTA_SADRZAJA, oid(DATA)), svojstvo(SAZETAK, oktet(sazetak)), svojstvo(CERTIFIKAT_V2, niz(niz(niz(oktet(sha256(certifikat.raw)))))));
}

export function sastaviCms(svojstva: Uint8Array, potpis: Uint8Array, lanac: X509Certificate[]): Uint8Array {
  const c = lanac[0]!, [serijski, , izdavatelj] = tijelo(c.raw) as [Cvor, Cvor, Cvor];
  const uImplicitno = Buffer.from(svojstva); uImplicitno[0] = 0xa0;
  const potpisnik = niz(broj(1), niz(izdavatelj.sve, serijski.sve), SHA256, uImplicitno, c.publicKey.asymmetricKeyType === "ec" ? niz(oid(ECDSA_SHA256)) : niz(oid(RSA), NISTA), oktet(potpis));
  return niz(oid(SIGNED_DATA), der(0xa0, niz(broj(1), der(0x31, SHA256), niz(oid(DATA)), der(0xa0, ...lanac.map((x) => x.raw)), der(0x31, potpisnik))));
}

export const vrijediPotpis = (podaci: Uint8Array, potpis: Uint8Array, kljuc: KeyObject, sazetak = "sha256", pss = false) =>
  verify(sazetak, podaci, pss ? { key: kljuc, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_AUTO } : kljuc, potpis);

export function provjeriCms(cms: Uint8Array, dokument: Uint8Array[]): { certifikat: X509Certificate; ispravan: boolean } {
  const vanjski = procitajDer(cms);
  if (!jeOid(vanjski.djeca[0], SIGNED_DATA)) throw new Error("Nije CMS");
  const d = vanjski.djeca[1]!.djeca[0]!.djeca, certifikati = d.find((x) => x.oznaka === 0xa0)!.djeca.filter((x) => x.oznaka === 0x30).map((x) => new X509Certificate(x.sve));
  const p = d.at(-1)!.djeca[0]!.djeca, sid = p[1]!;
  const certifikat = certifikati.find((c) => {
    if (sid.oznaka !== 0x30) return Buffer.from(sid.djeca[0]?.sadrzaj ?? sid.sadrzaj).equals(kljucPotpisnika(c));
    const [serijski, , izdavatelj] = tijelo(c.raw) as [Cvor, Cvor, Cvor];
    return Buffer.compare(serijski.sve, sid.djeca[1]!.sve) === 0 && Buffer.compare(izdavatelj.sve, sid.djeca[0]!.sve) === 0;
  });
  const sazetak = Object.entries(SAZECI).find(([o]) => jeOid(p[2]!.djeca[0], o))?.[1];
  if (!certifikat || !sazetak) throw new Error("Nepoznat potpisnik ili sažetak");
  const imaSvojstva = p[3]!.oznaka === 0xa0, svojstva = imaSvojstva ? p[3]! : null, [algoritam, potpis] = p.slice(imaSvojstva ? 4 : 3) as [Cvor, Cvor];
  const h = createHash(sazetak); for (const x of dokument) h.update(x);
  const izracunan = h.digest();
  let podaci: Uint8Array = Buffer.concat(dokument);
  if (svojstva) {
    const upisan = svojstva.djeca.find((s) => jeOid(s.djeca[0], SAZETAK))?.djeca[1]?.djeca[0]?.sadrzaj;
    if (!upisan || !izracunan.equals(upisan)) return { certifikat, ispravan: false };
    podaci = Buffer.from(svojstva.sve); podaci[0] = 0x31;
  }
  return { certifikat, ispravan: vrijediPotpis(podaci, potpis.sadrzaj, certifikat.publicKey, sazetak, jeOid(algoritam.djeca[0], PSS)) };
}
export const prosirenje = (c: X509Certificate, oznaka: string): Cvor | undefined => {
  const o = tijelo(c.raw).find((x) => x.oznaka === 0xa3)?.djeca[0]?.djeca.find((x) => jeOid(x.djeca[0], oznaka))?.djeca.at(-1);
  return o && procitajDer(o.sadrzaj);
};
const kljucPotpisnika = (c: X509Certificate): Uint8Array => prosirenje(c, "2.5.29.14")?.sadrzaj ?? new Uint8Array();
