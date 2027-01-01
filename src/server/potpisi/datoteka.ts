import { createPrivateKey, sign, X509Certificate } from "node:crypto";
import forge from "node-forge";
import { Prekrsaj } from "../../knjige.ts";
import type { NacinPotpisa } from "./potpis.ts";

function otvori(p12: string, lozinka: string) {
  try {
    const vrece = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(Buffer.from(p12, "base64").toString("binary")), lozinka).safeContents.flatMap((s) => s.safeBags), k = vrece.find((v) => v.key)?.key;
    return { kljuc: k && createPrivateKey(forge.pki.privateKeyToPem(k)), certifikati: vrece.flatMap((v) => (v.cert ? [new X509Certificate(forge.pki.certificateToPem(v.cert))] : [])) };
  } catch (e) {
    throw new Prekrsaj("KN004", "Certifikat se ne može otvoriti. Provjerite datoteku i lozinku", { cause: e });
  }
}

export const datoteka: NacinPotpisa = {
  naziv: "Certifikat u datoteci",
  opis: "Datoteka .p12 ili .pfx sprema se u Aldo zaključana. Lozinka se ne sprema, nego je upisujete pri svakom potpisu.",
  dostupan: () => true,
  polja: [{ ime: "p12", naziv: "Datoteka certifikata", datoteka: ".p12,.pfx" }, { ime: "lozinka", naziv: "Lozinka certifikata", tajno: true }],
  uzPotpis: [{ ime: "lozinka", naziv: "Lozinka certifikata", tajno: true }],
  async pronadji({ p12 = "", lozinka = "" }) {
    if (!lozinka) throw new Prekrsaj("KN004", "Certifikat mora biti zaštićen lozinkom");
    const { kljuc, certifikati } = otvori(p12, lozinka), c = kljuc && certifikati.find((x) => x.checkPrivateKey(kljuc));
    if (!c) throw new Prekrsaj("KN004", "U datoteci nema certifikata s pripadnim ključem");
    const lanac = [c];
    for (let x: X509Certificate | undefined = c; x && !x.checkIssued(x);) { x = certifikati.find((y) => !lanac.includes(y) && lanac.at(-1)!.checkIssued(y)); if (x) lanac.push(x); }
    return [{ lanac, pristup: { p12 } }];
  },
  async potpisi({ pristup, uz }, podaci) {
    const { kljuc } = otvori(pristup.p12!, uz.lozinka ?? "");
    return new Uint8Array(sign("sha256", podaci, kljuc!));
  },
};
