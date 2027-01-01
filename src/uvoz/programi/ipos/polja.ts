import type { Centi } from "../../../knjige.ts";
import type { Zapis } from "../../nexusdb.ts";

export const n = (z: Zapis, polje: string) => Number(z[polje] ?? 0);
export const t = (z: Zapis, polje: string) => String(z[polje] ?? "").trim();
export const centi = (iznos: number): Centi => Math.sign(iznos) * Math.round(Math.abs(iznos) * 100 + 1e-7) || 0;
