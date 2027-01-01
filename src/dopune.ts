import type { RedIzmjene } from "./izmjene.ts";
import type { PrijedlogModula } from "./knjige.ts";
import type { Modul } from "./moduli.ts";
import type { PaketNaProvjeri } from "./paket.ts";

export const DOPUNE = {
  osoba: { naziv: "Nova osoba", moduli: ["kadrovska", "place"] }, radnik: { naziv: "Novi zaposlenik", moduli: ["kadrovska", "place"] },
  sredstvo: { naziv: "Novo sredstvo", moduli: ["imovina"] }, odsutnost: { naziv: "Nova odsutnost", moduli: ["kadrovska"] }, ulaganje: { naziv: "Nova kupnja ili prodaja", moduli: ["ulaganja"] },
  nekretnina: { naziv: "Nova nekretnina", moduli: ["najam"] }, najam: { naziv: "Novi ugovor o najmu", moduli: ["najam"] }, najamnina: { naziv: "Nova najamnina", moduli: ["najam"] }, gost: { naziv: "Novi račun gostu ili provizija", moduli: ["najam"] },
  putni: { naziv: "Novi putni nalog", moduli: ["putni"] }, obracun: { naziv: "Obračun puta", moduli: ["putni"] }, roba: { naziv: "Novi robni dokument", moduli: ["roba"] },
  ulazni: { naziv: "Račun dobavljača", moduli: ["partneri"] }, izlazni: { naziv: "Račun kupcu", moduli: ["fakturiranje"] }, temeljnica: { naziv: "Temeljnica", moduli: [] },
} as const satisfies Record<string, { naziv: string; moduli: Modul[] }>;
export type VrstaDopune = keyof typeof DOPUNE;

export interface NovaDopuna {
  vrsta: VrstaDopune;
  podaci: Record<string, unknown>;
  nedostaje: string[];
  pitanje?: string;
  dokumentId?: string;
}
export interface Dopuna extends Omit<NovaDopuna, "pitanje" | "dokumentId"> {
  id: string;
  pitanje: string | null;
  dokumentId: string | null;
  dokument: string | null;
  predlozio: string;
  kada: string;
}
export type RedDopune = Pick<Dopuna, "id" | "vrsta" | "nedostaje" | "predlozio" | "kada"> & { naslov: string };
export interface NaProvjeri { paketi: PaketNaProvjeri[]; izmjene: RedIzmjene[]; dopune: RedDopune[]; moduli: PrijedlogModula[] }
export interface RedRijesenog { id: string; vrsta: "paket" | "izmjena"; naziv: string; predmet: string | null; odobreno: boolean; komentar: string | null; odlucio: string; odluceno: string }
