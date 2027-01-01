import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { Podaci } from "./api.ts";
import { dopisi, jeDatum, procitajDatum, uPrikaz, uredi, type VrstaDatuma } from "./datumi.ts";
import { datum, danas, uIso } from "./oblik.ts";
import { ispisi } from "../../src/iznos.ts";
import type { Razdoblje } from "../../src/knjige.ts";
import { tr } from "./jezik.ts";
import { VRSTE_KLIJENATA, type VrstaKlijenta } from "../../src/ured.ts";

const IKONE = {
  povijest: "M3.500 10a6.500 6.500 0 1 1 1.900 4.600M3.500 6.500V10H7M10 6.500V10l2.500 1.500",
  provjera: "M4 3h12v14H4zM7 10l2 2 4-4",
  dokumenti: "M3 5h5l2 2h7v9H3z",
  povezivanje: "M8 12l4-4M9 6l2-2a3.500 3.500 0 0 1 5 5l-2 2M11 14l-2 2a3.500 3.500 0 0 1-5-5l2-2",
  video: "M3 5h14v10H3zM8.500 7.800v4.400l3.500-2.200z",
  upute: "M10 5.500C8.500 4.300 6 4 3 4.200v11.300c3-.200 5.500.100 7 1.300 1.500-1.200 4-1.500 7-1.300V4.200c-3-.200-5.500.100-7 1.300ZM10 5.500v11.300",
  "o-aplikaciji": "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 9v5M10 6.200v.300",
  tvrtka: "M5 17V3h10v14M3 17h14M8 6.500h.500M11.500 6.500h.500M8 9.500h.500M11.500 9.500h.500M8.500 17v-4h3v4",
  proracunski: "M3 17h14M4 17v-6h12v6M7.300 11v6M12.700 11v6M10 11V3l4.500 1.700L10 6.500",
  pojedinac: "M10 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 17c0-3 2.500-5 6-5s6 2 6 5",
  klijenti: "M3 17V6l7-3 7 3v11M3 17h14M7 9h1M12 9h1M7 13h1M12 13h1",
  korisnici: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 17c0-3 2.5-5 5.5-5s5.500 2 5.500 5M13 3.500a3 3 0 0 1 0 5M15 12.500c2 .8 3 2.500 3 4.500",
  bilanca: "M10 3v14M5 17h10M4 6h12M4 6l-2 5h4L4 6ZM16 6l-2 5h4l-2-5Z",
  "godisnja-bilanca": "M3 4h6v13H3zM11 4h6v13h-6zM5 8h2M5 11h2M13 8h2M13 11h2",
  rdg: "M3 17h14M5 14V6M10 14v-4M15 14V3",
  "porez-na-dobit": "M5 3h7l3 3v11H5zM8 14l4-6M8 8.500h.01M12 13.500h.01",
  "glavna-knjiga": "M4 4.500C4 3.700 4.700 3 5.500 3H16v11H5.500C4.700 14 4 14.700 4 15.500S4.700 17 5.500 17H16v-3M4 15.500v-11M7.500 6.500h5M7.500 9.500h5",
  kartica: "M4 3h12v14H4zM4 7h12M10 7v10",
  temeljnice: "M5 3h7l3 3v11H5zM12 3v3h3M8 10h4M8 13h4",
  nova: "M10 4v12M4 10h12",
  konta: "M3 5h2M8 5h9M3 10h2M8 10h9M3 15h2M8 15h9",
  zakljucak: "M5 9h10v8H5zM7 9V6a3 3 0 0 1 6 0v3",
  odjava: "M8 3H4v14h4M12 6l4 4-4 4M16 10H8",
  izlazni: "M5 3h10v14l-2.500-1.500L10 17l-2.500-1.500L5 17zM8 7h4M8 10h4",
  ulazni: "M3 11v6h14v-6M10 3v9M6.500 8.500L10 12l3.500-3.500",
  otvorene: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 6v4l3 2",
  partneri: "M3 17V8h6v9M9 17V3h8v14M3 17h14M12 6h2M12 9h2M12 12h2",
  cjenik: "M10 3h7v7l-7.500 7.500-7-7zM13.500 6.500h.01",
  postavke: "M8.6 2.500h2.800l.4 2 1.500.8 1.900-.7 1.400 2.400-1.500 1.300v1.700l1.500 1.300-1.400 2.400-1.900-.7-1.500.8-.4 2H8.600l-.4-2-1.500-.8-1.900.7-1.400-2.400 1.500-1.300V8.300L3.400 7l1.400-2.400 1.900.7 1.500-.8ZM10 6.900a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600Z",
  potrosnja: "M4 4h12l-6 7zM10 11v6M7 17h6",
  pdv: "M5 15L15 5M6.500 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM13.500 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
  izvodi: "M3 8l7-4.500L17 8zM5 8v7M8.300 8v7M11.700 8v7M15 8v7M3 17h14",
  blagajna: "M3 6h14v9H3zM10 8.300a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400ZM5.500 10.500h.01M14.500 10.500h.01",
  imovina: "M3 4h14v9H3zM8 13v3M12 13v3M6 16h8",
  "godisnji-porez": "M5 3h7l3 3v11H5zM12 3v3h3M7.500 14.500l4.500-5M8 9.800h.01M11.500 14.200h.01",
  primici: "M3 6h14v9H3zM6 10.500h4M13 10.500h1.500M6 6V4h8v2",
  dobici: "M3 17h14M4 13l4-4 3 3 5-7M12.500 5H16v3.500",
  budzet: "M3 5.500h12v11H3zM15 9h2v4h-4.500a2 2 0 0 1 0-4H15M3 5.500l9-2.500v2.500",
  promet: "M6 4v12M3 7l3-3 3 3M14 16V4M11 13l3 3 3-3",
  "pregled-imovine": "M3 10l7-6 7 6M5 8.500V17h10V8.500M8 11h4M8 14h4",
  arhiv: "M3 4h14v4H3zM4 8h12v9H4zM8 11h4",
  poslovi: "M4 6h12M13 3l3 3-3 3M16 14H4M7 11l-3 3 3 3",
  dividende: "M3 8c0-2.200 3-4 7-4s7 1.800 7 4-3 4-7 4-7-1.800-7-4ZM3 8v4c0 2.200 3 4 7 4s7-1.800 7-4V8",
  savjetnik: "M10 3v14M5 17h10M3.500 7.500h13M6 3.500L3.500 7.500M14 3.500l2.500 4M7 12h.01M13 12h.01",
  platforme: "M10 13V4M6.500 7.500L10 4l3.500 3.500M3 12v5h14v-5",
  osoba: "M3 4h14v12H3zM7.500 10a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600ZM4.800 13.500c0-1.400 1.200-2 2.700-2s2.700.6 2.700 2M12 8h3M12 11h3",
  najam: "M7 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM9.500 10.500L17 3M13.500 6.500l2.500 2.500",
  najmovi: "M5 3h7l3 3v11H5zM12 3v3h3M7.500 9h5M7.500 12c1-1.500 1.800-1.500 2 0s1 1.500 3 0",
  turizam: "M3 16v-9M3 13h14v3M17 13v-1.500a3 3 0 0 0-3-3H8V13M5.500 11a1.300 1.300 0 1 0 0-2.600 1.300 1.300 0 0 0 0 2.600Z",
  nekretnine: "M3 10l7-6.500L17 10M5 8.500V17h10V8.500M8.500 17v-4.500h3V17",
  izvrsenje: "M3 17h14M5 14V9M10 14V4M15 14v-3",
  raspored: "M10 3v5M10 8c0 4-6 2-6 6v2M10 8c0 4 6 2 6 6v2M10 8v8",
  plan: "M4 4h12v13H4zM4 8h12M7 2.500V5M13 2.500V5M7 12l2 2 4-4",
  oznake: "M3 6h9l4 4-4 4H3zM6 10h.01",
  zalihe: "M3 6.500L10 3l7 3.500v7L10 17l-7-3.500zM3 6.500L10 10l7-3.500M10 10v7",
  skladiste: "M3 17V8l7-5 7 5v9M6 17v-6h8v6M6 14h8",
  osobe: "M4 3h12v14H4zM10 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6.500 14.500c0-1.500 1.500-2.500 3.500-2.500s3.500 1 3.500 2.500",
  odsutnosti: "M4 4h12v13H4zM4 8h12M7 2.500V5M13 2.500V5M8 11l4 3.500M12 11l-4 3.500",
  vrijeme: "M10 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 7.500V11l2.500 1.500M8 2h4",
  isplate: "M9 5.500a5.500 5.500 0 1 0 5.500 5.500M9 8.500v5M12 3h5v5M17 3l-6 6",
  place: "M3 5h14v10H3zM6 8.500h3M6 11.500h5M14 8v4M12.500 10H15.500",
  rgfi: "M5 3h7l4 4v10H5zM12 3v4h4M7.500 11.500l2 2 3.500-4",
  prijenos: "M5 3h7l4 4v10H5zM12 3v4h4M10.500 9v5M8.500 12l2 2 2-2",
  tipke: "M2.500 5.500h15v9h-15zM5.500 8.500h.01M8.500 8.500h.01M11.500 8.500h.01M14.500 8.500h.01M7 11.500h6",
  putni: "M6 5V3.500h8V5M3 5.500h14v11H3zM3 10h14M8.500 10v1.500h3V10",
  kalendar: "M4 4h12v13H4zM4 8h12M7 2.500V5M13 2.500V5M7 11h.01M10 11h.01M13 11h.01M7 14h.01M10 14h.01",
  kalkulator: "M5 3h10v14H5zM7.500 5.500h5v2.500h-5zM7.500 11h.01M10 11h.01M12.500 11h.01M7.500 14h.01M10 14h.01M12.500 14h.01",
  razgovor: "M3 4h14v10H9l-4 3v-3H3zM7 8h6M7 11h4",
  prilog: "M14.500 9l-5 5a2.500 2.500 0 0 1-3.500-3.500l6-6a1.700 1.700 0 0 1 2.400 2.400L8.500 12.800",
  posalji: "M10 16V4M5 9l5-5 5 5",
  zaustavi: "M6 6h8v8H6z",
  svijetli: "M10 6.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM10 2v1.500M10 16.500V18M2 10h1.500M16.500 10H18M4.300 4.300l1.100 1.100M14.600 14.600l1.100 1.100M4.300 15.700l1.100-1.100M14.600 5.400l1.100-1.100",
  tamni: "M16.900 11.600A7 7 0 0 1 8.400 3.100a7 7 0 1 0 8.500 8.500Z",
  sustav: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 3v14M12.500 3.500v13M15 5.100v9.800",
  isplata: "M3 11v6h14v-6M10 12V3M6.500 6.500L10 3l3.500 3.500",
  vise: "M5 8l5 5 5-5",
  lozinka: "M5 9h10v8H5zM7 9V6a3 3 0 0 1 6 0v3M10 12.500v1.500",
  sigurnost: "M10 2.500l6 2.500v4.500c0 4-2.500 6.500-6 8-3.500-1.500-6-4-6-8V5zM7.500 10l2 2 3.500-4",
  oko: "M2 10c2-3.700 4.700-5.500 8-5.500s6 1.800 8 5.500c-2 3.700-4.700 5.500-8 5.500S4 13.700 2 10ZM10 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z",
  "oko-skriveno": "M2 10c2-3.700 4.700-5.500 8-5.500s6 1.800 8 5.500c-2 3.700-4.700 5.500-8 5.500S4 13.700 2 10ZM10 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5ZM4 16.500l12-13",
  potvrdi: "M4 10.500l4 4 8-9",
  ispis: "M6 7V3h8v4M6 14H3V7h14v7h-3M6 12h8v5H6z",
  xml: "M7 5.500L2.500 10L7 14.500M13 5.500l4.500 4.500l-4.500 4.500M11.300 4L8.700 16",
  osvjezi: "M16 10a6 6 0 1 1-1.800-4.300L16 7.500M16 3.500v4h-4",
  preuzmi: "M10 3v9M6.500 8.500L10 12l3.500-3.500M4 16h12",
  potpis: "M3 16.500h14M4 13c2-6 5-10 7-9s-1 6-4 8c2-2 4-3 4.500-2s0 2 1 2 1.500-1.500 3.500-1.500",
  ispravi: "M4 16l1-4L13.500 3.500l3 3L8 15zM11.500 5.500l3 3",
  storno: "M7 4L3 8l4 4M3 8h9a4 4 0 0 1 0 8H8",
  kopiraj: "M7 7h10v10H7zM13 7V3H3v10h4",
  prekini: "M5 5l10 10M15 5L5 15",
  prije: "M12 4l-6 6 6 6",
  poslije: "M8 4l6 6-6 6",
} satisfies Record<string, string>;
export type ImeIkone = keyof typeof IKONE;
export const Ikona = ({ ime }: { ime: ImeIkone }) => <svg viewBox="0 0 20 20" aria-hidden="true"><path d={IKONE[ime]} /></svg>;

export const ImeKlijenta = ({ naziv, vrsta }: { naziv: string; vrsta?: VrstaKlijenta }) => <>{vrsta && <span className="vrsta-klijenta" title={tr(VRSTE_KLIJENATA[vrsta])} aria-hidden="true"><Ikona ime={vrsta} /></span>}{naziv}</>;

export const Radnja = ({ ikona, naziv, ...x }: { ikona: ImeIkone; naziv: string } & React.ComponentProps<"button">) => (
  <button type="button" aria-label={naziv} {...x} className={`iko ${x.className ?? ""}`}><Ikona ime={ikona} /><span className="tip" aria-hidden="true">{naziv}</span></button>);

export const Veza = ({ ikona, naziv, ...x }: { ikona: ImeIkone; naziv: string } & React.ComponentProps<"a">) => (
  <a aria-label={naziv} {...x} className={`iko ${x.className ?? ""}`}><Ikona ime={ikona} /><span className="tip" aria-hidden="true">{naziv}</span></a>);

export const Greska = ({ children }: { children?: ReactNode }) => (children ? <p role="alert" className="greska">{children}</p> : null);

export const Naslov = ({ children }: { children: string }) => (tr(children) === children ? children : <><span className="bez-ispisa">{tr(children)}</span><span className="samo-ispis">{children}</span></>);

export const Iznos = ({ c, nula, oznaka }: { c: number; nula?: boolean; oznaka?: string }) => (
  <td className="n" data-l={oznaka}>{c || nula ? ispisi(c) : ""}</td>);

export function Ucitano<T>({ p, children }: { p: Podaci<T>; children: (t: T) => ReactNode }) {
  if (p.greska) return <Greska>{p.greska} <button type="button" className="lnk" onClick={p.osvjezi}>{tr("Pokušaj ponovno")}</button></Greska>;
  return p.podaci === undefined ? <p className="mut" aria-busy="true">{tr("Učitavam")}</p> : children(p.podaci);
}

export function Polje({ naziv, type, ...x }: { naziv: string } & React.ComponentProps<"input">) {
  return <label><span className="naslov">{naziv}</span>{jeDatum(type) ? <Datum {...x} naziv={naziv} vrsta={type} /> : <input type={type} {...x} />}</label>;
}

const PREDLOZAK: Record<VrstaDatuma, string> = { date: tr("dd.mm.gggg"), month: tr("mm.gggg"), "datetime-local": tr("dd.mm.gggg hh:mm") };

export function Datum({ naziv, vrsta, name, value, defaultValue, min, max, onChange, onBlur, ...x }: { naziv: string; vrsta: VrstaDatuma } & Omit<React.ComponentProps<"input">, "type">) {
  const polje = useRef<HTMLInputElement>(null), skriveno = useRef<HTMLInputElement>(null), upisuje = useRef(false);
  const [tekst, pisi] = useState(() => uPrikaz(String(value ?? defaultValue ?? ""), vrsta)), [zadnja, zapamti] = useState(value), [napusteno, napusti] = useState(false);
  const iso = procitajDatum(tekst, vrsta), od = min ? String(min) : "", do_ = max ? String(max) : "";
  if (value !== zadnja) { zapamti(value); if (value !== (iso ?? "")) pisi(uPrikaz(String(value ?? ""), vrsta)); }
  const krivo = tekst && !iso ? tr`Datum upišite kao ${PREDLOZAK[vrsta]}` : iso && od && iso < od ? tr`Najraniji mogući datum je ${uPrikaz(od, vrsta)}` : iso && do_ && iso > do_ ? tr`Najkasniji mogući datum je ${uPrikaz(do_, vrsta)}` : "";
  useLayoutEffect(() => polje.current!.setCustomValidity(krivo), [krivo]);
  const upisi = (t: string) => {
    pisi(t);
    const v = procitajDatum(t, vrsta) ?? "", s = skriveno.current!;
    if (v === s.value) return;
    upisuje.current = true;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(s, v);
    s.dispatchEvent(new Event("input", { bubbles: true }));
    upisuje.current = false;
  };
  return (
    <span className="datum">
      <input placeholder={PREDLOZAK[vrsta]} aria-label={naziv} aria-invalid={napusteno && !!krivo} {...x} ref={polje} value={tekst} inputMode="numeric" autoComplete="off" maxLength={vrsta === "month" ? 7 : vrsta === "date" ? 10 : 16}
        onChange={(e) => { napusti(false); upisi(dopisi(e.target.value, tekst, e.target.selectionStart === e.target.value.length, vrsta)); }}
        onBlur={(e) => {
          napusti(true);
          if (tekst) upisi(uredi(tekst, vrsta)); else if (skriveno.current!.value) pisi(uPrikaz(skriveno.current!.value, vrsta));
          onBlur?.({ ...e, target: skriveno.current! });
        }} />
      <button type="button" className="iko" tabIndex={-1} aria-label={tr("Otvori kalendar")} disabled={x.disabled} onClick={() => { polje.current!.focus(); try { skriveno.current!.showPicker(); } catch { } }}><Ikona ime="kalendar" /></button>
      <input ref={skriveno} type={vrsta} className="izvor-datuma" tabIndex={-1} aria-hidden="true" name={name} min={min} max={max} disabled={x.disabled} {...(value === undefined ? { defaultValue } : { value })}
        onChange={(e) => { if (!upisuje.current) pisi(uPrikaz(e.target.value, vrsta)); onChange?.(e); }} />
    </span>
  );
}

export function Godine({ prvi, godina, odaberi, iduca = 0 }: { prvi: string | null; godina: number; odaberi: (g: number) => void; iduca?: number }) {
  const ova = Number(danas().slice(0, 4)), prva = Math.min(Number(prvi?.slice(0, 4) ?? ova), ova, godina), zadnja = Math.max(ova + iduca, godina);
  return <div className="seg bez-ispisa" role="group" aria-label={tr("Godina")}>{Array.from({ length: Math.min(zadnja - prva + 1, 6) }, (_, i) => zadnja - i).map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => odaberi(g)}>{g}</button>)}</div>;
}

export function OdDo({ r, promijeni, prvi }: { r: Razdoblje; promijeni: (r: Razdoblje) => void; prvi: string | null }) {
  const d = new Date(), g = d.getFullYear();
  const brzo: [string, Razdoblje][] = [
    [tr("Ovaj mjesec"), { od: uIso(new Date(g, d.getMonth(), 1)), do: uIso(new Date(g, d.getMonth() + 1, 0)) }],
    [String(g), { od: `${g}-01-01`, do: `${g}-12-31` }],
    [String(g - 1), { od: `${g - 1}-01-01`, do: `${g - 1}-12-31` }],
    [tr("Od početka"), { od: prvi ?? `${g}-01-01`, do: danas() }],
  ];
  return (
    <div className="raz">
      <div className="seg">
        {brzo.map(([n, x]) => <button key={n} type="button" aria-pressed={x.od === r.od && x.do === r.do} onClick={() => promijeni(x)}>{n}</button>)}
      </div>
      <div className="oddo">
        <Polje naziv={tr("Od")} type="date" value={r.od} max={r.do} onChange={(e) => e.target.value && promijeni({ od: e.target.value, do: e.target.value > r.do ? e.target.value : r.do })} />
        <Polje naziv={tr("Do")} type="date" value={r.do} min={r.od} onChange={(e) => e.target.value && promijeni({ od: e.target.value < r.od ? e.target.value : r.od, do: e.target.value })} />
      </div>
      <p className="samo-ispis">{tr`Od ${datum(r.od)} do`} {datum(r.do)}</p>
    </div>
  );
}
