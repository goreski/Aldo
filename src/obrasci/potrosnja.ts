import { ispisi } from "../iznos.ts";
import type { Izvjesce } from "../potrosnja.ts";
import type { Postavke } from "../racuni.ts";
import { type Celija, iznos, noviPapir, type Red } from "./papir.ts";

const X = 40, W = 762, SIRINE = [48, 16, 16, 16, 16, 16, 180, 104, 130, 70, 150];

export async function obrazacPotrosnja(d: Pick<Izvjesce, "mjesec" | "redci" | "objekata" | "osnovica" | "porez">, p: Postavke, nacrt: boolean): Promise<Uint8Array> {
  const papir = await noviPapir({ naslov: `Obrazac PP-MI-PO ${d.mjesec.oznaka}`, pismo: "Arimo" }), [g, m] = d.mjesec.oznaka.split("-") as [string, string];
  const sr = (t: string, x: Partial<Celija> = {}): Celija => ({ t, por: "c", ...x }), desno = (t: string): Celija => ({ t, por: "d" });
  papir.nova(841.92, 595.32).tekst("Obrazac PP-MI-PO", X + W, 40, { vel: 10, por: "d" });
  if (nacrt) papir.tekst("Nacrt. Mjesec još traje.", X + W, 54, { vel: 8, por: "d" });
  ([["Nadležno porezno tijelo:", ""], ["NAZIV/IME I PREZIME:", p.naziv], ["ADRESA:", `${p.adresa}, ${p.postanskiBroj} ${p.mjesto}`], ["OIB:", p.oib]] as const).forEach(([t, v], i) => {
    const y = 40 + i * 17;
    papir.tekst(t, X, y, { vel: 9, b: i > 0 }).tekst(v, X + 134, y, { vel: 9.5 }).crta(X + 130, y + 3, X + 430, y + 3);
  });
  papir.tekst("IZVJEŠĆE O OBRAČUNU POREZA NA POTROŠNJU", X + W / 2, 126, { vel: 12, b: true, por: "c" }).tekst(`ZA MJESEC ${m} GODINE ${g}.`, X + W / 2, 142, { vel: 11, b: true, por: "c" });
  const y = papir.tablica({ x: X, y: 154, sirine: SIRINE, vel: 9.5, okvir: 1, zaglavlje: [
    { v: 16, c: [sr("**REDNI BROJ**", { r: 2, vel: 8.5 }), sr("**OPĆINA / GRAD**", { s: 6, vel: 8.5 }), sr("**BROJ UGOSTITELJSKIH OBJEKATA**", { r: 2, vel: 8.5 }), sr("**OSNOVICA**", { r: 2, vel: 8.5 }), sr("**STOPA**", { r: 2, vel: 8.5 }), sr("**POREZ NA POTROŠNJU**", { r: 2, vel: 8.5 })] },
    { v: 16, c: [sr("**ŠIFRA**", { s: 5, vel: 8.5 }), sr("**NAZIV**", { vel: 8.5 })] },
    { v: 12, c: [sr("1", { vel: 7.5 }), sr("2", { s: 5, vel: 7.5 }), ...["3", "4", "5", "6", "7 (5x6)"].map((t) => sr(t, { vel: 7.5 }))] },
  ], redovi: [
    ...Array.from({ length: Math.max(12, d.redci.length) }, (_, i): Red => {
      const r = d.redci[i];
      return { v: 17, c: r ? [sr(String(i + 1)), ...Array.from({ length: 5 }, (_, j) => sr(r.opcina?.[j] ?? "")), { t: r.naziv }, sr(String(r.objekata)), desno(iznos(r.osnovica, true)), sr(`${ispisi(r.postotak, 2, 0)} %`), desno(iznos(r.porez, true))] : SIRINE.map(() => ({})) };
    }),
    { v: 18, c: [{ t: "**UKUPNO:**", s: 7 }, sr(String(d.objekata)), desno(iznos(d.osnovica, true)), { pod: "#7f7f7f" }, desno(iznos(d.porez, true))] },
  ] }) + 34;
  papir.tekst("DATUM SASTAVLJANJA:", X, y, { vel: 9, b: true }).crta(X + 112, y + 3, X + 270, y + 3).tekst("POTVRDA PRIMITKA:", X, y + 32, { vel: 9, b: true }).crta(X + 112, y + 35, X + 270, y + 35);
  papir.crta(X + 480, y + 3, X + W, y + 3).tekst("(Potpis poreznog obveznika/ovlaštene osobe poreznog obveznika)", X + 480 + (W - 480) / 2, y + 14, { vel: 7.5, por: "c" });
  return papir.pdf();
}
