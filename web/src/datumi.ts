import { ispisiDatum } from "../../src/datum.ts";

export type VrstaDatuma = "date" | "month" | "datetime-local";

const DIJELOVI: Record<VrstaDatuma, [number, string][]> = {
  date: [[2, "."], [2, "."], [4, ""]],
  month: [[2, "."], [4, ""]],
  "datetime-local": [[2, "."], [2, "."], [4, " "], [2, ":"], [2, ""]],
};
const ISO: Record<VrstaDatuma, RegExp> = { date: /^\d{4}-\d\d-\d\d$/, month: /^\d{4}-\d\d$/, "datetime-local": /^\d{4}-\d\d-\d\dT\d\d:\d\d/ };
export const jeDatum = (t: string | undefined): t is VrstaDatuma => !!t && Object.hasOwn(DIJELOVI, t);

export const uPrikaz = (v: string, vrsta: VrstaDatuma): string =>
  !ISO[vrsta].test(v) ? "" : vrsta === "month" ? `${v.slice(5, 7)}.${v.slice(0, 4)}` : ispisiDatum(v) + (vrsta === "date" ? "" : ` ${v.slice(11, 16)}`);

export function uredi(t: string, vrsta: VrstaDatuma): string {
  t = t.trim();
  if (ISO[vrsta].test(t)) return uPrikaz(t, vrsta);
  const dijelovi = DIJELOVI[vrsta];
  let r = "", dio = 0, znamenke = "";
  const zatvori = () => { r += znamenke.padStart(2, "0") + dijelovi[dio]![1]; znamenke = ""; dio++; };
  for (const z of t) {
    if (dio === dijelovi.length) break;
    if (/\d/.test(z)) { znamenke += z; if (znamenke.length === dijelovi[dio]![0]) zatvori(); } else if (znamenke && dijelovi[dio]![0] === 2) zatvori();
  }
  return r + znamenke;
}

export const dopisi = (t: string, prije: string, naKraju: boolean, vrsta: VrstaDatuma): string => (naKraju && t.length > prije.length ? uredi(t, vrsta) : t);

export function procitajDatum(t: string, vrsta: VrstaDatuma): string | null {
  const m = (vrsta === "month" ? /^()(\d\d)\.(\d{4})()$/ : vrsta === "date" ? /^(\d\d)\.(\d\d)\.(\d{4})()$/ : /^(\d\d)\.(\d\d)\.(\d{4})( \d\d:\d\d)$/).exec(uredi(t, vrsta));
  if (!m) return null;
  const mjesec = `${m[3]}-${m[2]}`, dan = `${mjesec}-${m[1] || "01"}`, d = new Date(`${dan}T00:00Z`), sat = m[4]!.trim();
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dan || dan < "1900" || (sat && !/^([01]\d|2[0-3]):[0-5]\d$/.test(sat))) return null;
  return vrsta === "month" ? mjesec : sat ? `${dan}T${sat}` : dan;
}
