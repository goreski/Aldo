import { kljucIsteka, stanjeArhiva } from "./arhiv.ts";
import type { Centi, Knjige } from "./knjige.ts";
import type { Modul } from "./moduli.ts";
import { istjece, obvezeNajma, stanjeUgovora, type VrstaObveze } from "./najam.ts";
import { kljucRoka, plusDana, rokoviJoppd, rokoviPdv } from "./rokovi.ts";

export type Novost =
  | { vrsta: "pdv-kasni"; koliko: number }
  | { vrsta: "pdv-rok"; oznaka: string; rok: string }
  | { vrsta: "joppd"; isplata: string; rok: string }
  | { vrsta: "neposlani"; koliko: number }
  | { vrsta: "odbijen"; id: string; oznaka: string }
  | { vrsta: "certifikat"; do: string; istekao: boolean }
  | { vrsta: "pitanja"; koliko: number }
  | { vrsta: "istek"; id: string; naziv: string; do: string; isteklo: boolean }
  | { vrsta: "najam-kasni"; koliko: number; iznos: Centi }
  | { vrsta: "najam-istjece"; id: string; najmoprimac: string; do: string }
  | { vrsta: "najam-rok"; kljuc: string; obveza: VrstaObveze; rok: string; iznos: Centi | null }
  | { vrsta: "kupci-kasne" | "nase-dospjelo"; koliko: number; iznos: Centi };

const PDV_PRIJE = 10, JOPPD_PRIJE = 3, CERTIFIKAT_PRIJE = 30, NAJAM_PRIJE = 7, ODBIJEN_NAKON = 60, ISTEK_NAKON = 30;

export async function novosti(knjige: Knjige, o: { danas: string; nedostupni: Modul[]; certifikatDo?: string }): Promise<Novost[]> {
  const { danas } = o, ima = (m: Modul) => !o.nedostupni.includes(m), n: Novost[] = [], uskoro: Novost[] = [];

  const obavljeno = new Set((await knjige.obavljeniRokovi()).map((x) => x.kljuc));
  if (ima("porezi")) {
    const { prviDatum } = await knjige.stanje(), od = plusDana(danas, -365);
    const otvorena = !prviDatum ? [] : (await rokoviPdv(knjige, await knjige.postavke(), prviDatum, od, plusDana(danas, PDV_PRIJE))).filter((r) => r.do < danas && r.do >= od && !r.zakljucen && !obavljeno.has(kljucRoka.pdv(r.oznaka)));
    const kasni = otvorena.filter((r) => r.rok < danas).length;
    if (kasni) n.push({ vrsta: "pdv-kasni", koliko: kasni });
    for (const r of otvorena) if (r.rok >= danas) (r.rok <= plusDana(danas, 2) ? n : uskoro).push({ vrsta: "pdv-rok", oznaka: r.oznaka, rok: r.rok });
  }
  if (ima("place")) for (const { isplata, rok } of await rokoviJoppd(knjige))
    if (rok >= danas && isplata <= plusDana(danas, JOPPD_PRIJE) && !obavljeno.has(kljucRoka.joppd(isplata))) (isplata <= danas ? n : uskoro).push({ vrsta: "joppd", isplata, rok });
  if (ima("fakturiranje")) {
    const neposlani = new Set([...await knjige.bezJira(), ...(await knjige.otvoreniERacuni()).filter((r) => r.stanje === "ceka")].filter((r) => r.trajna).map((r) => r.id)).size;
    if (neposlani) n.push({ vrsta: "neposlani", koliko: neposlani });
    for (const r of await knjige.racuni("izlazni", { od: plusDana(danas, -ODBIJEN_NAKON), do: danas })) if (r.slanje === "odbijen" && !r.storniran) n.push({ vrsta: "odbijen", id: r.id, oznaka: r.oznaka });
    if (o.certifikatDo && o.certifikatDo <= plusDana(danas, CERTIFIKAT_PRIJE)) { const istekao = o.certifikatDo < danas; (istekao ? n : uskoro).push({ vrsta: "certifikat", do: o.certifikatDo, istekao }); }
  }
  if (ima("najam")) {
    const svi = await knjige.najam(), ugovori = svi.ugovori.filter((u) => u.potvrdeno), kasne = ugovori.map((u) => stanjeUgovora(u, svi.primici, danas).dug).filter(Boolean);
    if (kasne.length) n.push({ vrsta: "najam-kasni", koliko: kasne.length, iznos: kasne.reduce((a, d) => a + d, 0) });
    for (const x of obvezeNajma(svi, danas, plusDana(danas, NAJAM_PRIJE))) if (!obavljeno.has(x.kljuc)) (x.datum <= plusDana(danas, 2) ? n : uskoro).push({ vrsta: "najam-rok", kljuc: x.kljuc, obveza: x.vrsta, rok: x.datum, iznos: x.iznos });
    for (const u of ugovori) if (istjece(u, danas)) uskoro.push({ vrsta: "najam-istjece", id: u.id, najmoprimac: u.najmoprimac, do: u.do! });
  }
  if (ima("arhiv")) for (const z of (await knjige.arhiv()).sort((a, b) => (a.vrijediDo ?? "").localeCompare(b.vrijediDo ?? ""))) {
    const stanje = stanjeArhiva(z, danas);
    if ((stanje !== "uskoro" && stanje !== "isteklo") || z.vrijediDo! < plusDana(danas, -ISTEK_NAKON) || obavljeno.has(kljucIsteka({ id: z.id, datum: z.vrijediDo! }))) continue;
    (stanje === "isteklo" ? n : uskoro).push({ vrsta: "istek", id: z.id, naziv: z.naziv, do: z.vrijediDo!, isteklo: stanje === "isteklo" });
  }
  const pitanja = (await knjige.dokumenti()).filter((d) => d.stanje === "pitanje").length;
  if (pitanja) n.push({ vrsta: "pitanja", koliko: pitanja });
  n.push(...uskoro);
  if (ima("partneri")) {
    const dospjele = (await knjige.otvoreneStavke(danas)).filter((s) => s.dospijece && s.dospijece < danas);
    for (const [vrsta, strana] of [["kupci-kasne", 1], ["nase-dospjelo", -1]] as const) {
      const ove = dospjele.filter((s) => strana * s.saldo > 0);
      if (ove.length) n.push({ vrsta, koliko: ove.length, iznos: ove.reduce((a, s) => a + strana * s.saldo, 0) });
    }
  }
  return n;
}
