# Kupci i dobavljači

Ovdje su računi koje primate, popis partnera i pregled tko kome duguje.

## Upis računa dobavljača

Ako račun date agentu, sve ovo pripremi on, a vi samo odobrite. Ovako ga upisujete sami:

![Upis računa dobavljača](slike/ulazni-racun.webp)

1. Otvorite **Kupci i dobavljači**, pa **Ulazni računi**, i pritisnite **Upiši račun**.
2. Odaberite dobavljača ili ga dodajte gumbom plus.
3. Upišite **Broj računa dobavljača**, datume i **Dospijeće**.
4. Za svaku stavku upišite opis, konto troška ili imovine, osnovicu i vrstu PDV-a. Iznos PDV-a Aldo izračuna, a vi ga uskladite s računom ako se razlikuje za cent.
5. Provjerite je li ukupan iznos jednak onome na računu.
6. Pritisnite **Proknjiži**.

Nekoliko polja traži pažnju:

- **Odbija se, %** određuje koliko se pretporeza priznaje. Za reprezentaciju ili osobni automobil upišite 50.
- **Datum za PDV, ako je drugi** upišite kad pretporez ide u drugo razdoblje od datuma knjiženja.
- Kvačicu o naplaćenim naknadama označite ako to piše na računu. Pretporez se tada priznaje tek kad platite.
- Za račune iz EU-a i inozemstva odaberite odgovarajuću vrstu u polju **PDV**, na primjer **Usluge, EU**. Aldo tada sam obračuna i obvezu i pretporez.

Isti račun istog dobavljača ne može se upisati dvaput.

### Kad treba ispravak

- **Pogriješili ste pri upisu:** na ekranu **Temeljnice** stornirajte temeljnicu tog računa, pa ga upišite ponovno.
- **Dobavljač je poslao odobrenje:** otvorite njegov račun, pritisnite **Ispravi račun** i upišite odobrenje. Iznosi su već s minusom.

### Primljeni eRačuni

Ako klijent ima posrednika, na vrhu ekrana **Ulazni računi** je dio **Primljeni eRačuni**. Gumb **Preuzmi nove** donosi ih među [Dokumente](dokumenti.md). Račun koji nije vaš ili ne odgovara isporuci možete odbiti. Odbijanje ide dobavljaču i Poreznoj upravi i ne može se poništiti.

## Otvorene stavke

![Otvorene stavke po partneru](slike/otvorene-stavke.webp)

Ekran **Otvorene stavke** pokazuje neplaćene račune, posebno **Kupci duguju nama** i **Mi dugujemo**, i koliko dana kasne. U polju **Na dan** možete pogledati i stanje na neki raniji datum.

Uplate najčešće stižu kroz [izvode banke](novac.md#izvodi), pa ih ne upisujete ovdje. Ako izvoda nema:

1. Uz partnera pritisnite **Upiši naplatu**, ili **Upiši plaćanje** kod dobavljača.
2. Upišite datum, broj izvoda i konto novca.
3. Uz svaki račun upišite koliko je plaćeno. Manji iznos ostavlja ostatak otvorenim.
4. Pritisnite **Proknjiži**.

### Kad se saldo konta razlikuje

Knjiženje na kontu kupca ili dobavljača bez partnera ili broja računa ne može se vidjeti među otvorenim stavkama. Aldo tada na vrhu ekrana pokaže konto, njegov saldo i razliku.

1. Kliknite na konto da vidite knjiženja zbog kojih se razlikuje.
2. Uz knjiženje pritisnite **Poveži s partnerom**. Otvori se temeljnica koja isti iznos na istom kontu prebacuje na partnera.
3. Odaberite partnera, upišite broj računa i pritisnite **Proknjiži**.

Saldo konta ostaje isti, a iznos ulazi u otvorene stavke. Ako je samo knjiženje bilo pogrešno, umjesto toga ga stornirajte.

## Partneri

Na ekranu **Partneri** su kupci i dobavljači zajedno. Klik na naziv otvara karticu partnera sa svim računima i uplatama. Podatke mijenjate gumbom zupčanik, **Izmijeni podatke**.

- Kad počnete pisati u polje **Adresa**, na primjer „ilica 5”, Aldo ponudi ulice iz službenog registra. Odabrana ulica upiše i **Poštanski broj** i **Mjesto** ako su prazni. Možete krenuti i od mjesta ili poštanskog broja, pa se ulice traže samo ondje. Adresu koje nema u registru upišite kao i dosad.
- **OIB** je potreban za eRačune i za tvrtke u Hrvatskoj.
- **PDV broj izvan RH** upišite kupcima i dobavljačima iz drugih država.
- **Rok plaćanja, dana** vrijedi za tog partnera umjesto uobičajenog.
- Kvačicu za potrošača označite samo za građane, jer se njihovi računi fiskaliziraju.
