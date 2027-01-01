import type { Postavke } from "../racuni.ts";
import type { Odjeljak, Odluka } from "../rgfi.ts";
import { dan, noviPapir, type Papir, type Red } from "./papir.ts";

const X = 40, W = 515, SVIJETLO = "#f0f0f0";
const cist = (t: string) => t.replaceAll("**", "");

function zaglavlje(papir: Papir, t: Postavke | null): Papir {
  papir.nova();
  if (t) papir.tekst(t.naziv, X, 58, { vel: 11, b: true }).tekst(`${t.adresa}, ${t.postanskiBroj} ${t.mjesto}`, X, 71, { vel: 9.5 }).tekst(`OIB: ${t.oib}`, X, 83, { vel: 9.5 });
  return papir;
}
function potpis(papir: Papir, y: number, uloga: string, ime: string | undefined): void {
  y = papir.tok(`${uloga}:`, X + 275, y + 34, 240, { vel: 10, por: "c", treba: 60 });
  papir.crta(X + 290, y + 30, X + 500, y + 30, 0.7);
  if (ime) papir.odlomak(cist(ime), X + 275, y + 34, 240, { vel: 9.5, por: "c" });
}

export async function biljeskePdf(godina: number, odjeljci: Odjeljak[], t: Postavke | null, sastavljeno: string | undefined, zastupnik: string | undefined): Promise<Uint8Array> {
  const naslov = `Bilješke uz financijske izvještaje za ${godina}.`, papir = zaglavlje(await noviPapir({ naslov, pismo: "Tinos", dno: 52 }), t);
  papir.tekst("BILJEŠKE UZ FINANCIJSKE IZVJEŠTAJE", 298, 118, { vel: 14, b: true, por: "c" }).tekst(`za ${godina}. godinu`, 298, 134, { vel: 11, por: "c" });
  let y = 156;
  odjeljci.forEach((o, i) => {
    y = papir.tok(`**${i + 1}. ${o.naslov}**`, X, y, W, { vel: 11.5, treba: 46 }) + 4;
    for (const p of o.odlomci) y = papir.tok(cist(p), X, y, W, { vel: 10.5, treba: 14 }) + 4;
    if (o.tablica) {
      const { sirine, zaglavlje: z, redovi, zbroj, tekst } = o.tablica;
      const red = (r: string[], masno: boolean): Red => ({ v: 15, c: r.map((c, j) => ({ t: masno || (!z.length && !j) ? `**${cist(c)}**` : cist(c), por: tekst.includes(j) ? "l" : "d" })) });
      y = papir.tablica({ x: X, y: y + 3, sirine, vel: 9.2, rub: 3.5, zaglavlje: z.length ? [{ v: 18, c: z.map((c) => ({ t: `**${c}**`, por: "c", pod: SVIJETLO })) }] : [], redovi: redovi.map((r) => red(r, !!zbroj && /31\.12\./.test(r[0]!))) }) + 4;
    }
    y += 9;
  });
  y = papir.tok(`${t?.mjesto ? `${t.mjesto}, ` : ""}${sastavljeno ? `${dan(sastavljeno)}.` : "[Dopunite: datum sastavljanja]"}`, X, y + 10, 220, { vel: 10.5, treba: 110 });
  potpis(papir, y - 34, "Osoba ovlaštena za zastupanje", zastupnik);
  return papir.stranice(`${naslov.replace(/\.$/, "")}, ${t?.naziv ?? ""}`).pdf();
}

export async function odlukaPdf(o: Odluka, t: Postavke | null): Promise<Uint8Array> {
  const papir = zaglavlje(await noviPapir({ naslov: `${o.naslov} ${o.podnaslov}`, pismo: "Tinos", dno: 52 }), t);
  let y = papir.tok(cist(o.uvod), X, 120, W, { vel: 11.5 }) + 26;
  y = papir.tok(`**${o.naslov}**`, X, y, W, { vel: 14, por: "c" }) + 3;
  y = papir.tok(`**${o.podnaslov}**`, X, y, W, { vel: 11.5, por: "c" }) + 20;
  o.tocke.forEach((p, i) => { y = papir.tok(o.tocke.length > 1 ? `${["I.", "II.", "III.", "IV."][i]} ${cist(p)}` : cist(p), X, y, W, { vel: 11.5 }) + 10; });
  y = papir.tok(`${t?.mjesto ? `${t.mjesto}, ` : ""}${o.datum ? `${dan(o.datum)}.` : "[Dopunite: datum]"}`, X, y + 16, 220, { vel: 11, treba: 110 });
  potpis(papir, y - 34, o.potpis, o.ime);
  return papir.pdf();
}
