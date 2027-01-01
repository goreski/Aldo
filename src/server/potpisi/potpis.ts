import { X509Certificate } from "node:crypto";
import type { PoljePristupa } from "../posrednici/posrednik.ts";
import { prosirenje } from "./cms.ts";
import { jeOid } from "./der.ts";

export interface NacinPotpisa {
  naziv: string;
  opis: string;
  dostupan(): boolean;
  polja: PoljePotpisa[];
  uzPotpis: PoljePotpisa[];
  pronadji(unos: Pristup): Promise<Nadjen[]>;
  potpisi(z: { pristup: Pristup; uz: Pristup; certifikat: X509Certificate }, podaci: Uint8Array): Promise<Uint8Array>;
}
export type Pristup = Record<string, string>;
export interface PoljePotpisa extends PoljePristupa {
  datoteka?: string;
}
export interface Nadjen {
  lanac: X509Certificate[];
  pristup: Pristup;
}

export const racunalo = {
  sustav: process.platform as string,
  samoOvo: false,
};

export const imeIz = (dn: string): string => /^CN=(.*)$/m.exec(dn)?.[1] ?? dn.replaceAll("\n", ", ");

export function zaPotpisivanje(c: X509Certificate): boolean {
  const u = prosirenje(c, "2.5.29.15")?.sadrzaj[1];
  return !c.ca && (u === undefined || (u & 0xc0) !== 0);
}
export function kvalificiran(c: X509Certificate): boolean {
  const izjave = prosirenje(c, "1.3.6.1.5.5.7.1.3")?.djeca ?? [], ima = (o: string) => izjave.some((x) => jeOid(x.djeca[0], o));
  return ima("0.4.0.1862.1.1") && ima("0.4.0.1862.1.4");
}
