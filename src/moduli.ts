import type { PrijedlogModula } from "./knjige.ts";
import type { VrstaKlijenta } from "./ured.ts";

export const MODULI = {
  financijsko: "Financijsko", proracun: "Proračun", fakturiranje: "Fakturiranje", partneri: "Kupci i dobavljači", novac: "Novac", porezi: "PDV", place: "Plaće i isplate", roba: "Roba", imovina: "Dugotrajna imovina", putni: "Putni nalozi", kadrovska: "Kadrovska",
  budzet: "Kućni proračun", netoImovina: "Pregled imovine", ulaganja: "Ulaganja", najam: "Najam", dohodak: "Godišnji porez", arhiv: "Osobni arhiv",
} as const;
export type Modul = keyof typeof MODULI;
export const SVI_MODULI = Object.keys(MODULI) as Modul[];

const POJEDINCA = new Set<Modul>(["budzet", "netoImovina", "ulaganja", "najam", "dohodak", "arhiv"]);
export const moduliZa = (vrsta: VrstaKlijenta): Modul[] =>
  SVI_MODULI.filter((m) => POJEDINCA.has(m) === (vrsta === "pojedinac") && (m !== "proracun" || vrsta === "proracunski"));

const TREBA: Partial<Record<Modul, Modul[]>> = {
  fakturiranje: ["partneri"], roba: ["fakturiranje", "partneri"], novac: ["partneri"], porezi: ["fakturiranje", "partneri"], imovina: ["partneri"], proracun: ["financijsko"], putni: ["place"],
};
export const uskladiModule = (iskljuceni: Modul[]): Modul[] =>
  SVI_MODULI.filter((m) => iskljuceni.includes(m) || TREBA[m]?.some((t) => iskljuceni.includes(t)));
export const promijeniModul = (iskljuceni: Modul[], m: Modul): Modul[] =>
  uskladiModule(iskljuceni.includes(m) ? iskljuceni.filter((x) => x !== m && !TREBA[m]?.includes(x)) : [...iskljuceni, m]);

const PUTOVI: [string, Modul][] = [
  ["proracun", "proracun"], ["racuni/izlazni", "fakturiranje"], ["potrosnja", "fakturiranje"], ["racuni/ulazni", "partneri"], ["uplate", "partneri"], ["roba", "roba"], ["izvodi", "novac"], ["blagajna", "novac"], ["nalozi", "novac"],
  ["place", "place"], ["isplate", "place"], ["radnici", "place"], ["radnici", "kadrovska"], ["osobe", "place"], ["osobe", "kadrovska"], ["kadrovska", "kadrovska"], ["putni", "putni"], ["pdv", "porezi"], ["imovina", "imovina"], ["bruto-bilanca", "financijsko"], ["izvjestaji", "financijsko"], ["rgfi", "financijsko"], ["prijenos", "financijsko"], ["porez-na-dobit", "financijsko"], ["kartica", "financijsko"], ["glavna-knjiga", "financijsko"], ["temeljnice", "financijsko"], ["zakljucna-knjizenja", "financijsko"], ["zakljucenja", "financijsko"],
  ["ulaganja", "ulaganja"], ["dohodak", "dohodak"], ["najam", "najam"], ["budzet", "budzet"], ["arhiv", "arhiv"], ["neto-imovina", "netoImovina"],
];

export const moduliPuta = (put: string): Modul[] => PUTOVI.filter(([p]) => put === `/${p}` || put.startsWith(`/${p}/`)).map(([, m]) => m);

export const MODULI_PRIJEDLOGA: Record<PrijedlogModula["ekran"], Modul[]> = {
  place: ["place"], isplate: ["place"], izvodi: ["novac"], putni: ["putni"], imovina: ["imovina"], osobe: ["kadrovska", "place"], odsutnosti: ["kadrovska"], vrijeme: ["kadrovska"],
  raspored: ["proracun"], plan: ["proracun"], poslovi: ["ulaganja"], dividende: ["ulaganja"], nekretnine: ["najam"], najmovi: ["najam"], turizam: ["najam"], skladiste: ["roba"], pdv: ["porezi"],
};
export const dostupniPrijedlozi = <P extends Pick<PrijedlogModula, "ekran">>(p: P[], nedostupni: Modul[]) => p.filter((x) => MODULI_PRIJEDLOGA[x.ekran].some((m) => !nedostupni.includes(m)));
