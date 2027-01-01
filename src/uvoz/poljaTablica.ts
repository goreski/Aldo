export const VRSTE_TABLICA = { temeljnice: "Glavna knjiga", salda: "Bruto bilanca", konta: "Kontni plan", partneri: "Partneri" } as const;
export type VrstaTablice = keyof typeof VRSTE_TABLICA;

export const POLJA_TABLICA: Record<VrstaTablice, Record<string, string>> = {
  temeljnice: { datum: "Datum knjiženja", izvorniBroj: "Broj temeljnice", konto: "Konto", duguje: "Duguje", potrazuje: "Potražuje", iznos: "Iznos", strana: "Strana, D ili P", opis: "Opis", isprava: "Isprava", datumDokumenta: "Datum dokumenta", partner: "Partner", veza: "Broj računa", datumRacuna: "Datum računa", dospijece: "Dospijeće" },
  salda: { konto: "Konto", naziv: "Naziv konta", saldo: "Saldo", duguje: "Duguje", potrazuje: "Potražuje" },
  konta: { broj: "Konto", naziv: "Naziv konta" },
  partneri: { oznaka: "Šifra", naziv: "Naziv", oib: "OIB", straniPorezniBroj: "Strani porezni broj", adresa: "Adresa", postanskiBroj: "Poštanski broj", mjesto: "Mjesto", drzava: "Oznaka države", email: "E-adresa", iban: "IBAN" },
};

export function potpun({ vrsta, stupci: s, naDan }: { vrsta: VrstaTablice | null; stupci: Record<string, string>; naDan?: string }): boolean {
  const iznosi = !!(s.duguje && s.potrazuje);
  switch (vrsta) {
    case "temeljnice": return !!(s.datum && s.konto && (iznosi || (s.iznos && s.strana)));
    case "salda": return !!(s.konto && naDan && (s.saldo || iznosi));
    case "konta": return !!(s.broj && s.naziv);
    case "partneri": return !!(s.oznaka && s.naziv);
    case null: return true;
  }
}
