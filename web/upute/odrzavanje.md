# Održavanje i sigurnost

Ovo je poglavlje za osobu koja brine o računalu na kojem Aldo radi.

## Pokretanje i nova verzija

Instalirani Aldo otvarate ikonom, kao svaki drugi program. Radi dok je njegov prozor otvoren. Kad ga zatvorite, ne rade ni Claude i drugi agenti povezani s njim, a neposlani računi čekaju sljedeće otvaranje.

Kad izađe nova verzija, na Windowsima se postavi sama pri otvaranju Alda. Prozor za to vrijeme pokazuje dokle je stigla, a zatim se Aldo sam otvori u njoj. Ako izađe dok radite, postavi se kad zatvorite Aldo. Na Linuxu je isto, osim što instalacija `.deb` pita za lozinku računala. Na Macu Aldo pita želite li je i otvori stranicu s koje je preuzmete i povučete u mapu Programi, preko postojeće. Provjeriti možete i sami, u izborniku „Aldo” na vrhu prozora, a na Macu na vrhu ekrana.

Ako ga pokrećete iz koda, naredba je `npm start` u njegovoj mapi. Tada novu verziju postavi pri pokretanju. Server u Dockeru sam se nadograđuje noću.

Bez interneta Aldo radi s postojećom verzijom. Prije promjene baze sam napravi kopiju podataka u mapi `backup`, koja stoji uz mapu s podacima. Naziv svake kopije sadrži datum i vrijeme. Stare kopije ne briše, pa ih povremeno pregledajte.

## Gdje su podaci

Svi su podaci na vašem računalu, u jednoj mapi. Njezina putanja piše na ekranu **O aplikaciji**, pod **Mapa s podacima**. U instaliranom Aldu otvara je i izbornik „Aldo”, pa „Otvori mapu s podacima”. Uklanjanje programa podatke ne briše. Ondje su popis korisnika i klijenata, a svaki klijent ima svoju mapu s knjigama i dokumentima.

Knjige trajno obrisanih klijenata su u podmapi `arhiva`. Aldo ih ne briše.

Mapa mora biti na disku tog računala. Mrežni disk, Dropbox, OneDrive i slično mogu oštetiti bazu.

## Baza podataka

Instalirani Aldo knjige drži u SQLite datotekama, u mapi s podacima. Za jednu osobu i manji ured ne treba ništa mijenjati. Server postavljen kroz Docker koristi PostgreSQL.

Na ekranu **O aplikaciji**, pod **Baza podataka**, administrator vidi koja se baza koristi i kolika je. **Provjeri bazu** pregleda jesu li knjige svih klijenata čitave i ispravne.

Na PostgreSQL prelazite ovako:

1. Od osobe koja održava PostgreSQL zatražite praznu bazu i korisnika koji je njezin vlasnik. Verzija mora biti 16 ili novija.
2. Napravite sigurnosnu kopiju.
3. Pritisnite **Prijeđi na PostgreSQL** i upišite podatke koje ste dobili. Kad baza nije na istom računalu, ostavite uključeno **Šifrirana veza, uz valjan certifikat poslužitelja**.
4. Upišite svoju lozinku za Aldo i pritisnite **Preseli podatke**.

![Prelazak na PostgreSQL](slike/baza.webp)

Ako veza ne radi ili selidba ne uspije, sve ostaje kako je bilo. Dok selidba traje, ostali čekaju. Stare datoteke Aldo ne briše, nego ih ostavi u mapi s podacima. Dokumenti, arhiva i kopije i dalje su u njoj, a sigurnosna kopija i dalje sadrži sve.

Natrag se vraćate gumbom **Prijeđi na SQLite**. Stari podaci u PostgreSQL-u ostaju, pod drugim nazivom.

Adresa i lozinka baze zapisane su u datoteci `podaci.baza`, uz mapu s podacima. Ne šaljite je nikome i ne brišite je: bez nje bi se Aldo otvorio prazan.

Na serveru u Dockeru baza se bira naredbom za postavljanje, a na ekranu piše kojom.

## Sigurnosna kopija

Aldo redovite kopije ne radi sam. Napravite ih gumbom, dok Aldo normalno radi:

1. Otvorite **O aplikaciji** i pritisnite **Napravi sigurnosnu kopiju**. To može samo administrator.
2. Dvaput upišite novu lozinku kopije, pa svoju lozinku za Aldo, i pritisnite **Napravi kopiju**.
3. Pritisnite **Preuzmi kopiju** i spremite je na drugi disk ili računalo.

![Kopija i izvoz podataka](slike/kopija.webp)

U kopiji su svi klijenti, dokumenti, korisnici i arhiva. Aldo je provjeri i jedan primjerak ostavi u mapi `backup`, uz mapu s podacima. Stare kopije ne briše.

Kopija je zaključana lozinkom koju ste joj zadali. Zapišite tu lozinku i čuvajte je izvan ovog računala. Bez nje kopiju ne može otvoriti nitko, ni podrška. Lozinka za prijavu u Aldo ne otvara kopiju, osim ako ste odabrali istu.

Kopije iz starijih verzija, čiji naziv završava na `.zip`, nisu zaključane, a sadrže i ključeve za povezane usluge. I dalje se mogu vratiti. Isto vrijedi za mape `podaci-prije-…` u mapi `backup`. Kad napravite novu kopiju i provjerite da Aldo radi, stare obrišite ili ih čuvajte kao lozinku.

Radite to barem jednom tjedno i svakako prije zaključka godine. Mapu s podacima ne kopirajte ručno dok Aldo radi, jer takva kopija može biti neispravna.

### Vraćanje iz kopije

Na novom računalu ili serveru ovo je ujedno i selidba:

1. Postavite Aldo i otvorite ga.
2. Na ekranu **Prvo postavljanje** pritisnite **Već imam Aldo, vrati iz kopije**.
3. Odaberite kopiju, upišite **Lozinka kopije**, pritisnite **Vrati podatke** i prijavite se kao prije.

Nakon selidbe radite samo u novom Aldu. Dva Alda s istim podacima mogla bi isti račun poslati dvaput.

U osobnu verziju u kojoj već ima podataka kopija se vraća ovako. Ako koristi PostgreSQL, prvo je vratite na SQLite.

1. Ugasite Aldo.
2. Mapu s podacima preimenujte, a nemojte je brisati.
3. Pokrenite Aldo, iste ili novije verzije. Otvorit će se prazan, na ekranu **Prvo postavljanje**.
4. Vratite kopiju kako piše gore.

Kopiju možete otvoriti i bez Alda, besplatnim programom [age](https://age-encryption.org). Ono što je upisano nakon izrade kopije ostaje samo u preimenovanoj mapi.

## Ključ za šifriranje

Certifikati, lozinke i ključevi za povezane usluge u Aldu su šifrirani. Ključ je u datoteci `podaci.kljuc`, uz mapu s podacima. Ne brišite je i ne šaljite je nikome, ni podršci. Sigurnosna kopija je već sadrži.

Ako se ta datoteka izgubi, knjige i dokumenti ostaju, ali certifikate i lozinke za povezane usluge morate upisati ponovno. Tko koristi prijavu u dva koraka, tada se prijavljuje rezervnim kodom ili [obnavlja pristup](korisnici.md#obnova-pristupa-administratora).

Same knjige i dokumenti na disku nisu šifrirani. Za slučaj krađe računala uključite šifriranje diska: BitLocker na Windowsima ili FileVault na Macu.

## Izvoz podataka

Izvoz služi za predaju podataka klijentu, prijenos u drugi program ili prijenos jednog klijenta u drugi Aldo. Na ekranu **O aplikaciji** pritisnite **Izvezi podatke klijenta**, odaberite klijenta i upišite svoju lozinku. Preuzme se jedna datoteka ZIP, a u njoj su:

- **Pregled za Excel:** glavna knjiga, kontni plan, partneri, računi i popis dokumenata, u datoteci `pregled.xlsx`. Pojedinac nema poslovnih knjiga, pa može biti i bez nje.
- **Dokumenti:** izvornici, pod svojim nazivima.
- **Tablice:** svi ostali podaci, u obliku JSON za drugi program.

Razgovori, lozinke i certifikati se ne izvoze. Svaka kopija i svaki izvoz ostaju zapisani na ekranu **Povijest**.

### Vraćanje klijenta iz izvoza

Izvoz se može učitati natrag, u isti ili u drugi Aldo:

1. Na popisu **Svi klijenti** pritisnite **Prenesi iz drugog programa** i odaberite preuzetu datoteku `aldo-izvoz`. Ne morate je raspakirati.
2. Pogledajte što će se vratiti i pritisnite **Vrati klijenta**.

Klijent se vraća kao novi, sa svim knjiženjima, računima, plaćama, dokumentima i zaključanim razdobljima. Aldo provjeri da je sve stiglo i usporedi salda, a ako se nešto ne slaže, ne spremi ništa. Klijent s istim OIB-om ne smije već postojati u Aldu.

Ponovno postavite ono čega u izvozu nema: pristup ostalih korisnika, certifikat za fiskalizaciju i povezane usluge. Za sve klijente i korisnike odjednom služi [sigurnosna kopija](#sigurnosna-kopija).

## Rad s drugih računala

Dok se ne postavi drukčije, Aldo se otvara samo na računalu na kojem radi. Ako mu trebaju pristupiti i druga računala, mora biti iza HTTPS-a. Za to postoji serverska verzija, koja HTTPS postavi sama. Neka je po [uputama za postavljanje](https://github.com/goreski/Aldo/blob/main/server/POSTAVLJANJE.md) postavi osoba koja održava vašu mrežu, a korisnici neka uključe [prijavu u dva koraka](korisnici.md#prijava-u-dva-koraka).

## O aplikaciji i podrška

![Ekran O aplikaciji](slike/o-aplikaciji.webp)

Na ekranu **O aplikaciji** su verzija, licenca i podaci o računalu. Kad prijavljujete problem:

1. Pritisnite **Kopiraj podatke za podršku** i zalijepite ih u poruku. U njima nema podataka o klijentima.
2. Napišite na kojem se ekranu dogodilo, što ste radili i što je Aldo javio.
3. Slike ekrana sa stvarnim podacima ne šaljite.
