import { ispisiDatum } from "../../src/datum.ts";
import { ispisi } from "../../src/iznos.ts";
import { kalendar } from "./jezik.ts";

export const datum = ispisiDatum;
export const uIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const kada = (t: string) => { const d = new Date(t); return `${datum(uIso(d))} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export const danas = () => uIso(new Date());
export const nazivMjeseca = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString(kalendar, { month: "long", year: "numeric" });

const cisto = (t: string) => t.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function odgovara(tekst: string, trazi: string): boolean {
  const t = cisto(tekst);
  return cisto(trazi).split(/\s+/).every((r) => t.includes(r));
}

export function nadji<T>(zapisi: T[], tekst: (z: T) => string, trazi: string): T[] {
  const t = cisto(trazi).trim(), nadjeni = zapisi.filter((z) => odgovara(tekst(z), t)), pocinje = (z: T) => cisto(tekst(z)).startsWith(t);
  return t ? [...nadjeni.filter(pocinje), ...nadjeni.filter((z) => !pocinje(z))] : nadjeni;
}
export const velicina = (b: number): string => {
  const n = Math.min(Math.floor(Math.log(Math.max(b, 1)) / Math.log(1000)), 4);
  return `${ispisi(Math.round((b / 1000 ** n) * 10), 1, 0)} ${["B", "kB", "MB", "GB", "TB"][n]}`;
};
