export const SLOVA: Record<string, string> = {
  m: "razgovor", p: "provjera", d: "dokumenti", r: "izlazni", f: "izlazni/novi", u: "ulazni", o: "otvorene", i: "izvodi", g: "blagajna", l: "place", c: "putni", s: "odsutnosti", h: "vrijeme", z: "osobe", v: "pdv",
  b: "bilanca", k: "kartica", j: "glavna-knjiga", t: "temeljnice", n: "nova", x: "dobici", q: "budzet", y: "pregled-imovine", e: "izvrsenje", a: "klijenti", w: "povijest",
};
export const slovoEkrana = (ekran: string) => Object.keys(SLOVA).find((s) => SLOVA[s] === ekran)?.toUpperCase();
