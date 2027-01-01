import { X509Certificate } from "node:crypto";
import { z } from "zod";
import { prepoznaj } from "../dokumenti.ts";
import { Prekrsaj } from "../knjige.ts";
import type { PotpisniCertifikat, Ured } from "../ured.ts";
import { vrijediPotpis } from "./potpisi/cms.ts";
import { NACINI_POTPISA } from "./potpisi/index.ts";
import { potpisiPdf } from "./potpisi/pades.ts";
import { imeIz, kvalificiran, type NacinPotpisa, type Pristup, zaPotpisivanje } from "./potpisi/potpis.ts";
import { type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const P = "/ja/potpisi", dostupni = () => Object.entries(NACINI_POTPISA).filter(([, x]) => x.dostupan());
const nacin = z.string().refine((v) => dostupni().some(([k]) => k === v), "Taj način potpisivanja nije dostupan"), unos = z.record(z.string().max(40), z.string().max(1_000_000));
const opis = (c: X509Certificate) => ({ vlasnik: imeIz(c.subject), izdao: imeIz(c.issuer), vrijediDo: new Date(c.validTo).toISOString(), kvalificiran: kvalificiran(c) });
const otisak = (c: X509Certificate) => c.fingerprint256;
const istekao = (c: X509Certificate) => new Date(c.validTo) < new Date();

function popunjeno(polja: NacinPotpisa["polja"], u: Pristup): Pristup {
  return Object.fromEntries(polja.flatMap(({ ime, naziv, neobvezno }) => {
    if (!u[ime] && !neobvezno) throw new Prekrsaj("KN004", `Nedostaje podatak: ${naziv}`);
    return u[ime] ? [[ime, u[ime]]] : [];
  }));
}
const pronadji = async (vrsta: string, u: Pristup) => {
  const n = NACINI_POTPISA[vrsta]!, svi = (await n.pronadji(popunjeno(n.polja, u))).filter(({ lanac: [c] }) => !istekao(c!) && zaPotpisivanje(c!));
  if (!svi.length) throw new Prekrsaj("KN007", "Nema važećeg certifikata za potpisivanje");
  return svi.sort((a, b) => Number(kvalificiran(b.lanac[0]!)) - Number(kvalificiran(a.lanac[0]!)));
};
const moj = async (ured: Ured, korisnikId: string, id: string): Promise<PotpisniCertifikat> => {
  const c = (await ured.potpisniCertifikati(korisnikId)).find((x) => x.id === id);
  if (!c) throw new Prekrsaj("KN007", "Certifikat ne postoji");
  return c;
};

export const radnjePotpisa: Radnja[] = [
  radnja("potpisi_moji", "Certifikati kojima prijavljena osoba potpisuje i načini na koje može dodati novi", "GET", P, "prijavljen", z.object({}), async ({ ured, korisnik }) => ({
    nacini: dostupni().map(([vrsta, { naziv, opis, polja }]) => ({ vrsta, naziv, opis, polja })),
    certifikati: (await ured.potpisniCertifikati(korisnik.id)).map((x) => {
      const c = new X509Certificate(x.lanac[0]!), n = NACINI_POTPISA[x.nacin];
      return { id: x.id, ...opis(c), nacin: n?.naziv ?? x.nacin, uzPotpis: n?.uzPotpis ?? [], upotrebljiv: !!n?.dostupan() && !istekao(c) };
    }),
  })),
  radnja("potpis_pronadji", "Certifikati za potpisivanje koje osoba može dodati", "POST", `${P}/pronadji`, "prijavljen", z.object({ nacin, unos }),
    async (_, u) => (await pronadji(u.nacin, u.unos)).map(({ lanac: [c] }) => ({ otisak: otisak(c!), ...opis(c!) }))),
  radnja("potpis_dodaj", "Dodaje certifikat za potpisivanje prijavljenoj osobi", "POST", P, "prijavljen", z.object({ nacin, unos, otisak: tekst(200) }), async ({ ured, korisnik }, u) => {
    const x = (await pronadji(u.nacin, u.unos)).find(({ lanac: [c] }) => otisak(c!) === u.otisak);
    if (!x) throw new Prekrsaj("KN007", "Certifikat ne postoji");
    return { id: await ured.dodajPotpisniCertifikat(korisnik.id, { nacin: u.nacin, pristup: x.pristup, lanac: x.lanac.map(String), otisak: u.otisak }) };
  }),
  radnja("potpis_ukloni", "Uklanja certifikat iz Alda. Potpisani dokumenti ostaju", "POST", `${P}/:id/ukloni`, "prijavljen", z.object({ id: z.uuid() }), ({ ured, korisnik }, u) => ured.ukloniPotpisniCertifikat(korisnik.id, u.id)),

  radnja("dokument_potpisi", "Potpisuje PDF iz Dokumenata ili ispis i sprema potpisani primjerak među Dokumente. Izvornik se ne mijenja", "POST", `${T}/potpisi`, "predlaze",
    z.object({
      tvrtkaId, certifikatId: z.uuid(), uz: unos.default({}), dokumentId: z.uuid().optional(), naziv: tekst(200).optional(), pdf: z.base64("Base64 nije ispravan").optional(),
      mjesto: z.object({ stranica: z.int().min(1), x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
    }),
    async ({ ured, knjige, korisnik }, u) => {
      const x = await moj(ured, korisnik.id, u.certifikatId), n = NACINI_POTPISA[x.nacin], lanac = x.lanac.map((c) => new X509Certificate(c)), c = lanac[0]!;
      if (!n?.dostupan()) throw new Prekrsaj("KN004", "Taj način potpisivanja nije dostupan");
      if (istekao(c)) throw new Prekrsaj("KN004", "Certifikat je istekao");
      const d = u.dokumentId ? await knjige.dokument(u.dokumentId) : u.naziv && u.pdf ? { naziv: u.naziv, sadrzaj: new Uint8Array(Buffer.from(u.pdf, "base64")) } : null;
      if (!d) throw new Prekrsaj("KN007", "Dokument ne postoji");
      if (prepoznaj(d.naziv, d.sadrzaj) !== "pdf") throw new Prekrsaj("KN004", "Potpisati se može samo PDF");
      const uz = popunjeno(n.uzPotpis, u.uz);
      const sadrzaj = await potpisiPdf(d.sadrzaj, {
        lanac, kada: new Date(), mjesto: u.mjesto,
        potpisi: async (podaci) => {
          const p = await n.potpisi({ pristup: x.pristup, uz, certifikat: c }, podaci);
          if (!vrijediPotpis(podaci, p, c.publicKey)) throw new Prekrsaj("KN004", "Potpis ne odgovara certifikatu, pa dokument nije spremljen");
          return p;
        },
      });
      const naziv = `${d.naziv.replace(/\.pdf$/i, "").replace(/-potpisano(-\d+)?$/, "").slice(0, 170)}-potpisano.pdf`;
      return { dokumentId: await knjige.dodajPotpisani({ naziv, sadrzaj, izvornikId: u.dokumentId, vlasnik: imeIz(c.subject), izdao: imeIz(c.issuer) }, korisnik.id), naziv };
    }),
];
