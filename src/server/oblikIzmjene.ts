import { z } from "zod";
import type { PoljeIzmjene, Vrijednost, VrstaPolja } from "../izmjene.ts";
import { Prekrsaj } from "../knjige.ts";
import { jeObjekt } from "./dopune.ts";
import { djelitelj } from "./euri.ts";
import { konto } from "./radnja.ts";

type Zapis = Record<string, unknown>;
const KONTO = konto.shape.broj.def.checks!.map((c) => (c._zod.def as { pattern?: RegExp }).pattern?.source).find(Boolean);

function srz(s: z.ZodType): z.ZodType {
  for (;;) {
    if (s instanceof z.ZodOptional || s instanceof z.ZodDefault || s instanceof z.ZodNullable) s = s.def.innerType as z.ZodType;
    else if (s instanceof z.ZodPipe) s = s.def.in as z.ZodType;
    else return s;
  }
}
const obavezno = (s: z.ZodType) => !s.safeParse(undefined).success;
const primaNull = (s: z.ZodType) => s.safeParse(null).success;
const smijePrazno = (s: z.ZodType): { v: null | "" } | null => (primaNull(s) ? { v: null } : s.safeParse("").success ? { v: "" } : null);
const oblik = (s: z.ZodObject) => s.shape as Record<string, z.ZodType>;

export function opustiSve(s: z.ZodType): z.ZodType {
  const x = s instanceof z.ZodOptional || s instanceof z.ZodDefault ? srz(s) : s;
  const o = x instanceof z.ZodObject ? z.object(Object.fromEntries(Object.entries(oblik(x)).map(([k, p]) => [k, opustiSve(p).optional()])))
    : x instanceof z.ZodArray && srz(x.element as z.ZodType) instanceof z.ZodObject ? z.array(opustiSve(x.element as z.ZodType)).max(2000) : s;
  return s.description && o !== s ? o.describe(s.description) : o;
}

export function shemaZaAgenta(s: z.ZodObject, bez: string[]): Zapis {
  const uEurima = (x: unknown, d: number): unknown => {
    if (!jeObjekt(x)) return x;
    if (x.type === "integer" || x.type === "number") return d === 1 ? x : { ...x, type: "number", ...(typeof x.minimum === "number" && { minimum: x.minimum / d }), ...(typeof x.maximum === "number" && { maximum: x.maximum / d }) };
    const { required: _, $schema: __, ...o } = x;
    return {
      ...o, ...(jeObjekt(x.properties) && { properties: Object.fromEntries(Object.entries(x.properties).map(([k, v]) => [k, uEurima(v, djelitelj(k, d))])) }),
      ...(x.items ? { items: uEurima(x.items, d) } : {}), ...(jeObjekt(x.additionalProperties) && { additionalProperties: uEurima(x.additionalProperties, d) }),
      ...(Array.isArray(x.anyOf) && { anyOf: x.anyOf.map((y) => uEurima(y, d)) }),
    };
  };
  const svoje = z.object(Object.fromEntries(Object.entries(oblik(s)).filter(([k]) => !bez.includes(k))));
  return uEurima(z.toJSONSchema(opustiSve(svoje), { io: "input" }), 1) as Zapis;
}

export function izEura(s: z.ZodType, v: unknown, put = "", d = 1): unknown {
  const x = srz(s), dio = (k: string | number) => (put ? `${put}.${k}` : `${k}`);
  if (typeof v === "number" && x instanceof z.ZodNumber && d > 1) {
    if (Math.abs(v * d - Math.round(v * d)) > 1e-4) throw new Prekrsaj("KN004", `Podatak ${put} ima previše decimala`);
    return Math.round(v * d);
  }
  if (x instanceof z.ZodObject && jeObjekt(v)) return Object.fromEntries(Object.entries(v).map(([k, y]) => {
    if (!Object.hasOwn(x.shape, k)) throw new Prekrsaj("KN004", `Nepoznat podatak ${dio(k)}. Oblik daje alat izmjena_oblik`);
    return [k, izEura(oblik(x)[k]!, y, dio(k), djelitelj(k, d))];
  }));
  if (x instanceof z.ZodRecord && jeObjekt(v)) return Object.fromEntries(Object.entries(v).map(([k, y]) => [k, izEura(x.valueType as z.ZodType, y, dio(k), djelitelj(k, d))]));
  if (x instanceof z.ZodArray && Array.isArray(v)) return v.map((y, i) => izEura(x.element as z.ZodType, y, dio(i + 1), d));
  return v;
}

export function bezPraznih(s: z.ZodType, v: unknown): unknown {
  const x = srz(s);
  if (x instanceof z.ZodObject && jeObjekt(v)) return Object.fromEntries(Object.entries(v).flatMap(([k, y]) => (!Object.hasOwn(x.shape, k) || y === undefined || (y === null && !primaNull(oblik(x)[k]!)) ? [] : [[k, bezPraznih(oblik(x)[k]!, y)]])));
  if (x instanceof z.ZodRecord && jeObjekt(v)) return Object.fromEntries(Object.entries(v).filter(([, y]) => y !== null && y !== undefined).map(([k, y]) => [k, bezPraznih(x.valueType as z.ZodType, y)]));
  if (x instanceof z.ZodArray && Array.isArray(v)) return v.map((y) => bezPraznih(x.element as z.ZodType, y));
  return v;
}

export function dopuniPrazno(s: z.ZodType, v: unknown): unknown {
  const x = srz(s);
  if (x instanceof z.ZodObject && jeObjekt(v)) return { ...v, ...Object.fromEntries(Object.entries(oblik(x)).flatMap(([k, p]) => {
    const p0 = v[k] === undefined && obavezno(p) ? smijePrazno(p) : null;
    return p0 ? [[k, p0.v]] : v[k] === undefined ? [] : [[k, dopuniPrazno(p, v[k])]];
  })) };
  if (x instanceof z.ZodArray && Array.isArray(v)) return v.map((y) => dopuniPrazno(x.element as z.ZodType, y));
  return v;
}

export type NaziviIzbora = Record<string, Record<string, string>>;

export function polja(s: z.ZodType, sada: unknown, bit: unknown, nazivi: NaziviIzbora, bez: string[] = []): PoljeIzmjene[] {
  const svi: PoljeIzmjene[] = [];
  const prazno = (v: unknown) => v === undefined || v === null || v === "";
  const idi = (s: z.ZodType, a: unknown, b: unknown, put: string, kljuc: string, d: number, treba: boolean): void => {
    const x = srz(s), dio = (k: string | number) => (put ? `${put}.${k}` : `${k}`);
    if (x instanceof z.ZodObject) {
      if (put && !treba && prazno(a) && prazno(b)) return;
      for (const [k, p] of Object.entries(oblik(x))) if (put || !bez.includes(k)) idi(p, (a as Zapis | undefined)?.[k], (b as Zapis | undefined)?.[k], dio(k), k, djelitelj(k, d), (treba || !prazno(b)) && obavezno(p));
      return;
    }
    if (x instanceof z.ZodRecord) {
      for (const k of [...new Set([...Object.keys((a as Zapis) ?? {}), ...Object.keys((b as Zapis) ?? {})])].sort((m, n) => Number(m) - Number(n))) idi(x.valueType as z.ZodType, (a as Zapis | undefined)?.[k], (b as Zapis | undefined)?.[k], dio(k.replaceAll(".", "~")), k, djelitelj(k, d), false);
      return;
    }
    const element = x instanceof z.ZodArray ? srz(x.element as z.ZodType) : null;
    if (element instanceof z.ZodObject && !(treba && prazno(b))) {
      const [m, n] = [(a as unknown[]) ?? [], (b as unknown[]) ?? []];
      for (let i = 0; i < Math.max(m.length, n.length); i++) idi(element, m[i], n[i], dio(i), kljuc, d, i < n.length);
      return;
    }
    const izbor = element instanceof z.ZodEnum ? element : x, ime = (v: unknown) => nazivi[kljuc]?.[String(v)] ?? String(v);
    const vrsta: VrstaPolja = element ? "popis" : x instanceof z.ZodEnum || x instanceof z.ZodUnion ? "izbor" : x instanceof z.ZodBoolean ? "da-ne"
      : x instanceof z.ZodNumber ? (d > 1 ? "iznos" : "broj") : vrstaTeksta(x);
    const uredi = (v: unknown): Vrijednost => (prazno(v) ? null : element ? (v as unknown[]).map((y) => (izbor instanceof z.ZodEnum ? ime(y) : String(y))) : v as Vrijednost);
    svi.push({
      put, vrsta, obavezno: treba && !smijePrazno(s), sada: uredi(a), bit: uredi(b), ...(vrsta === "iznos" && { decimala: Math.round(Math.log10(d)) }),
      ...(vrsta === "izbor" && { mogucnosti: (x instanceof z.ZodEnum ? x.options : (x as z.ZodUnion).options.map((o) => (o as z.ZodLiteral).value)).map((v) => ({ id: String(v), naziv: ime(v) })) }),
    });
  };
  idi(s, sada, bit, "", "", 1, true);
  return svi;
}
function vrstaTeksta(x: z.ZodType): VrstaPolja {
  const def = x.def as { format?: string; checks?: { _zod: { def: { pattern?: RegExp } } }[] };
  return def.format === "date" ? "datum" : def.format === "uuid" ? "oznaka" : def.checks?.some((c) => c._zod.def.pattern?.source === KONTO) ? "konto" : "tekst";
}

export function postavi(o: Zapis, put: string, v: Vrijednost): void {
  const dijelovi = put.split(".").map((k) => k.replaceAll("~", ".")), zadnji = dijelovi.pop()!;
  let x: any = o;
  for (const k of dijelovi) x = x[k] ??= {};
  if (v === null || v === "") delete x[zadnji]; else x[zadnji] = v;
}
