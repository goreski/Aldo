import { useState } from "react";
import { DRZAVE, DRZAVE_JOPPDA, nazivDrzave, SVE_DRZAVE } from "../../src/drzave.ts";
import type { RedJoppd } from "../../src/joppd.ts";
import type { Katalog, Sifra } from "../../src/sifre/index.ts";
import { usePodaci } from "./api.ts";
import type { Kontekst } from "./Financijsko.tsx";
import { Izbor, type Mogucnost } from "./Izbor.tsx";
import { kalendar, tr } from "./jezik.ts";
import { Upis } from "./Upis.tsx";

const engleski = new Intl.DisplayNames("en", { type: "region" });
export const imeDrzave = (id: string): string => (DRZAVE[id] ? tr(DRZAVE[id].naziv) : kalendar === "en-GB" && /^[A-Z]{2}$/.test(id) ? engleski.of(id) ?? id : nazivDrzave(id));
const poNazivu = (a: Mogucnost, b: Mogucnost) => a.naziv.localeCompare(b.naziv, "hr");
const uzSpremljenu = (m: Mogucnost[], v: string): Mogucnost[] => (v && !m.some((x) => x.id === v) ? [{ id: v, naziv: v }, ...m] : m);
const uMogucnost = (s: Sifra): Mogucnost => ({ id: s.id, naziv: s.naziv, opis: [s.id, s.opis].filter(Boolean).join(", ") });

export const useSifre = (x: Pick<Kontekst, "api">, katalog: Katalog | null): Sifra[] | undefined => usePodaci<Sifra[]>(katalog && `${x.api}/sifre/${katalog}`).podaci;

export function Drzava({ naziv, vrijednost, promijeni, prazno }: { naziv: string; vrijednost: string; promijeni: (id: string) => void; prazno?: string }) {
  const sve = SVE_DRZAVE.map((d) => ({ id: d.id, naziv: imeDrzave(d.id), opis: d.id })), ostale = sve.filter((d) => d.id !== "HR").sort(poNazivu);
  const m = uzSpremljenu([...sve.filter((d) => d.id === "HR"), ...ostale], vrijednost);
  return <Izbor naziv={naziv} vrijednost={vrijednost} promijeni={promijeni} mogucnosti={prazno ? [{ id: "", naziv: prazno }, ...m] : m} />;
}

export function Opcina({ naziv, name, opcine, pocetna = "", prebivaliste, obavezno, promijeni }: {
  naziv: string; name: string; opcine: Sifra[] | undefined; pocetna?: string; prebivaliste?: boolean; obavezno?: boolean; promijeni?: (o: Sifra | undefined, id: string) => void;
}) {
  const [v, odaberi] = useState(pocetna), [zadnja, zapamti] = useState(pocetna);
  if (pocetna !== zadnja) { zapamti(pocetna); odaberi(pocetna); }
  const drzave = prebivaliste ? DRZAVE_JOPPDA.map((d) => ({ id: d.sifra, naziv: imeDrzave(d.id), opis: `${d.sifra}, ${tr("država")}` })).sort(poNazivu) : [];
  const m = opcine ? [...opcine.map(uMogucnost), ...drzave] : [];
  return (
    <div>
      <input type="hidden" name={name} value={v} />
      <Izbor naziv={naziv} vrijednost={v} obavezno={obavezno} upis={tr("Traži naziv ili šifru")} mogucnosti={uzSpremljenu(obavezno ? m : [{ id: "", naziv: tr("Nije upisano") }, ...m], v)}
        promijeni={(id) => { odaberi(id); promijeni?.(opcine?.find((o) => o.id === id), id); }} />
    </div>
  );
}

export function IzKataloga({ x, katalog, naziv, vrijednost, promijeni, obavezno }: { x: Pick<Kontekst, "api">; katalog: Katalog; naziv: string; vrijednost: string; promijeni: (id: string) => void; obavezno?: boolean }) {
  const s = useSifre(x, katalog), m = (s ?? []).map((y) => ({ id: y.id, naziv: `${y.id} ${y.naziv}` }));
  return <Izbor naziv={naziv} vrijednost={vrijednost} promijeni={promijeni} obavezno={obavezno} mogucnosti={uzSpremljenu(obavezno ? m : [{ id: "", naziv: tr("Nije upisano") }, ...m], vrijednost)} />;
}

export function Kpd({ x, stavka, vrijednost, promijeni }: { x: Pick<Kontekst, "api">; stavka: string; vrijednost: string; promijeni: (kpd: string) => void }) {
  return <Upis naziv={tr("KPD 2025")} izvor={`${x.api}/prijedlozi/kpd`} prazno={stavka} value={vrijednost} placeholder={tr("Naziv ili šifra")} pattern="\d{2}\.\d{2}\.\d{2}" title={tr("Upišite naziv i odaberite s popisa, ili upišite šifru, na primjer 62.10.11")} onChange={(e) => promijeni(e.target.value)}
    uzivo={{ put: (t) => (t.trim().length < 2 ? null : `${x.api}/sifre/kpd?trazi=${encodeURIComponent(t.trim().slice(0, 100))}`), ponuda: (s: Sifra) => ({ vrijednost: s.id, opis: s.naziv }) }} />;
}

export function ZnacenjeOznaka({ x, redovi }: { x: Pick<Kontekst, "api">; redovi: Pick<RedJoppd, "stjecatelj" | "primitak" | "sifraNeoporezivog" | "nacinIsplate">[] }) {
  const [otvoreno, otvori] = useState(false), za = (k: Katalog) => useSifre(x, otvoreno ? k : null);
  const polja = [
    ["6.1.", za("stjecatelji"), (r: (typeof redovi)[number]) => r.stjecatelj], ["6.2.", za("primici"), (r: (typeof redovi)[number]) => r.primitak],
    ["15.1.", za("neoporezivi"), (r: (typeof redovi)[number]) => r.sifraNeoporezivog.padStart(2, "0")], ["16.1.", za("nacini-isplate"), (r: (typeof redovi)[number]) => String(r.nacinIsplate)],
  ] as const;
  return (
    <details className="razmak razmak-gore bez-ispisa" onToggle={(e) => otvori(e.currentTarget.open)}><summary>{tr("Značenje oznaka")}</summary>
      <ul className="redovi razmak-gore">{polja.flatMap(([polje, katalog, oznaka]) => [...new Set(redovi.map(oznaka))].flatMap((o) => { const s = katalog?.find((y) => y.id === o); return s ? [<li key={polje + o}><span>{polje} <strong>{o}</strong> {s.naziv}</span></li>] : []; }))}</ul>
    </details>
  );
}
