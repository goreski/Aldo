import { useEffect, useState } from "react";
import { DOPUNE, type NaProvjeri, type VrstaDopune } from "../../src/dopune.ts";
import type { PrijedlogModula } from "../../src/knjige.ts";
import type { PaketNaProvjeri, SadrzajPaketa } from "../../src/paket.ts";
import { naSlanje, posalji, usePodaci } from "./api.ts";
import { Ikona, type ImeIkone, Radnja } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { tr } from "./jezik.ts";
import { stoNedostaje } from "./nedostaje.ts";
import { datum } from "./oblik.ts";
import { zamijeni } from "./povratak.ts";
import { otvoriRedom, poredaj, sljedeci, type UPopisu, uSlijedu } from "./slijed.ts";

export type Skupina = "knjizenja" | "izvodi" | "place" | "ljudi" | "ostalo" | "izmjene";
export const SKUPINE: Record<Skupina, string> = { knjizenja: tr("Računi i temeljnice"), izvodi: tr("Izvodi"), place: tr("Plaće i isplate"), ljudi: tr("Zaposleni"), ostalo: tr("Ostalo"), izmjene: tr("Postavke i ispravci") };
export type Treba = "odobri" | "dopuni" | "pitanje";
export const TREBA: Record<Treba, string> = { odobri: tr("Pregledaj i odobri"), dopuni: tr("Dopuni podatke"), pitanje: tr("Pogledaj pitanje") };

export interface RedProvjere extends UPopisu {
  skupina: Skupina;
  ikona: ImeIkone;
  naziv: string;
  opis: string;
  vazno: string;
  treba: Treba;
  iznos: number | null;
  tko: string;
  koliko: number;
  odbaci: () => Promise<unknown>;
}

const mjesec = (m: string) => `${Number(m.slice(5))}/${m.slice(0, 4)}`;
const MODUL: Record<PrijedlogModula["ekran"], [Skupina, (oznaka: string) => string]> = {
  place: ["place", (o) => tr`Obračun plaće za ${mjesec(o)}`], isplate: ["place", () => tr("Isplata dobiti ili honorara")], izvodi: ["izvodi", (o) => tr`Izvod ${o}`],
  putni: ["ostalo", (o) => (o ? tr`Obračun putnog naloga ${o}` : tr("Novi putni nalog"))], imovina: ["ostalo", () => tr("Nova sredstva")], osobe: ["ljudi", () => tr("Nove osobe")],
  odsutnosti: ["ljudi", () => tr("Nove odsutnosti")], vrijeme: ["ljudi", (o) => tr`Upisani sati za ${mjesec(o)}`], pdv: ["ostalo", (o) => tr`Ručni podaci u prijavi PDV-a ${o}`],
  raspored: ["ostalo", () => tr("Raspored na izvore i aktivnosti")], plan: ["ostalo", (o) => tr`Financijski plan za ${o}`], poslovi: ["ostalo", () => tr("Nove kupnje i prodaje")], dividende: ["ostalo", () => tr("Nove dividende i kamate")], skladiste: ["ostalo", () => tr("Novi robni dokumenti")],
  nekretnine: ["ostalo", () => tr("Nove nekretnine")], najmovi: ["ostalo", () => tr("Novi ugovori i najamnine")], turizam: ["ostalo", () => tr("Novi računi gostima i provizije")],
};
const JEDAN: Partial<Record<PrijedlogModula["ekran"], string>> = { imovina: tr("Novo sredstvo"), osobe: tr("Nova osoba"), odsutnosti: tr("Nova odsutnost"), poslovi: tr("Nova kupnja ili prodaja"), dividende: tr("Nova dividenda ili kamata"), skladiste: tr("Novi robni dokument"), nekretnine: tr("Nova nekretnina"), najmovi: tr("Novi ugovor ili najamnina"), turizam: tr("Novi račun gostu ili provizija") };
const SA_ZAPISOM = new Set(["osobe", "imovina"]);
const DOPUNA: Record<VrstaDopune, [Skupina, ImeIkone]> = {
  osoba: ["ljudi", "osobe"], radnik: ["ljudi", "osobe"], odsutnost: ["ljudi", "odsutnosti"], sredstvo: ["ostalo", "imovina"], ulaganje: ["ostalo", "poslovi"], nekretnina: ["ostalo", "nekretnine"], najam: ["ostalo", "najmovi"], najamnina: ["ostalo", "najmovi"], gost: ["ostalo", "turizam"], putni: ["ostalo", "putni"], obracun: ["ostalo", "putni"], roba: ["ostalo", "skladiste"],
  ulazni: ["knjizenja", "ulazni"], izlazni: ["knjizenja", "izlazni"], temeljnica: ["knjizenja", "temeljnice"],
};
const VRSTA = { ulazni: tr("Račun dobavljača"), izlazni: tr("Račun kupcu"), temeljnica: tr("Temeljnica") };
const spoji = (...x: (string | null | undefined | false)[]) => x.filter(Boolean).join(" · ");

export const nazivPaketa = (p: { naziv: string } & Pick<SadrzajPaketa, "jedini">) => (p.jedini ? `${VRSTA[p.jedini.vrsta]}: ${p.jedini.naziv}` : p.naziv);
export const opisPaketa = (p: PaketNaProvjeri) => (p.jedini ? spoji(p.jedini.oznaka, datum(p.jedini.datum))
  : spoji(p.program && tr`Prijenos iz programa ${p.program}`, p.racuna > 0 && tr`Računa: ${p.racuna}`, p.temeljnica > 0 && tr`Temeljnica: ${p.temeljnica}`, !p.racuna && !p.temeljnica && tr`Zapisa: ${p.prijedloga}`));

export function slozi(x: Pick<Kontekst, "api" | "tvrtka">, n: NaProvjeri): RedProvjere[] {
  const put = (p: string) => `#/t/${x.tvrtka.id}/${p}`;
  return poredaj([
    ...n.paketi.filter((p) => p.stanje === "predan").map((p): RedProvjere => ({
      kljuc: `paket ${p.id}`, put: put(`provjera/${p.id}`), skupina: "knjizenja", ikona: p.jedini && p.jedini.vrsta !== "temeljnica" ? p.jedini.vrsta : p.racuna ? "ulazni" : "temeljnice", naziv: nazivPaketa(p), opis: opisPaketa(p),
      vazno: p.pitanje ? tr`Agent pita: ${p.pitanje}` : "", treba: p.pitanja ? "pitanje" : "odobri", iznos: p.iznos, tko: p.predlozio, kada: p.kada, rok: null, koliko: 1, odbaci: () => posalji(`${x.api}/paketi/${p.id}/odbaci`),
    })),
    ...n.dopune.map((d): RedProvjere => ({
      kljuc: `dopuna ${d.id}`, put: put(`dopuna/${d.id}`), skupina: DOPUNA[d.vrsta][0], ikona: DOPUNA[d.vrsta][1], naziv: tr(DOPUNE[d.vrsta].naziv) + (d.naslov && `: ${d.naslov}`), opis: "",
      vazno: tr`Nedostaje: ${stoNedostaje(d.nedostaje, 3)}`, treba: "dopuni", iznos: null, tko: d.predlozio, kada: d.kada, rok: null, koliko: 1, odbaci: () => posalji(`${x.api}/dopune/${d.id}/obrisi`),
    })),
    ...n.izmjene.map((i): RedProvjere => ({
      kljuc: `izmjena ${i.id}`, put: put(`izmjena/${i.id}`), skupina: "izmjene", ikona: "ispravi", naziv: tr(i.naziv) + (i.predmet ? `: ${i.predmet}` : ""), opis: i.razlog ?? "", vazno: "",
      treba: "odobri", iznos: null, tko: i.predlozio, kada: i.kada, rok: null, koliko: 1, odbaci: () => posalji(`${x.api}/izmjene/${i.id}/odbij`),
    })),
    ...n.moduli.map((m): RedProvjere => {
      const [skupina, naziv] = MODUL[m.ekran], jedan = m.koliko === 1 ? JEDAN[m.ekran] : undefined, uNazivu = m.opis && (jedan || m.ekran === "putni"), dio = m.dio ?? (SA_ZAPISOM.has(m.ekran) ? m.zapis : null);
      return {
        kljuc: ["modul", m.ekran, m.dio, m.oznaka, m.predlozioId].join(" "), put: put(m.ekran + (dio ? `/${dio}` : "")), skupina, ikona: m.ekran, naziv: (jedan ?? naziv(m.oznaka ?? "")) + (uNazivu ? `: ${m.opis}` : ""),
        opis: spoji(!uNazivu && m.opis, m.koliko > 1 && tr`Zapisa: ${m.koliko}`, m.rok && tr`isplata ${datum(m.rok)}`), vazno: m.bezKonta ? tr`Stavke bez konta: ${m.bezKonta}` : "", treba: m.bezKonta ? "dopuni" : "odobri",
        iznos: null, tko: m.predlozio, kada: m.kada, rok: m.rok, koliko: m.koliko, odbaci: () => posalji(`${x.api}/na-provjeri/odbaci`, { ekran: m.ekran, dio: m.dio, oznaka: m.oznaka, predlozioId: m.predlozioId, koliko: m.koliko }),
      };
    }),
  ]);
}

export function Slijed({ x }: { x: Pick<Kontekst, "api" | "tvrtka"> }) {
  const s = uSlijedu(), p = usePodaci<NaProvjeri>(s && `${x.api}/na-provjeri`), [, prikazi] = useState(0);
  useEffect(() => naSlanje(p.osvjezi), [p.osvjezi]);
  if (!s || !p.podaci) return null;
  const svi = slozi(x, p.podaci).filter((r) => !s.skupina || r.skupina === s.skupina), n = svi.findIndex((r) => r.kljuc === s.kljuc), rijeseno = n < 0;
  const iduci = svi.find((r) => r.kljuc === sljedeci(s.prije, s.kljuc, svi.map((y) => y.kljuc))), prosli = n > 0 ? svi[n - 1] : undefined;
  const otvori = (r: RedProvjere) => { const isti = r.put === s.put; otvoriRedom(r, svi, s.skupina); if (isti) prikazi((y) => y + 1); else zamijeni(r.put); };
  return (
    <div className={`slijed bez-ispisa${rijeseno ? " rijeseno" : ""}`}>
      <p role="status">{rijeseno ? <><Ikona ime="potvrdi" />{svi.length ? tr`Riješeno. Čeka vas još: ${svi.length}` : tr("Riješeno. Ništa više ne čeka.")}</> : <>{s.poruka && <><Ikona ime="potvrdi" />{s.poruka}</>}<span className="mut">{tr`${n + 1}. od ${svi.length} koji čekaju`}</span></>}</p>
      {rijeseno ? (iduci ? <button type="button" className="go" onClick={() => otvori(iduci)}>{tr("Otvori sljedeći")}</button> : <a className="gumb" href={`#/t/${x.tvrtka.id}/provjera`}>{tr("Provjera")}</a>)
        : svi.length > 1 && <div className="act"><Radnja ikona="prije" naziv={tr("Prethodni prijedlog")} disabled={!prosli} onClick={() => otvori(prosli!)} /><Radnja ikona="poslije" naziv={tr("Sljedeći prijedlog")} disabled={n === svi.length - 1} onClick={() => otvori(svi[n + 1]!)} /></div>}
    </div>
  );
}

export function poRedu(e: React.KeyboardEvent<HTMLUListElement>): void {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const veze = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>("li > a")], n = veze.indexOf((e.target as Element).closest("li")?.querySelector<HTMLAnchorElement>("li > a")!);
  const cilj = veze[n + (e.key === "ArrowDown" ? 1 : -1)];
  if (cilj) { e.preventDefault(); cilj.focus(); }
}
