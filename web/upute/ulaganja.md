# Ulaganja

Ovaj modul imaju klijenti dodani kao pojedinac. Računa porez na dobitke od prodaje dionica, fondova, kriptoimovine i druge financijske imovine te na dividende i kamate, i priprema JOPPD.

## Prije početka

Otvorite **Administracija**, pa na popisu **Svi klijenti** pritisnite zupčanik, **Postavke klijenta**, u retku osobe. Na kartici **Osobni podaci** upišite ime, OIB, adresu, općinu prebivališta i e-adresu. Bez toga nema JOPPD-a.

![Osobni podaci pojedinca](slike/osobni-podaci.webp)

Ime i OIB vrijede i na popisu klijenata, a svi podaci idu na JOPPD i na obrasce za [godišnji porez](godisnji-porez.md).

## Izvodi platformi

![Pregled izvoda prije spremanja](slike/izvod-platforme.webp)

Aldo čita izvode s Trading 212, Trade Republica, Revoluta i Krakena.

1. Na platformi preuzmite izvod od otvaranja računa. Ekran **Izvodi platformi** za svaku kaže koji.
2. Povucite datoteku na ekran. Aldo sam prepozna platformu i pokaže što je pročitao. Još ništa nije spremljeno.
3. Pregledajte dio s recima koje upisujete sami. Tu je sve što Aldo nije mogao protumačiti, na primjer izdvajanje dionica.
4. Maknite kvačicu s onoga što ne želite i pritisnite **Upiši označeno**.

Isti izvod smijete učitati više puta. Ono što je već upisano preskače se. Istu dionicu s dviju platformi Aldo vodi zajedno, jer se i porez računa zajedno.

Srednji tečaj Hrvatske narodne banke Aldo dohvaća sam. Tada van odlaze samo oznaka valute i datum. Ako tečaj nije dostupan, upišite ga sami.

Revolut u izvodu ne piše koliko je poreza na dividendu zadržano vani. Taj porez upišite poslije na ekranu **Dividende i kamate**, prema godišnjem poreznom izvješću.

Aldo nije provjeren na stvarnim izvodima svih platformi, a one ih s vremenom mijenjaju. Prvi put usporedite nekoliko redaka s aplikacijom platforme.

## Kupnje i prodaje

![Kupnje i prodaje](slike/kupnje-i-prodaje.webp)

Upišite sve od prve kupnje, ne samo ovu godinu. Prodaje se redom ono što je prvo nabavljeno, pa bez ranijih kupnji izračun nije točan.

1. Otvorite **Kupnje i prodaje** i pritisnite **Dodaj**.
2. Odaberite vrstu, upišite datum, oznaku ili ISIN, naziv, broj komada i ukupan iznos bez naknada.
3. Upišite naknade. One smanjuju dobitak.
4. Za stranu valutu upišite tečaj na dan trgovanja, koliko te valute vrijedi 1 euro.
5. Za dar ili nasljedstvo označite to i upišite kad je i za koliko imovinu nabavila osoba od koje je dolazi.

Uz kupnju i prodaju postoje još tri vrste:

- Podjela dionica: koliko je dionica dodano. Kod spajanja upišite koliko ih je manje, s minusom.
- Zamjena: jedna kriptoimovina za drugu. To nije prodaja, pa nova preuzima nabavnu cijenu i dan nabave.
- Dobiveno: nagrada za staking ili poklon platforme. Nabavna je cijena nula. Je li porez trebalo platiti već pri primitku, provjerite s Poreznom upravom, jer za staking nema objavljenog mišljenja.

Izvod brokera može prenijeti i agent. Tada pregledajte poslove i pritisnite **Potvrdi sve**.

## Kapitalni dobici

![Izračun kapitalnih dobitaka](slike/kapitalni-dobici.webp)

Odaberite godinu. Vidite oporezive dobitke, priznate gubitke, porez i neoporezive dobitke, a ispod svaku prodaju. Dio **Imate** pokazuje što još držite i od kojeg dana prodaja neće biti oporeziva.

- Stopa je 12 %, i za kriptoimovinu.
- Bez poreza je ono što držite dulje od dvije godine.
- Gubici se priznaju do visine dobitaka iste godine i ne prenose se dalje.

## Porez na kriptovalute

Vrijedi kad kupujete i prodajete u jednoj ili više aplikacija. Dobici i gubici računaju se zajedno, pa u Aldo prenesite promet iz svih.

Cijeli je postupak i u videu [Kako prijaviti porez na kriptovalute iz više aplikacija](https://youtu.be/5xNLi-p3S0M).

Najprije iz svake aplikacije preuzmite povijest prometa od otvaranja računa, po mogućnosti kao CSV:

- Binance: „Assets”, „Asset History”, „Export Transaction Records”.
- Coinbase: „Settings”, „Accounts”, „Statements”.
- Kraken: „Documents”, „Create Export”, „Ledgers”.
- Revolut: „Crypto”, „More”, „Documents”.

Nazivi su prema stranicama za pomoć tih aplikacija i mogu se promijeniti.

### Kriptovalute kroz AI aplikaciju

1. Aplikaciju jednom [povežite s Aldom](povezivanje.md) i u njezinim postavkama [isključite treniranje na svojim podacima](povezivanje.md).
2. Priložite datoteke u razgovor i napišite, na primjer: „Ovo je sav moj promet s Binancea, Coinbasea i Krakena. Upiši ga u Aldo.”
3. U Aldu otvorite **Kupnje i prodaje**, usporedite prijedloge s aplikacijama i pritisnite **Potvrdi sve**.
4. Otvorite **Kapitalni dobici**, odaberite prošlu godinu i provjerite porez.
5. Otvorite JOPPD, preuzmite **XML za ePoreznu**, predajte ga i uplatite porez. Rok je zadnji dan veljače.

### Kriptovalute ručno u Aldu

1. Izvod s Krakena učitajte na ekranu **Izvodi platformi**, provjerite retke i pritisnite **Upiši označeno**.
2. Promet iz ostalih aplikacija upišite na ekranu **Kupnje i prodaje**. Pritisnite **Dodaj**, upišite datum, oznaku, komade, iznos i naknade te označite **Kriptoimovina**.
3. Zamjenu jedne kriptovalute za drugu upišite kao zamjenu, a ne kao prodaju i kupnju. Prijenos između svojih računa ne upisujete.
4. Dalje nastavite od četvrtog koraka iz prethodnog naputka.

## Dividende i kamate

![Dividende i kamate s rokovima](slike/dividende-i-kamate.webp)

Stopa je 12 % na iznos prije poreza. Kako se prijavljuje, ovisi o tome je li porez već plaćen vani:

- Nije plaćen. Za svaki dan primitka predaje se zaseban JOPPD i plaća porez u roku 30 dana. To se ne može odgoditi do kraja godine. Otvorite dan na popisu, preuzmite datoteku, a kad je predate u ePoreznoj, pritisnite **Označi kao predano**.
- Plaćen je. Porezna uprava ga uračunava, ali najviše do 12 % i do stope iz ugovora s tom državom. INO-IZJAVU podnesite u roku osam dana od prvog takvog primitka u godini, a INO-DOH do 31. siječnja. Aldo pokazuje iznose koje prepisujete, a obrasce ispunjavate u ePoreznoj.

Ako ne znate je li porez zadržan, polje **Porez plaćen vani** ostavite prazno. Aldo tada primitak ne stavlja ni na jedan obrazac i na to vas podsjeća.

Ne oporezuju se kamate na obveznice ni kamate na računu do 0,5 % godišnje. Takav primitak označite kvačicom.

Rokovi su i u kalendaru.

Cijeli je postupak i u videu [Kako prijaviti porez na dividendu iz inozemstva](https://youtu.be/SSiibFHYHZY).

### Prijava dividende kroz AI aplikaciju

Vrijedi za Claude Desktop i drugu aplikaciju koja podržava MCP:

1. Jednom je [povežite s Aldom](povezivanje.md) i dopustite joj da priprema prijedloge za vas. U njezinim postavkama [isključite treniranje na svojim podacima](povezivanje.md).
2. Napišite što ste primili, na primjer: „Na račun mi je 21.12. sjela dividenda od 250 EUR, Izmišljeni ETF iz Irske. Vani nije zadržan porez. Upiši to u Aldo i reci što moram prijaviti.”
3. U Aldu otvorite **Dividende i kamate**, usporedite prijedlog s izvodom i pritisnite **Potvrdi sve**. Dok ga ne potvrdite, nije u izračunu.
4. Pritisnite **Pripremi JOPPD**, pa nastavite od petog koraka iz sljedećeg naputka. Izvješće predajete i porez plaćate sami.
5. Poslije možete pitati: „Što me još čeka?”

### Ručna prijava dividende u Aldu

Za dividendu na koju vani nije plaćen porez:

1. Otvorite **Dividende i kamate** i pritisnite **Dodaj**.
2. Upišite **Dan primitka**, **Država izvora** i **Naziv**.
3. Pod **Primljeno** upišite iznos koji je sjeo na račun, a pod **Porez plaćen vani** nulu. Pritisnite **Spremi**.
4. Provjerite porez i rok, pa pritisnite **Pripremi JOPPD**.
5. Provjerite osobne podatke i iznose, preuzmite **XML za ePoreznu** i predajte ga u ePoreznoj.
6. Uplatite porez prema podacima pod **Uplata poreza**. Broj računa svoje općine ili grada potražite sami.
7. Kad je izvješće predano, pritisnite **Označi kao predano**.

## Porezni savjetnik

![Porez ako prodate danas i ako pričekate](slike/porezni-savjetnik.webp)

Pokazuje koliki bi bio porez da nešto prodate danas, a koliki kad prođu dvije godine od nabave.

1. Uz imovinu pritisnite **Izračunaj porez**.
2. Upišite broj komada i koliko biste ukupno dobili, u eurima i nakon naknada.
3. Pritisnite **Izračunaj**. Vidite porez za danas, za početak iduće godine i za svaki dan kad još jedan dio prestaje biti oporeziv.

Kad je prodaja s gubitkom, vidite koliko bi smanjila porez na druge dobitke iste godine i do kojeg se dana gubitak još priznaje.

Izračun uzima istu cijenu za sve dane. Ne govori isplati li se prodati, i ništa ne sprema.

## JOPPD za kapitalne dobitke

1. Na ekranu **Kapitalni dobici** odaberite godinu i otvorite JOPPD.
2. Provjerite podatke i preuzmite **XML za ePoreznu**.
3. Pod **Uplata poreza** su iznos, model i poziv na broj. Broj računa općine ili grada prebivališta potražite sami.

Rok za predaju i uplatu je zadnji dan veljače iduće godine. Ako ste trgovali preko domaćeg posrednika i dobili njegovu obavijest, JOPPD možda ne trebate predati. Aldo na to upozori.

Ovaj se JOPPD ne može predati prije kraja godine, jer se dobici i gubici zbrajaju za cijelu godinu.

Trgovanje s polugom, izvedenice i udjeli u d.o.o. nisu podržani.
