export type Vrijednost = string | number | null | undefined;

const abeceda = new Intl.Collator("hr", { numeric: true, sensitivity: "base" });
const usporedi = (a: string | number, b: string | number) => (typeof a === "number" && typeof b === "number" ? a - b : abeceda.compare(String(a), String(b)));
const prazno = (v: Vrijednost): v is null | undefined | "" => v === null || v === undefined || v === "";

export const smjer = (red: string, stupac: string) => (red === stupac ? "ascending" : red === `-${stupac}` ? "descending" : undefined);
export const nakonKlika = (red: string, stupac: string) => (red === stupac ? `-${stupac}` : stupac);

export function slozi<T>(zapisi: T[], red: string, pocetni: string, stupci: (z: T) => Record<string, Vrijednost>): T[] {
  if (red === pocetni) return zapisi;
  const ime = red.replace(/^-/, "");
  if (ime === pocetni.replace(/^-/, "")) return zapisi.toReversed();
  const znak = red.startsWith("-") ? -1 : 1;
  return zapisi.map((z) => [stupci(z)[ime], z] as const).sort(([a], [b]) => (prazno(a) || prazno(b) ? Number(prazno(a)) - Number(prazno(b)) : znak * usporedi(a, b))).map(([, z]) => z);
}
