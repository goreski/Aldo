import { NOVI_PD, type PrijavaPd } from "../pd.ts";
import type { Postavke } from "../racuni.ts";
import { type Celija, dan, iznos, noviPapir, type Red, znamenke } from "./papir.ts";

const SIVO = "#d9d9d9", SVIJETLO = "#f3f3f3", TAMNO = "#bfbfbf";
const STARI = `I. DOBIT / GUBITAK IZ RAČUNA DOBITI I GUBITKA
1|UKUPNI PRIHODI
2|UKUPNI RASHODI
3*|**DOBIT (r. br. 1. – r. br. 2.)**
4*|**GUBITAK (r. br. 2. – r. br. 1.)**
II. POVEĆANJE DOBITI / SMANJENJE GUBITKA
5|Amortizacija (čl. 12. st. 13., 16., 17., 18. i 19. Zakona)
6|50% troškova reprezentacije (čl. 7. st. 1. t. 3. Zakona)
7|Iznos nepriznatih troškova za osobni prijevoz (čl. 7. st. 1. t. 4. Zakona)
8|Manjkovi na imovini iznad visine utvrđene odlukom Hrvatske gospodarske komore, odnosno Hrvatske obrtničke komore (čl. 7. st. 1. t. 5. Zakona)
9|Rashodi utvrđeni u postupku nadzora, troškovi prisilne naplate poreza i drugih davanja i zatezne kamate između povezanih osoba (čl. 7. st. 1. t. 6, 8. i 12. Zakona)
10|Dobit kontroliranog inozemnog društva (čl. 30.b i 30.c Zakona)
11|Troškovi kazni za prekršaje i prijestupe (čl. 7. st. 1. t. 7. Zakona)
12|Prekoračeni troškovi zaduživanja (čl. 30.a Zakona)
13|Povlastice i drugi oblici imovinskih koristi (čl. 7. st. 1. t .9. i čl. 7.a Zakona)
14|Rashodi darovanja iznad propisanih svota (čl. 7. st. 1. t. 10. Zakona)
15|Kamate na zajmove dioničara i članova društva (čl. 8. Zakona)
16|Kamate između povezanih osoba (čl. 14. Zakona)
17|Rashodi od nerealiziranih gubitaka (čl. 7. st. 1. t. 1. Zakona)
18|Amortizacija iznad propisanih stopa (čl. 12. st. 5. i 6. Zakona i čl. 22. Pravilnika)
19|Iznos povećanja porezne osnovice zbog promjene metode utvrđivanja porezne osnovice (čl. 16. Zakona)
20|Vrijednosno usklađenje i otpis potraživanja (čl. 9. Zakona)
21|Vrijednosno usklađenje zaliha (čl. 10. Zakona)
22|Vrijednosno usklađenje financijske imovine (čl. 10. Zakona)
23|Troškovi rezerviranja (čl. 11. Zakona)
24|Povećanja porezne osnovice za sve druge rashode (čl. 7. st.1. t. 13. Zakona)
25|Povećanja dobiti za ostale prihode, druga povećanja dobiti (čl. 17. Zakona, čl. 30.d do 30.i Zakona te ostala propisana povećanja)
26*|UKUPNA POVEĆANJA DOBITI / SMANJENJA GUBITKA (r. br. 5. do 25.)
III. SMANJENJE DOBITI / POVEĆANJE GUBITKA
27|Prihodi od dividendi i udjela u dobiti (čl. 6. st. 1. t. 1. Zakona)
28|Potpore u slučaju posebnih okolnosti (čl. 6. st. 6. Zakona)
29|Prihodi od naplaćenih otpisanih potraživanja (čl. 6. st. 1. t. 3. Zakona)
30|Nerealizirani dobici i ostali rashodi ranijih razdoblja (čl. 6. st. 1. t. 2. i st. 2. Zakona)
31|Smanjenje dobiti za ostale prihode i ostala umanjenja
32|Smanjenje dobiti zbog promjene metode utvrđivanja porezne osnovice (čl. 16. Zakona)
33|Trošak amortizacije koji ranije nije bio priznat (čl. 6. st. 1. t. 4. Zakona)
34|**Ukupni iznos državnih potpora, čl. 6. st. 1. t. 5.** (r. br. 34.1. i r. br. 34.2.)
34.1|Državna potpora za obrazovanje i izobrazbu (čl. 14. Pravilnika)
34.2|Državna potpora za istraživačko razvojne projekte (čl.15. Pravilnika)
35*|UKUPNA SMANJENJA DOBITI / POVEĆANJA GUBITKA (r. br. 27. do 34.)
IV. POREZNA OSNOVICA
36|Dobit / gubitak nakon povećanja i smanjenja\\n(r. br. 3. + r. br. 26. – r. br. 35.) ili (r. br. 4. – r. br. 26. + r. br. 35.)
37|Preneseni porezni gubitak (čl. 17. Zakona)
38*|**Porezna osnovica** (r. br. 36. – r. br. 37.)
V. POREZNI GUBITAK
39|Dobit / gubitak nakon povećanja i smanjenja\\n(r. br. 3. + r. br. 26. – r. br. 35.) ili (r. br. 4. – r. br. 26. + r. br. 35.)
40|Preneseni porezni gubitak (čl. 17. Zakona)
41*|**Porezni gubitak za prijenos** (r. br. 39. – r. br. 40.)
VI. POREZNA OBVEZA
42|Porezna osnovica (r. br. 38.)
43|Porezna stopa (čl. 28. Zakona)
44*|**Porezna obveza** (r. br. 42. × r. br. 43.)
VII. POREZNE OLAKŠICE, OSLOBOĐENJA I POTICAJI
45|**Olakšice i oslobođenja za potpomognuta područja** (r. br. 46. + r. br. 47.)
46|Olakšice i oslobođenja na području Grada Vukovara (čl. 28.a st. 1. Zakona i čl. 42. Pravilnika)
47|Olakšice i oslobođenja na području I. skupine (čl. 28.a st. 2. Zakona i čl. 42. Pravilnika)
48|
49|**Olakšice prema čl. 12., 13. i 20. Zakona o poticanju ulaganja i čl. 43.a st. 1. Pravilnika** (r. br. 49.1. + r. br. 49.2. + r. br. 49.3. + r. br. 49.4.)
49.1|Iznos olakšice za mikropoduzetnike uz primjenu umanjene stope za 50%
49.2|Iznos olakšice uz primjenu umanjene stope za 50%
49.3|Iznos olakšice uz primjenu umanjene stope za 75%
49.4|Iznos olakšice uz primjenu umanjene stope za 100%
50|**Olakšice prema čl. 31. st. 1. Zakona o poticanju ulaganja i čl. 43.a st. 2. i 3. Pravilnika** (r. br. 50.1. + r. br. 50.2. + r. br. 50.3. + r. br. 50.4.)
50.1|Iznos olakšice za mikropoduzetnike uz primjenu umanjene stope za 50%
50.2|Iznos olakšice uz primjenu umanjene stope za 50%
50.3|Iznos olakšice uz primjenu umanjene stope za 75%
50.4|Iznos olakšice uz primjenu umanjene stope za 100%
51|**Ukupni iznos poticanja ulaganja** (r. br. 49. + r. br. 50.)
52|**Ukupni iznos olakšica, oslobođenja i poticaja (r. br. 45. + r. br. 51.)**
VIII. POREZNA OBVEZA NAKON ODBITKA OLAKŠICA, OSLOBOĐENJA I POTICAJA
53*|Porezna obveza (r. br. 44. – r. br. 52.)
54*|Uračunavanje poreza plaćenog u inozemstvu (čl. 30. Zakona)
55*|Porezna obveza (r. br. 53. – r. br. 54.)
56*|Uplaćeni predujmovi
57*|Razlika za uplatu (r. br. 55. – r. br. 56.)
58*|Razlika za povrat (r. br. 56. – r. br. 55.)
59*|Predujmovi za sljedeće porezno razdoblje (čl. 47. st. 3. t. 59. Pravilnika)`.split("\n");
const IZMJENE: Record<string, string> = {
  28: "Umanjenja porezne osnovice za određene prihode (čl. 6. st. 6. Zakona, čl. 9. st. 6. Zakona)",
  32: "Smanjenja dobiti zbog promjene metode utvrđivanja porezne osnovice (čl. 16. Zakona)",
  49: "**Poticanje ulaganja čl. 43.a st. 1. Pravilnika** (r. br. 49.1. + r. br. 49.2. + r. br. 49.3. + r. br. 49.4.)",
  49.1: "Iznos olakšice za mikropoduzetnike primjena pravila umanjenja za 50%", 49.2: "Iznos olakšice – primjena pravila umanjenja za 50%", 49.3: "Iznos olakšice – primjena pravila umanjenja za 75%", 49.4: "Iznos olakšice – primjena pravila umanjenja za 100%",
  50: "**Poticanje ulaganja u djelatnosti turizma čl. 43.a st. 1. Pravilnika** (r. br. 50.1. + r. br. 50.2. + r. br. 50.3)",
  50.1: "Iznos olakšice – primjena pravila umanjenja za 50%", 50.2: "Iznos olakšice – primjena pravila umanjenja za 75%", 50.3: "Iznos olakšice – primjena pravila umanjenja za 100%", 50.4: "",
};
const NOVI = STARI.flatMap((x) => {
  const broj = x.split("|")[0]!, novi = IZMJENE[broj] === undefined ? x : `${broj}|${IZMJENE[broj]}`;
  return broj === "33" ? [novi, "33.a|Ukupan iznos sponzorstava (čl. 6. st. 1. t. 6. Zakona)"] : [novi];
});

export async function obrazacPd(d: PrijavaPd, p: Postavke, nacrt: boolean): Promise<Uint8Array> {
  const papir = await noviPapir({ naslov: `Obrazac PD ${d.godina}`, pismo: "Arimo", dno: 44 }), X = 28, novi = d.godina >= NOVI_PD, REDCI = novi ? NOVI : STARI, sivo = (t: string, x: Partial<Celija> = {}): Celija => ({ t: `**${t}**`, pod: SIVO, por: "c", ...x });

  papir.nova().tekst("MINISTARSTVO FINANCIJA", 58, 82, { vel: 12, b: true }).tekst("POREZNA UPRAVA", 58, 95, { vel: 12, b: true }).tekst("OBRAZAC PD", 527, 82, { vel: 12, b: true, por: "d" }).tekst("PRIJAVA POREZA NA DOBIT", 302, 178, { vel: 14, b: true, por: "c" });
  if (nacrt) papir.tekst("Nacrt. Unos još nije spremljen.", 302, 120, { vel: 9, por: "c" });
  papir.tekst(`za razdoblje  od  ${dan(d.od)}.  do  ${dan(d.do)}.`, 302, 210, { vel: 12, b: true, por: "c" }).tekst("(dan, mjesec, godina)", 295, 225, { vel: 7.5, por: "c" }).tekst("(dan, mjesec, godina)", 400, 225, { vel: 7.5, por: "c" })
    .okvir(72, 267, 459, 28, 1.5).tekst("Osobni identifikacijski broj (OIB)", 77, 286, { vel: 13.5, b: true }).tekst(znamenke(p.oib), 300, 286, { vel: 13 })
    .okvir(70, 342, 463, 61, 1.5).tekst("Naziv / ime i prezime poreznog obveznika", 302, 362, { vel: 13.5, b: true, por: "c" }).crta(71, 366, 532, 366, 0.4).tekst(p.naziv, 302, 380, { vel: 11, por: "c" }).crta(71, 385, 532, 385, 0.4).tekst(`${p.adresa}, ${p.postanskiBroj} ${p.mjesto}`, 302, 398, { vel: 10, por: "c" })
    .okvir(37, 530, 529, 48, 1.5).tekst("Broj zaposlenih na osnovi stvarnih sati rada (cijeli broj) na kraju poreznog razdoblja", 43, 553, { vel: 10, b: true }).tekst(d.unos.brojZaposlenih === null ? "|__|__|__|__|__|__|" : znamenke(String(d.unos.brojZaposlenih).padStart(6, "0")), 464, 553, { vel: 10 })
    .okvir(37, 641, 529, 121, 1.5).tekst("Potvrda primitka prijave", 302, 653, { vel: 12, b: true, por: "c" }).tekst("(popunjava Porezna uprava)", 302, 664, { vel: 7.5, por: "c" }).tekst("(Nadnevak)", 157, 746, { vel: 12, por: "c" }).tekst("(Potpis)", 474, 746, { vel: 12, por: "c" });

  const S = [37, 342, 160], KUCICA = 13;
  const redovi = (r: string[]): Red[] => r.flatMap((x): Red[] => {
    const m = /^([\d.]+a?)(\*?)\|(.*)$/.exec(x);
    if (!m) return [{ v: 15.5, uz: true, c: [{}, { t: `**${x}**`, s: 2, vel: 9.5 }] }];
    const [, broj, siva, t] = m as unknown as [string, string, string, string], pod = siva ? SVIJETLO : undefined, prazan = broj === "48", nema = prazan || (novi && broj === "50.4");
    const c: Celija = broj === "43" ? { t: `${iznos(d.redci["43"])} %`, por: "d" } : { kucice: { n: KUCICA, c: nema ? undefined : d.redci[broj]! } };
    return [{ v: 15, c: [{ t: broj === "33.a" ? broj : `${broj}.`, pod }, { t: t.replace("\\n", "\n"), pod }, c] }, ...(prazan ? Array.from({ length: 3 }, (): Red => ({ v: 15, c: [{}, {}, { kucice: { n: KUCICA } }] })) : [])];
  });
  const i35 = REDCI.findIndex((x) => x.startsWith("35")), zaglavlje: Red = { v: 24, c: [sivo("R.br.", { vel: 11 }), sivo("OPIS", { vel: 11 }), { t: "**IZNOS**\n(u eurima i centima)", pod: SIVO, por: "c" }] };
  papir.nova().tekst("UTVRĐIVANJE POREZNE OSNOVICE I POREZNE OBVEZE", 298, 82, { vel: 12, b: true, por: "c" });
  papir.tablica({ x: X, y: 92, sirine: S, vel: 8.6, rub: 4, okvir: 1.3, redovi: [zaglavlje, ...redovi(REDCI.slice(0, i35))] });
  papir.nova();
  papir.tablica({ x: X, y: 62, sirine: S, vel: 8.6, rub: 4, okvir: 1.3, redovi: [{ v: 13, c: [{ pod: TAMNO }, { pod: TAMNO }, { pod: TAMNO }] }, ...redovi(REDCI.slice(i35))] });

  papir.nova();
  const broj = (c: number): Celija => ({ t: iznos(c), por: "d", vel: 9 }), god = (t: string, r: number): Celija => ({ t: `**${t}**`, r, pod: TAMNO, por: "c" });
  let y = papir.tablica({ x: X, y: 60, sirine: [88, 60, 92, 79, 73, 74, 73], vel: 11, rub: 3, okvir: 1.3, redovi: [
    { c: [{ t: "**IX. PREGLED NEISKORIŠTENIH PRAVA NA PRIJENOS GUBITKA PREMA GODINAMA NASTANKA**", s: 7, vel: 9.5 }], v: 15 },
    { c: [sivo("Nastali događaj", { s: 2, pod: TAMNO }), ...["Preneseni porezni gubitak", "Dobit u poslovnoj godini", "Gubitak u poslovnoj godini", "Porezni gubitak za koji prestaje pravo prijenosa", "Prijenos poreznog gubitka u sljedeće porezno razdoblje"].map((t) => sivo(t, { pod: TAMNO }))] },
    { v: 16, c: [{ pod: TAMNO }, sivo("Godina"), sivo("Iznosi (u eurima i centima)", { s: 5, vel: 9 })] },
    ...d.gubici.map((g, i): Red => ({ v: i === 10 ? 28 : 16, c: [...(i === 0 ? [god("Prethodna razdoblja po godinama", 10)] : i === 10 ? [god("Porezno razdoblje", 1)] : []), { t: String(g.godina), por: "c", vel: 9 }, broj(g.preneseni), broj(g.dobit), broj(g.gubitak), broj(g.prestaje), broj(g.zaPrijenos)] })),
  ] });
  const x = d.darovanja, K = 10, kuc = (c?: number): Celija => ({ kucice: { n: K, c } }), primatelji = Array.from({ length: Math.max(7, d.unos.darovanja.primatelji.length) }, (_, i) => d.unos.darovanja.primatelji[i]), ispuna: Celija = { pod: TAMNO };
  y = papir.tablica({ x: X, y, sirine: [36, 218, 58, 46, 181], vel: 9.3, rub: 4, okvir: 1.3, redovi: [
    { v: 15, uz: true, c: [{}, { t: "**X. RASHODI DAROVANJA**", s: 4 }] },
    { v: 42, c: [sivo("R.br."), sivo("Svrha darovanja", { s: 3 }), { t: "**Iznos darovanja**\n(u eurima i centima)", pod: SIVO, por: "c" }] },
    { v: 24, c: [{ t: "1." }, { t: "Ukupan iznos darovanja za svrhe iz članka 7. stavka 7. Zakona, isključujući iznos darovanja iz članka 30. stavaka 2. i 4. Pravilnika", s: 3 }, kuc(x.opca)] },
    { v: 24, c: [{ t: "1.1." }, { t: "Postotak udjela rashoda darovanja u ukupnim prihodima prethodnog poreznog razdoblja", s: 2 }, { t: `**${iznos(x.udioPrethodne)} %**`, por: "d" }, ispuna] },
    { v: 24, c: [{ t: "1.2." }, { t: "Postotak udjela rashoda darovanja u ukupnim prihodima poreznog razdoblja", s: 2 }, { t: `**${iznos(x.udioTekuce)} %**`, por: "d" }, ispuna] },
    { v: 24, c: [{ t: "2." }, { t: "Ukupan iznos darovanja hrane za svrhe iz članka 30. stavka 4. Pravilnika", s: 3 }, kuc(x.hrana)] },
    { v: 15, c: [{ t: "3." }, { t: "Ukupan iznos darovanja za svrhe iz članka 30. stavka 2. Pravilnika", s: 3 }, kuc(x.posebna)] },
    { v: 15, c: [{}, { t: "Naziv primatelja", por: "c", pod: SIVO }, { t: "OIB", por: "c", s: 2, pod: SIVO }, ispuna] },
    ...primatelji.map((r, i): Red => ({ v: 15, c: [{ t: `3.${i + 1}.` }, { t: r?.naziv }, { t: r?.oib, s: 2, por: "c" }, kuc(r?.iznos)] })),
    { v: 15, c: [{ t: "4." }, { t: "**Ukupan iznos darovanja (r.br. 1. + r.br. 2. + r.br. 3.)**", s: 3 }, kuc(x.ukupno)] },
    { v: 15, c: [{ t: "5." }, { t: "**Ukupan iznos porezno priznatih rashoda darovanja**", s: 3 }, kuc(x.priznato)] },
  ] });
  if (novi) {
    papir.nova();
    const zaPovrat = d.unos.povrat === "racun" ? d.redci["58"]! : 0, crta = "_____________";
    papir.tekst("XI. POVRAT POREZA", 43, 90, { vel: 11 });
    papir.kvadratic(76, 119, 11, zaPovrat > 0).tekst(`iznos za povrat: ${zaPovrat ? iznos(zaPovrat) : crta}   račun za povrat: ${zaPovrat ? p.iban : crta.repeat(2)}`, 94, 128, { vel: 10.5 });
    papir.kvadratic(76, 162, 11, false).tekst(`iznos za preknjiženje i račun: ${crta}, ${crta.repeat(2)}`, 94, 171, { vel: 10.5 }).tekst(`${crta}, ${crta.repeat(2)}`, 235, 190, { vel: 10.5 });
    papir.kvadratic(76, 205, 11, false).tekst(`iznos ustupa (cesija): ${crta}`, 94, 214, { vel: 10.5 });
    y = 250;
  }
  if (y > papir.visina - 90) { papir.nova(); y = 40; }
  papir.tekst("ZA ISTINITOST I VJERODOSTOJNOST PODATAKA JAMČIM VLASTITIM POTPISOM", 306, y + 28, { vel: 9, b: true, por: "c" }).tekst("NADNEVAK   |__|__|  |__|__|  |__|__|__|__|", 43, y + 48, { vel: 9.5 }).crta(288, y + 46, 550, y + 46).tekst("(porezni obveznik/opunomoćenik/ovlašteni porezni savjetnik)", 419, y + 55, { vel: 8, por: "c" });
  return papir.pdf();
}
