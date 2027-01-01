export type StanjeIzmjene = "ceka" | "odobreno" | "odbijeno";
export interface Izmjena {
  id: string;
  radnja: string;
  ulaz: Record<string, unknown>;
  razlog: string | null;
  predlozioId: string;
  predlozio: string;
  kada: string;
  stanje: StanjeIzmjene;
  komentar: string | null;
  odlucio: string | null;
  odluceno: string | null;
}
export type RedIzmjene = Pick<Izmjena, "id" | "radnja" | "razlog" | "predlozio" | "kada"> & { naziv: string; predmet: string | null };

export type VrstaPolja = "tekst" | "broj" | "iznos" | "datum" | "da-ne" | "izbor" | "konto" | "popis" | "oznaka";
export type Vrijednost = string | number | boolean | string[] | null;
export interface PoljeIzmjene {
  put: string;
  vrsta: VrstaPolja;
  decimala?: number;
  mogucnosti?: { id: string; naziv: string }[];
  obavezno: boolean;
  sada: Vrijednost;
  bit: Vrijednost;
}
export interface PregledIzmjene extends Omit<Izmjena, "ulaz" | "predlozioId"> {
  naziv: string;
  predmet: string | null;
  polja: PoljeIzmjene[];
  upozorenja: string[];
  trajno: boolean;
  zapreka: string | null;
  verzija: string;
}
