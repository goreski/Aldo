# Proračun

Ovaj modul imaju samo klijenti dodani kao proračunski korisnik. Uz glavnu knjigu vode financijski plan i prate koliko je izvršeno po izvoru financiranja, aktivnosti i kontu.

## Prije početka

1. Na ekranu **Kontni plan** unesite računski plan za proračunske korisnike.
2. Otvorite **Izvori i aktivnosti** i upišite šifre izvora financiranja, aktivnosti i projekata.
3. Dodajte **Pravila rasporeda** za redovite stavke. Primjer: konta koja počinju s 31 idu na izvor 11 i redovnu djelatnost. Ako odgovara više pravila, vrijedi ono s duljim početkom.

![Izvori, aktivnosti i pravila](slike/proracun-oznake.webp)

## Financijski plan

1. Otvorite **Financijski plan** i pritisnite **Novi plan**.
2. Za svaki red odaberite konto, izvor i aktivnost, i upišite iznos.
3. Pritisnite **Spremi prijedlog**.
4. Kad plan bude donesen, pritisnite **Označi kao donesen**.

Doneseni plan se ne mijenja. Za rebalans pritisnite **Nova izmjena**. Vrijedi zadnja donesena verzija.

## Raspored knjiženja

![Raspored stavki po izvoru i aktivnosti](slike/proracun-raspored.webp)

Svaka stavka na razredima od 3 do 8 treba izvor i aktivnost.

1. Otvorite **Raspored** i pritisnite **Rasporedi po pravilima**. Redovite stavke riješene su odmah.
2. Preostalima odaberite izvor i aktivnost. Jednu stavku možete podijeliti na više dijelova.
3. Pritisnite **Potvrdi**.

Raspored ne mijenja knjiženje, nego mu samo dodaje oznake. U zaključenom razdoblju više se ne može mijenjati.

Plaće obračunate u COP-u učitavaju se na ekranu **Obračun plaće**. Kako, piše u poglavlju [Plaće i isplate](place.md#plaća-iz-cop-a).

## Izvršenje plana

![Izvršenje plana](slike/proracun-izvrsenje.webp)

**Izvršenje plana** pokazuje plan, izvršeno, postotak i ostatak. Odaberite pregled **Po kontu**, **Po izvoru** ili **Po aktivnosti**. Gore piše koliko stavki još nije raspoređeno, jer bez njih pregled po izvoru nije potpun.

## Kraj godine

Na ekranu **Zaključak** ponovite zaključna knjiženja tri puta: za poslovanje, nefinancijsku i financijsku imovinu. Brojevi konta pišu na samom ekranu.

Obrazac PR-RAS i datoteku za Finu Aldo zasad ne stvara.
