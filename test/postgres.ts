import { createHash } from "node:crypto";
import { join } from "node:path";
import { odabir, PgPohrana } from "../src/postgres/baza.ts";
import { type Baza, otvoriBazu } from "../src/sqlite/baza.ts";
import { type VrstaBaze, zadana } from "../src/sqlite/pohrana.ts";

const url = process.env.ALDO_TEST_BAZA, pohrane = new Map<string, PgPohrana>();
export const naPostgresu = !!url;
if (url) {
  odabir.oznaka = (mapa) => `t${createHash("sha256").update(mapa).digest("hex").slice(0, 10)}`;
  zadana.pohrana = (mapa) => {
    const p = new PgPohrana(url, mapa);
    pohrane.set(mapa, p);
    return p;
  };
}

export const izravno = (mapa: string, put: string, vrsta: VrstaBaze): Baza => (url ? pohrane.get(mapa)!.otvori(join(mapa, put), vrsta) : otvoriBazu(join(mapa, put), vrsta));
export const okolina = (mapa: string): Record<string, string> => (url ? { ALDO_BAZA: url, ALDO_BAZA_OZNAKA: odabir.oznaka(mapa) } : {});
export const samoSqlite = (...naredbe: string[]): string[] => (url ? [] : naredbe);
