import type { NadjenaAdresa } from "../../src/server/adrese/index.ts";
import type { Ponuda } from "../../src/prijedlozi.ts";
import type { Kontekst } from "./Financijsko.tsx";
import { tr } from "./jezik.ts";
import { Upis } from "./Upis.tsx";

type PonudaAdrese = Ponuda & { a: NadjenaAdresa };
type X = Pick<Kontekst, "api">;
type Unos = Omit<React.ComponentProps<"input">, "list">;

const ulicaIBroj = (a: NadjenaAdresa) => [a.ulica, a.kucniBroj].filter(Boolean).join(" ");
const postaIMjesto = (a: NadjenaAdresa) => `${a.postanskiBroj} ${a.mjesto}`;
const opis = (dio: string, a: NadjenaAdresa) => [dio, a.nazivOpcine?.split(" - ")[0] !== a.mjesto && a.nazivOpcine].filter(Boolean).join(", ");
const put = (x: X, sto: "ulice" | "mjesta", trazi: string, gdje = "") => `${x.api}/adrese/${sto}?${new URLSearchParams({ trazi: trazi.slice(0, 200), ...(gdje.trim() && { gdje: gdje.trim().slice(0, 100) }) })}`;

export function UlicaPolje({ x, naziv, gdje, strana, oblik = "broj", odabrano, ...o }: Unos & {
  x: X; naziv: string; gdje?: string; strana?: boolean; odabrano?: (a: NadjenaAdresa) => void;
  oblik?: "ulica" | "broj" | "cijela";
}) {
  const vrijednost = { ulica: (a: NadjenaAdresa) => a.ulica!, broj: ulicaIBroj, cijela: (a: NadjenaAdresa) => `${ulicaIBroj(a)}, ${postaIMjesto(a)}` }[oblik];
  return <Upis<PonudaAdrese> {...o} naziv={naziv} odabrano={(p) => "a" in p && odabrano?.(p.a)} uzivo={{
    put: (t) => (strana || t.trim().length < 2 ? null : put(x, "ulice", t, gdje)),
    ponuda: (a: NadjenaAdresa) => ({ vrijednost: vrijednost(a), opis: opis(oblik === "cijela" ? "" : postaIMjesto(a), a), a }),
  }} />;
}

export function MjestoPolje({ x, naziv, strana, broj, odabrano, ...o }: Unos & { x: X; naziv: string; strana?: boolean; broj?: boolean; odabrano?: (a: NadjenaAdresa) => void }) {
  return <Upis<PonudaAdrese> {...o} naziv={naziv} odabrano={(p) => "a" in p && odabrano?.(p.a)} uzivo={{
    put: (t) => (strana || t.trim().length < 2 ? null : put(x, "mjesta", t)),
    ponuda: (a: NadjenaAdresa) => ({ vrijednost: broj ? a.postanskiBroj : a.mjesto, opis: opis(broj ? a.mjesto : a.postanskiBroj, a), a }),
  }} />;
}

export interface Adresa { adresa: string; postanskiBroj: string; mjesto: string }
export function PoljaAdrese({ x, v, promijeni, strana, obavezno, imena }: { x: X; v: Adresa; promijeni: (a: Partial<Adresa>) => void; strana?: boolean; obavezno?: boolean; imena?: boolean }) {
  const o = (k: keyof Adresa) => ({ x, strana, required: obavezno, name: imena ? k : undefined, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => promijeni({ [k]: e.target.value }) });
  const uMjesto = (a: NadjenaAdresa) => promijeni({ mjesto: a.mjesto, postanskiBroj: a.postanskiBroj });
  return <>
    <UlicaPolje {...o("adresa")} naziv={tr("Adresa")} gdje={v.mjesto.trim() || v.postanskiBroj} odabrano={(a) => promijeni({ adresa: ulicaIBroj(a), mjesto: v.mjesto.trim() || a.mjesto, postanskiBroj: v.postanskiBroj.trim() || a.postanskiBroj })} />
    <MjestoPolje {...o("postanskiBroj")} broj naziv={tr("Poštanski broj")} odabrano={uMjesto} />
    <MjestoPolje {...o("mjesto")} naziv={tr("Mjesto")} odabrano={uMjesto} />
  </>;
}

export interface UlicaBroj { ulica: string; kucniBroj: string; mjesto: string }
export function PoljaUlice({ x, v, promijeni, uOpcinu }: { x: X; v: UlicaBroj; promijeni: (a: Partial<UlicaBroj>) => void; uOpcinu?: (sifra: string) => void }) {
  const o = (k: keyof UlicaBroj) => ({ name: k, required: true, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => promijeni({ [k]: e.target.value }) });
  const opcina = (a: NadjenaAdresa) => a.opcina && uOpcinu?.(a.opcina);
  return <>
    <UlicaPolje {...o("ulica")} x={x} naziv={tr("Ulica")} oblik="ulica" maxLength={45} gdje={v.mjesto} odabrano={(a) => { promijeni({ ulica: a.ulica!, kucniBroj: a.kucniBroj ?? v.kucniBroj, mjesto: v.mjesto.trim() || a.mjesto }); opcina(a); }} />
    <label><span className="naslov">{tr("Kućni broj")}</span><input {...o("kucniBroj")} maxLength={10} /></label>
    <MjestoPolje {...o("mjesto")} x={x} naziv={tr("Mjesto")} maxLength={45} odabrano={(a) => { promijeni({ mjesto: a.mjesto }); opcina(a); }} />
  </>;
}
