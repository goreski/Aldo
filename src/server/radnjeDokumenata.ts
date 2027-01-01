import { z } from "zod";
import { obradi, prepoznaj } from "../dokumenti.ts";
import { type Dokument, type Knjige, Prekrsaj } from "../knjige.ts";
import { moduliZa, SVI_MODULI } from "../moduli.ts";
import { stranica } from "../uvoz/slika.ts";
import { procitajPotpise } from "./potpisi/pades.ts";
import { alat, danas, konto, neobvezno, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const D = `${T}/dokumenti/:dokumentId`, naDokumentu = { tvrtkaId, dokumentId: z.uuid() };
export const STANJA = ["ceka", "pitanje", "provjera", "proknjizen", "spremljen"] as const satisfies Dokument["stanje"][];

async function nadji(knjige: Knjige, id: string) {
  const d = (await knjige.dokumenti()).find((x) => x.id === id);
  if (!d) throw new Prekrsaj("KN007", "Dokument ne postoji");
  return d;
}
async function bezPrijedloga(knjige: Knjige, id: string) {
  const d = await nadji(knjige, id);
  if (d.paketId || d.izvodId || d.dopunaId) throw new Prekrsaj("KN009", "Iz tog dokumenta već postoji prijedlog");
  if (d.temeljnicaId) throw new Prekrsaj("KN009", "Dokument je već uz temeljnicu");
}

export async function zaAgenta(vrsta: Dokument["vrsta"], sadrzaj: Uint8Array, broj: number, trebaSlika = false) {
  const s = await stranica(vrsta, sadrzaj, broj), imaTekst = s.tekst.length > 40;
  return {
    stranica: broj, brojStranica: s.brojStranica, tekst: imaTekst ? s.tekst.slice(0, 40_000) : undefined,
    slika: trebaSlika || !imaTekst ? { mimeType: "image/jpeg", data: Buffer.from(await s.slika()).toString("base64") } : undefined,
  };
}

export const radnjeDokumenata: Radnja[] = [
  alat("dokumenti_popis", "Dokumenti spremljeni uz tvrtku. ceka = treba ga obraditi, pitanje = čeka osobu, provjera = prijedlog čeka odobrenje. Odgovor osobe na vaše pitanje je u polju odgovor", "GET", `${T}/dokumenti`, "cita",
    z.object({ tvrtkaId, stanje: z.enum(STANJA).optional() }), async ({ knjige }, u) => (await knjige.dokumenti()).filter((d) => !u.stanje || d.stanje === u.stanje)),
  alat("dokument_dodaj", "Sprema izvorni dokument uz tvrtku, da ga osoba vidi pokraj prijedloga. Za XML, CSV i drugi tekst pošaljite tekst doslovno, a za malu sliku ili PDF base64. Datoteku s računala šaljite kroz dokument_posalji, ako taj alat imate", "POST",
    `${T}/dokumenti/dodaj`, "predlaze",
    z.object({ tvrtkaId, naziv: tekst(200).describe("S nastavkom, na primjer racun-15.xml"), tekst: z.string().min(1).max(3_000_000).optional(), base64: z.base64("Base64 nije ispravan").max(3_000_000).optional() }),
    async ({ knjige, korisnik }, u) => {
      if (!u.tekst === !u.base64) throw new Prekrsaj("KN004", "Zadajte ili tekst ili base64");
      const sadrzaj = new Uint8Array(u.tekst ? Buffer.from(u.tekst) : Buffer.from(u.base64!, "base64")), vrsta = prepoznaj(u.naziv, sadrzaj), { id, vecPostoji } = await knjige.dodajDokument(u.naziv, sadrzaj, korisnik.id, vrsta);
      return { dokumentId: id, vrsta, vecPostoji };
    }),
  alat("dokument_procitaj", "Jedna stranica PDF-a ili slika. PDF s tekstom vraća se kao tekst, a sken i fotografija kao slika", "GET", `${D}/procitaj`, "cita",
    z.object({ ...naDokumentu, stranica: z.coerce.number().int().min(1).max(5000).default(1), slika: z.boolean().default(false).describe("true vraća i sliku stranice, ako iz teksta nije jasno što je u kojem stupcu") }),
    async ({ knjige }, u) => {
      const d = await nadji(knjige, u.dokumentId);
      return { naziv: d.naziv, ...(await zaAgenta(d.vrsta, (await knjige.dokument(d.id))!.sadrzaj, u.stranica, u.slika)) };
    }),
  alat("dokumenti_obradi", "Aldo sam pripremi izvode banke (camt.053) i ulazne eRačune (UBL) koji čekaju. Izvod pojedinca ide ravno u kućni proračun. Ostale dokumente pročitajte vi. Ako ishod pita za konto, a iz knjiga je jasan, pozovite ponovno s tim dokumentom i kontom", "POST",
    `${T}/dokumenti/obradi`, "predlaze", z.object({ tvrtkaId, dokumentIds: z.array(z.uuid()).min(1).max(500).optional().describe("Bez ovoga svi koji čekaju"), konto: konto.shape.broj.optional() }),
    async ({ ured, knjige, korisnik }, u) => {
      const t = (await ured.tvrtke(korisnik.id)).find((x) => x.id === u.tvrtkaId)!, svoji = moduliZa(t.vrsta).filter((m) => !t.nedostupni.includes(m));
      return obradi(knjige, korisnik.id, { dokumentIds: u.dokumentIds, konto: u.konto, danas: danas(), nedostupni: SVI_MODULI.filter((m) => !svoji.includes(m)) });
    }),
  alat("dokument_pitaj", "Postavlja osobi pitanje o dokumentu bez kojeg ga ne možete obraditi. Ako prijedlog možete napraviti, pitanje radije upišite uz prijedlog", "POST", `${D}/pitaj`, "predlaze",
    z.object({ ...naDokumentu, pitanje: tekst(500) }),
    async ({ knjige }, u) => {
      await bezPrijedloga(knjige, u.dokumentId);
      await knjige.oznaciDokument(u.dokumentId, { stanje: "pitanje", biljeska: u.pitanje });
    }),
  alat("dokument_zavrsi", "Označava da s dokumentom nema više posla: ne knjiži se, ili je prijedlog u modulu koji ne pamti dokument, na primjer Roba, Plaće i isplate ili Ulaganja", "POST", `${D}/zavrsi`, "predlaze",
    z.object({ ...naDokumentu, biljeska: neobvezno(500).describe("Zašto, ili gdje je prijedlog") }),
    async ({ knjige }, u) => {
      await bezPrijedloga(knjige, u.dokumentId);
      await knjige.oznaciDokument(u.dokumentId, { stanje: "spremljen", biljeska: u.biljeska });
    }),
  radnja("dokument_odgovori", "Odgovara agentu i vraća mu dokument", "POST", `${D}/odgovori`, "predlaze", z.object({ ...naDokumentu, odgovor: neobvezno(1000) }),
    async ({ knjige }, u) => {
      await bezPrijedloga(knjige, u.dokumentId);
      await knjige.oznaciDokument(u.dokumentId, { stanje: "ceka", odgovor: u.odgovor });
    }),
  radnja("dokument_opis", "Koliko stranica dokument ima za pregled i tko ga je digitalno potpisao", "GET", `${D}/opis`, "cita", z.object(naDokumentu),
    async ({ knjige }, u) => {
      const d = await nadji(knjige, u.dokumentId), ima = d.vrsta === "pdf" || d.vrsta === "slika", { sadrzaj } = (await knjige.dokument(d.id))!;
      return {
        stranica: ima ? (await stranica(d.vrsta, sadrzaj, 1)).brojStranica : 0,
        potpisi: d.vrsta === "pdf" ? await procitajPotpise(sadrzaj).catch(() => null) : [],
      };
    }),
];
