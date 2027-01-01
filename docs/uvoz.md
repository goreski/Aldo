# Prijenos knjiga iz drugog programa

Svaki stari program je konektor koji samo čita i vraća plan. Upis, usporedba salda i odbacivanje kod razlike isti su za sve (`src/uvoz/prijenos.ts`), pa su za novi program potrebni samo jedna datoteka i jedan redak.

| Program | Oznaka | Datoteka |
| --- | --- | --- |
| iPOS | `ipos` | `src/uvoz/programi/ipos/` |
| Aldo, vlastiti izvoz | `aldo` | `src/uvoz/programi/aldo.ts` |
| Bilo koji, kroz Excel, CSV ili DBF | `tablice` | `src/uvoz/programi/tablice.ts` |

## Ekran

Administrator na ekranu Svi klijenti otvori "Prenesi iz drugog programa".

1. Preglednik pošalje samo popis datoteka. Konektor (`prepoznaj`) kaže jesu li njegove i koje treba, pa ostale ne napuštaju računalo.
2. Tražene se datoteke spreme u privremenu mapu i pročitaju u zasebnoj dretvi (`src/uvoz/radnik.ts`). Brišu se nakon uspješnog prijenosa, kad osoba odustane, ili nakon tri sata.
3. Za tablice Aldo sam predloži vrstu, stupce, oblik datuma i decimalni znak (`src/uvoz/programi/predlozi.ts`). Osoba ih može promijeniti, ili zatražiti da stupce prepozna model s ekrana Povezivanje. Njemu ide prvih 8 redaka svake tablice, a iznose uvijek čita Aldo.
4. Upis ide u pozadini (`src/server/prijenosi.ts`). Klijent se na popisu pojavi tek kad se salda slažu. Prijenos prekinut gašenjem Alda briše se pri sljedećem pokretanju.

## Naredba

```sh
npm run uvoz -- --program ipos --mapa MAPA --tvrtka partner5 --naziv "Naziv d.o.o." --oib 12345678901 --korisnik KORISNICKO_IME
```

- `--korisnik` je korisničko ime administratora. On se upisuje kao osoba koja je knjiženja odobrila.
- `--tvrtka` treba samo programu koji u istoj mapi drži više njih. Bez nje naredba ispiše koje postoje.
- Aldovi podaci traže se u mapi `ALDO_PODACI`, isto kao kod servera. Gdje su kod instaliranog Alda piše u [tehničkom opisu](razvoj.md#instalacija).
- Radite na kopiji podataka starog programa, dok je on zatvoren.

## Tablice iz bilo kojeg programa

U jednu mapu izvezite glavnu knjigu, kontni plan, partnere i bruto bilancu. Uz njih stavite `uvoz.json`, koji kaže što je u kojem stupcu:

```json
{
  "program": "Naziv starog programa",
  "tablice": [
    { "datoteka": "konta.xlsx", "vrsta": "konta", "stupci": { "broj": "Konto", "naziv": "Naziv" } },
    { "datoteka": "partneri.csv", "vrsta": "partneri", "stupci": { "oznaka": "Šifra", "naziv": "Naziv", "oib": "OIB" } },
    { "datoteka": "dnevnik.csv", "vrsta": "temeljnice", "stupci": { "datum": "Datum", "izvorniBroj": "Nalog", "konto": "Konto", "duguje": "Duguje", "potrazuje": "Potražuje", "opis": "Opis", "partner": "Partner", "veza": "Račun" } },
    { "datoteka": "bilanca.csv", "vrsta": "salda", "naDan": "2025-12-31", "stupci": { "konto": "Konto", "saldo": "Saldo" } }
  ]
}
```

- Sva polja i mogućnosti, na primjer oblik datuma, decimalni znak i preskakanje zbrojeva, opisani su u `src/uvoz/pravila.ts`. Ista pravila koristi i Claude kad tablicu prenosi kroz paket.
- U bruto bilanci sa zbrojevima skupina dodajte `"samoNajniza": true`, pa se uspoređuju samo najniža konta. Retke sa zbrojem preskače uvjet `{ "stupac": "Konto", "je": "zbroj" }`.
- Kod krivih slova dodajte `"kodiranje": "cp852"` ili `"windows-1250"`.
- Bruto bilanca je obvezna i mora sadržavati sva konta sa saldom. Bez nje se ne može potvrditi da je prijenos potpun.
- Ako je početno stanje svake godine zasebna temeljnica, prenesite samo prvo. Ostala preskočite, jer Aldo stanja ne prenosi iz godine u godinu.
- Ako je ijedan redak neispravan, ne prenosi se ništa.

## iPOS

- Sve godine postaju jedan niz. Početno stanje uzima se iz prve godine, a za ostale se samo provjerava da je jednako završnom.
- iPOS u glavnu knjigu šalje mjesečni zbroj računa. Prijenos ga na kontu kupaca i dobavljača zamjenjuje pojedinačnim računima, a uplate povezuje s računima koje su zatvorile. Ako se zbroj ne slaže, ostaje kakav jest i to piše u napomenama.
- Uz salda konta uspoređuju se i otvoreni računi na kraju svake godine.
- Uz knjige se prenose prijave PDV-a, knjige izlaznih i ulaznih računa, izvješća JOPPD, podaci tvrtke i dugotrajna imovina s dosadašnjim otpisom. Tablica koja se ne može pročitati ne zaustavlja prijenos, nego ide u napomene.
- iPOS ima stariji kontni plan, u kojem dio skupina znači nešto drugo nego u Aldovu. Zato se s knjigama prenosi i raspored konta u bilanci i računu dobiti i gubitka (`src/uvoz/programi/ipos/raspored.ts`).
- Ne prenose se obračuni plaća po radniku, roba i devizni iznosi.

Provjereno na iPOS-u 19.0. Čitač tablica (`src/uvoz/nexusdb.ts`) ne ovisi o iPOS-u, pa ga može koristiti i konektor za drugi program s NexusDB bazom. Tablicu čiji raspored ne može jednoznačno odrediti odbija, a lozinke i šifrirane tablice ne čita.

## Popratni dokumenti

Nakon prijenosa u izborniku klijenta je ekran **Prijenos**. Za svaku prenesenu godinu pokazuje dokumente i kaže odakle su:

| Oznaka | Značenje |
| --- | --- |
| Iz starog programa | Podaci su prepisani kako ih je stari program zapisao: prijave PDV-a, knjige računa, JOPPD |
| Sastavljeno iz knjiga | Aldo je dokument složio iz prenesenih knjiga: bilanca, račun dobiti i gubitka, PDV po mjesecima |
| Treba dopuniti | Dio podataka nije u knjigama: prijava poreza na dobit, bilješke, odluke, GFI-POD |
| Nije bilo prometa | Za tu godinu dokument nije trebao |
| Nedostaju podaci | Ne može se složiti, a piše što nedostaje |

- Dokumenti se slažu na zahtjev, pa uvijek odgovaraju knjigama. Sve godine mogu se preuzeti u jednoj ZIP datoteci.
- Nijedan nije dokaz o predaji. Prijave PDV-a uspoređuju se s knjigama i razlike se ispisuju.
- Prijava poreza na dobit na Aldovu obrascu slaže se od 2025. godine. Za ranije je godine izračun.
- Zaključna knjiženja starog programa prepoznaju se po kontima na dan 31.12. i ne ulaze u račun dobiti i gubitka (`src/uvoz/zakljucna.ts`). To vrijedi i za prijenos kroz paket.

## Aldo

Izvoz jednog klijenta (`src/izvoz.ts`) ima sve njegove tablice, pa se knjige ne knjiže iznova. Konektor vrati `GotoveKnjige`, a prijenos ih postavi umjesto praznih (`Ured.preuzmiKnjige`). Zato ostaju isti brojevi temeljnica, računi, plaće, potpisi i zaključana razdoblja.

- Odabere se ZIP ili raspakirana mapa. Za naredbu je to mapa u kojoj je jedan ili drugi: `--program aldo --mapa MAPA`.
- Tablice se učitaju u shemu iz koje su izvezene i zatim nadograde istim koracima kao i knjige klijenta. Izvoz iz novije verzije Alda se odbija.
- `aldo.json` sadrži shemu, vrstu klijenta, isključene module, broj redaka po tablici i salda na kraju svake godine. Kad se bilo što ne slaže, ne sprema se ništa.
- Dokumenti se prepoznaju po sadržaju. Onaj kojeg nema ili je mijenjan navodi se u napomenama.
- Prvi izvozi nemaju `aldo.json`. Shema se tada prepozna po stupcima, vrsta klijenta po `PROCITAJ-ME.txt`, a salda se uspoređuju s glavnom knjigom iz `pregled.xlsx`. Isključeni moduli se iz njih ne mogu vratiti.
- U izvozu nema pristupa korisnika, certifikata, povezanih usluga, razgovora ni zapisa s ekrana Povijest.

## Kako dodati program

1. Napravite `src/uvoz/programi/<ime>.ts` s funkcijom koja iz mape vrati `PlanUvoza` (`src/uvoz/prijenos.ts`).
2. Dodajte ga u `PROGRAMI` u `src/uvoz/programi/index.ts`, ispred tablica. `prepoznaj` prema putovima datoteka kaže jesu li iz tog programa i koje treba poslati, a `nazivi` daje nazive tvrtki kad ih je u mapi više. Ekran i naredba tada rade bez drugih izmjena.
3. Ako program ima i više od knjiga, vratite `preneseno` (prijave PDV-a, knjige računa, JOPPD, podaci tvrtke), `sredstva` i `raspored`. Sve je neobvezno: što izostane, ekran Prijenos slaže iz knjiga ili navodi kao nedostatak.
4. Napišite testove po uzoru na `test/prijenos.test.ts` i `test/popratno.test.ts`, s izmišljenim podacima.

Konektor mora poštovati ovo:

- **Samo čita.** Podatke starog programa nikad ne mijenja.
- **Ne pogađa.** Kad podatak ne razumije, baca grešku. Što osoba treba pregledati ide u `napomene`.
- **`kontrole` računa iz starog programa, a ne iz pripremljenih temeljnica.** Inače usporedba ne bi otkrila grešku u samom konektoru.
- **Godine spaja u jedan niz.** Početno stanje prenosi samo iz prve.
