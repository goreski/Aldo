import type { PoljePristupa } from "../posrednici/posrednik.ts";

export interface Posta {
  naziv: string;
  polja: PoljePoste[];
  provjeri(p: Pristup): Promise<void>;
  posalji(p: Pristup, poruka: Poruka): Promise<void>;
}

export interface PoljePoste extends PoljePristupa {
  zadano?: string;
}
export type Pristup = Record<string, string>;
export interface Poruka { prima: string; predmet: string; tekst: string }
