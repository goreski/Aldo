const DJELITELJ = new Map<string, number>([
  ...["duguje", "potrazuje", "saldo", "pocetni", "ocekivano", "dobiveno", "osnovica", "pdv", "pdvIznos", "odbitak", "iznos", "iznosi", "otvoreno", "popust",
    "vrijednost", "porez", "prijeVrijednost", "prijePorez", "ukupno", "neto", "dobra", "usluge",
    "pocetno", "zavrsno", "zavrsni", "uKnjigama", "uplata", "isplata", "blagajnickiMaksimum", "porezNaPotrosnju", "povratnaNaknada", "postotak", "preostalo",
    "nabavna", "godisnjaStopa", "ranijeOtpisano", "ispravak", "sadasnja", "nepriznato", "ostaje",
    "bruto", "osnovna", "osnovicaMirovinskog", "umanjenje", "mio1", "mio2", "dohodak", "osnovicaPoreza", "zdravstveno", "zaIsplatu", "trosak", "nizaStopa", "visaStopa", "ukupnoNeoporezivo", "ukupnoObustave", "vrijednostStanja", "zavisni", "dobitak", "dobici", "gubici", "priznatiGubici", "neoporezivo", "prihod", "plan", "izvrseno", "predujam", "ukupnoDnevnice", "ukupnoKilometri", "ukupnoTroskovi", "poslovanje", "nefinancijska", "financijska",
    "dnevnica", "kilometar", "kodDrugih", "neotpisano", "redci", "izKnjiga", "opca", "hrana", "priznato", "posebna", "udioPrethodne", "udioTekuce", "izdatak", "isplaceno", "neoporezivi", "preneseni", "dobit", "gubitak", "prestaje", "zaPrijenos", "dodatni", "dodatniPrije", "izKnjigaPrije", "aktiva", "netoprihod", "rezultat", "primljeno", "porezVan", "porezVanEur", "razlika", "dividende", "kamate", "usteda",
    "primljeno", "potroseno", "ustedeno", "planirano", "prosjek", "ukupnaImovina", "ukupniDugovi", "netoImovina", "kamata",
    "najamnina", "polog", "mojUdio", "pausal", "pristojba", "clanarina", "promet", "provizije", "ugovoreno", "naplaceno", "primici", "izdaci", "placeno", "dug", "preplaceno",
    "primitak", "doprinosi", "porezVani", "darovano", "dohodakPlace", "dohodakMirovine", "drugiDohodak", "ukupniDohodak", "izuzetiDohodak", "odbitakOsnovni", "odbitakUzdrzavani", "odbitakInvalidnost", "osnovicaNize", "osnovicaVise", "obracunatiPorez", "godisnjiPorez", "najviseUracunato", "uracunato", "bezPotvrde", "predujmovi", "razlikaPoreza", "neprijavljeno", "bezPoreza"].map((k) => [k, 100] as const),
  ["kolicina", 1000], ["stanjeKolicine", 1000], ["cijena", 10_000], ["prosjecna", 10_000], ["komada", 1e8], ["uKomada", 1e8], ["oporezivoKomada", 1e8], ["tecaj", 1e6], ["tecajUsd", 10_000],
]);
export const djelitelj = (kljuc: string, roditelj = 1): number => DJELITELJ.get(kljuc) ?? (/^\d/.test(kljuc) ? roditelj : 1);
export const uEure = (x: unknown, d = 1): unknown =>
  typeof x === "number" ? x / d
    : Array.isArray(x) ? x.map((y) => uEure(y, d))
    : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, uEure(v, djelitelj(k, d))]))
    : x;
