# Adrese

Dok osoba upisuje adresu, Aldo nudi ulice i mjesta. Prijedlog upiše i poštanski broj, a ondje gdje treba i općinu. Upis nije ograničen na popis, pa se može spremiti i adresa koje na njemu nema.

## Odakle su podaci

Popis je `src/server/adrese/rpj.txt`, a složen je iz [INSPIRE podataka Državne geodetske uprave](https://geoportal.dgu.hr/services/atom/xml) (Registar prostornih jedinica). Smije se koristiti pod [otvorenom dozvolom](https://data.gov.hr/otvorena-dozvola), uz navođenje izvora i datuma. Oboje piše na ekranu „O aplikaciji”.

- Sadrži sva naselja, ulice, poštanske brojeve i šifre općina. Šifre su iste kao na obrascima Porezne uprave.
- Kućnih brojeva nema, pa Aldo ne provjerava postoji li upisani broj.
- Naselja su poredana po broju adresa, da se veći gradovi nude prvi.
- Registar unutar Zagreba i drugih velikih gradova uz pojedinu ulicu vodi i broj njezine pošte, na primjer 10110 umjesto 10000. Kad je mjesto već upisano, njegov poštanski broj ostaje.

## Što izlazi s računala

Ništa. Upisano se traži u popisu na poslužitelju Alda, pa radi i bez interneta. To provjerava `test/adrese.test.ts`.

## Osvježavanje popisa

Registar se objavljuje jednom tjedno. Popis je dovoljno osvježiti prije novog izdanja Alda:

1. S [geoportala](https://geoportal.dgu.hr/services/atom/xml) preuzmite adrese (AD, oko 90 MB) i upravne jedinice (AU, oko 210 MB).
2. Pokrenite `node src/server/adrese/osvjezi.ts <adrese.zip> <jedinice.zip>`. Treba naredba `unzip`, a traje manje od minute.
3. Pokrenite testove. Oni provjere jesu li sve šifre općina poznate i Poreznoj upravi.

## Drugi izvor

Izvor je zamjenjiv. Novi je jedna datoteka u `src/server/adrese/` koja ispunjava `IzvorAdresa` iz `izvor.ts`, i redak u `index.ts`.

Izvor izvan računala smije poslati samo ono što osoba upisuje u polje ulice i mjesta, nikad ime ni OIB. Takav izvor ne smije biti zadan, jer su i adrese radnika osobni podaci, nego ga klijent sam uključuje. Javni poslužitelj Nominatim (OpenStreetMap) nije prikladan, jer [njegova pravila](https://operations.osmfoundation.org/policies/nominatim/) ne dopuštaju prijedloge tijekom tipkanja.
