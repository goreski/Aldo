# Novi klijent

Klijente dodaje administrator. Ovo poglavlje vodi od praznih knjiga do prvog računa.

## Dodajte klijenta

1. U izborniku otvorite **Administracija**, pa **Svi klijenti**.
2. Pritisnite plus, **Novi klijent**.
3. Odaberite vrstu: tvrtka, pojedinac ili proračunski korisnik.
4. Upišite **Naziv** i **OIB**.
5. Isključite module koje klijent ne treba. To se može promijeniti i kasnije.
6. Pritisnite **Dodaj tvrtku**.

![Obrazac za novog klijenta s odabirom vrste i modula](slike/novi-klijent.webp)

| Vrsta | Za koga je | Što ima |
| --- | --- | --- |
| Tvrtka | d.o.o. i drugi koji vode poslovne knjige | sve module osim proračuna i onih za pojedince |
| Pojedinac | osoba koja vodi osobne financije | [Kućni proračun](kucni-proracun.md), [Pregled imovine](pregled-imovine.md), [Ulaganja](ulaganja.md), [Najam](najam.md), [Godišnji porez](godisnji-porez.md) i [Osobni arhiv](osobni-arhiv.md) |
| Proračunski korisnik | škole, knjižnice i druge javne ustanove | kao tvrtka, uz [Proračun](proracun.md) |

## Klijent za probu

Za isprobavanje već postoji [testna tvrtka](korisnici.md#testna-tvrtka). Ako trebate još jednu, ili pojedinca i proračunskog korisnika, napravite klijenta za probu.

Označite **Ispuni izmišljenim podacima za probu** prije nego što dodate klijenta. Dobit ćete tvrtku s računima, plaćama, izvodima i robom, na kojoj možete isprobati sve što piše u ovim uputama. Stvarnim klijentima tu kvačicu ne stavljajte.

## Prvo ispunite tri stvari

### 1. Kontni plan

Otvorite **Financijsko**, pa **Kontni plan**. Tri su načina:

- **Gotov plan:** pritisnite **Pregledaj gotov plan**, pa **Dodaj konta iz plana**. Dobit ćete Aldov plan sa svim razredima, skupinama i kontima, već raspoređenima u bilancu i račun dobiti i gubitka.
- **Plan koji već koristite:** odaberite datoteku `.xlsx`, `.csv` ili `.dbf` s brojem konta u prvom stupcu i nazivom u drugom. Tako možete učitati i plan koji ste preuzeli od izdavača.
- **Ručno:** pritisnite **Dodaj konta** i zalijepite dva stupca iz Excela, broj i naziv, ili pišite jedan konto u svaki red. Broj konta ima od 3 do 8 znamenki.

### 2. Podaci tvrtke

Otvorite **Administracija**, pa na popisu **Svi klijenti** pritisnite zupčanik, **Postavke klijenta**, u retku klijenta. Podatke mijenja svatko tko kod klijenta ima pravo knjiženja. Bez ovoga se ne može izdati ni upisati račun.

![Podaci tvrtke](slike/podaci-tvrtke.webp)

- **Oznaka prostora** i **Oznaka uređaja** postaju dio broja računa. Broj `12-1-1` je dvanaesti račun u prostoru 1 na uređaju 1.
- **Prvi broj, ako usred godine prelazite iz drugog programa** upišite ako ste ove godine već izdavali račune drugdje.
- **Tvrtka je u sustavu PDV-a**, **Obračun prema naplaćenim naknadama** i **Prijava se predaje tromjesečno** određuju kako se računa [PDV](pdv.md).
- **Uobičajena konta** Aldo koristi sam kad knjiži račune, izvode i blagajnu. Kad je kontni plan učitan, već su ponuđena, a promijenite samo ona koja kod klijenta nisu takva. Isto je s kontima za plaće, putne naloge, skladište, imovinu i zaključak godine.

Na dnu iste kartice administrator učitava certifikat za fiskalizaciju i odabire posrednika za eRačune. Više u poglavlju [Fakturiranje](fakturiranje.md#fiskalizacija-i-eračuni).

### 3. Početno stanje

Ako klijent dolazi iz drugog programa, prenesite mu cijele knjige. Za to ga ne morate prije dodati, jer ga prijenos sam doda:

1. Na popisu **Svi klijenti** pritisnite **Prenesi iz drugog programa**.
2. Pritisnite **Odaberi mapu** ili je povucite na ekran. Za iPOS je to mapa `DATA`, a iPOS prije toga zatvorite. Ako klijent dolazi iz drugog Alda, odaberite njegovu datoteku [`aldo-izvoz`](odrzavanje.md#vraćanje-klijenta-iz-izvoza). Iz drugih programa izvezite glavnu knjigu i bruto bilancu u Excel, CSV ili DBF.
3. Pogledajte što je Aldo prepoznao. Ako neki stupac nedostaje, odaberite ga sami ili pritisnite **Prepoznaj stupce**, što je ponuđeno kad je model [postavljen](povezivanje.md) na ekranu **Povezivanje**.
4. Upišite **Naziv klijenta** i pritisnite **Prenesi knjige**.

![Prepoznate tablice i sažetak prije prijenosa](slike/prijenos-iz-programa.webp)

Aldo na kraju usporedi salda sa starim programom. Ako se ne slažu, pokaže koja se razlikuju i ne spremi ništa. Podaci starog programa ostaju kakvi jesu.

Kad je klijent već u Aldu, stanje se može upisati na još dva načina:

- **Kroz agenta:** Claudeu dajte izvoz iz starog programa (`.xlsx`, `.csv`, `.txt` ili `.dbf`). On pripremi paket s kontima, partnerima, knjiženjima i saldima za kontrolu, a vi ga pregledate na ekranu **Provjera**. Paket se ne može odobriti ako se salda ne slažu sa starim programom.
- **Ručno:** na ekranu **Temeljnice** pritisnite **Nova temeljnica** i upišite početna salda jednom temeljnicom.

Prenesite pojedinačne otvorene račune kupaca i dobavljača, a ne samo ukupan saldo. Inače ih ekran **Otvorene stavke** neće moći pokazati ni zatvoriti.

### 4. Dokumenti prošlih godina

Kad su knjige prenesene iz drugog programa, u izborniku se pod Financijsko pojavi ekran **Prijenos**. Na njemu su za svaku prenesenu godinu bilanca, račun dobiti i gubitka, porez na dobit, PDV, JOPPD i dokumenti za RGFI.

![Dokumenti prenesene godine](slike/prijenos.webp)

- **Iz starog programa** znači da su podaci prepisani kako ih je stari program zapisao.
- **Sastavljeno iz knjiga** znači da je Aldo dokument složio iz prenesenih knjiženja.
- **Treba dopuniti** i **Nedostaju podaci** pokazuju što treba upisati ili preuzeti drugdje. Uz svaki dokument piše razlog.

Nijedan od tih dokumenata nije dokaz da je prijava predana. Sve godine odjednom preuzimate gumbom **Preuzmi sve (ZIP)**.

## Dodijelite pristup

Na ekranu **Korisnici** odredite tko od zaposlenih u uredu vidi ovog klijenta. Više u poglavlju [Klijenti, korisnici i prava](korisnici.md).
