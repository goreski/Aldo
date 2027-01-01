# Izvodi platformi za ulaganje

Svaka je platforma jedna datoteka u `src/uvoz/platforme/` i jedan redak u `src/uvoz/platforme/index.ts`. Ekrani, spremanje, tečajevi i porez ne znaju s koje je platforme izvod.

## Nova platforma

1. Napravite `src/uvoz/platforme/naziv.ts` koji izvozi `Platforma` iz `platforma.ts`: naziv, uputu za korisnika, `prepoznaj` i `procitaj`.
2. `prepoznaj` dobije nazive stupaca malim slovima. Tražite one po kojima se izvod razlikuje od svih ostalih.
3. `procitaj` vraća četiri stvari:
   - `poslovi`: kupnje, prodaje, podjele, zamjene i dobiveno,
   - `primici`: dividende i kamate. Ako izvod ne govori koliko je poreza zadržano vani, `porezVan` je `null`, a ne nula,
   - `rucno`: reci koje osoba mora upisati sama, uz razlog. Što ne prepoznate ide ovamo i nikad se ne preskače šutke,
   - `bezUcinka`: broj redaka koji ne mijenjaju ni imovinu ni porez.
4. Svaki posao treba `referenca` koja je ista pri svakom izvozu, jer se po njoj isti posao ne upiše dvaput. Napravi je `reference`.
5. Dodajte redak u `PLATFORME`, engleski prijevod upute u `web/src/en.ts` i test s izmišljenim recima u `test/platforme.test.ts`.

Za iznose koristite `novac` i `komada`, a za vrijeme `trenutak`: izvodi su u svjetskom vremenu, a za porez vrijedi dan u Hrvatskoj.

## Odakle su oblici

Nijedan oblik nije potvrđen na stvarnom izvodu, nego je sastavljen prema javnim opisima.

| Platforma | Izvod | Izvor |
| --- | --- | --- |
| Trading 212 | History, CSV | [cgt-calc](https://pypi.org/project/cgt-calc/) |
| Trade Republic | Izvoz transakcija, CSV | javno opisani stupci izvoza |
| Revolut | Izvod računa za dionice, Excel ili CSV | [cgt-calc](https://pypi.org/project/cgt-calc/) |
| Kraken | Ledgers, CSV | [Krakenove upute](https://support.kraken.com/articles/360001169383-how-to-interpret-ledger-history-fields) |

## Tečajevi

Izvor tečaja također je zamjenjiv: `src/server/tecajevi/`. Zadan je srednji tečaj HNB-a, jer ga traže porezni propisi. Šalju se samo valuta i datum. Što izvor ne vrati, upisuje osoba.
