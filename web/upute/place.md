# Plaće i isplate

Obračun kreće od uobičajene plaće svakog zaposlenog, a vi mijenjate samo ono što je tog mjeseca drukčije. Aldo izračuna doprinose, porez i neto, proknjiži plaću i pripremi JOPPD.

## Prije prvog obračuna

1. Na ekranu **Obračun plaće** pritisnite zupčanik, **Konta i podaci za JOPPD**, odaberite konta i upišite podatke podnositelja.
2. Na popisu [Osobe](kadrovska.md#osobe) dodajte radnike. Popis je u izborniku pod modulom **Kadrovska**. Ako klijent nema taj modul, pod **Plaće i isplate** je i ekran **Osobe**.
3. Kod svakoga ispunite dio **Plaća**: bruto, IBAN, općinu prebivališta i rada, stope poreza, uzdržavane članove i ostalo s porezne kartice.

![Podaci radnika za plaću](slike/radnik-placa.webp)

Općinu birate po nazivu, a za osobu koja živi izvan Hrvatske odaberite državu. Stope poreza Aldo tada upiše sam, iz tablice Porezne uprave. Kad se stope kasnije promijene, Aldo na to upozori u obračunu. Kvačicu **Porezna kartica je kod nas** označite samo ako radnik osobni odbitak koristi kod vas.

## Obračun za mjesec

1. Pritisnite **Novi obračun**, provjerite mjesec i datum isplate, pa pritisnite **Pripremi**. Aldo upiše sve zaposlene s punom satnicom.
2. Kliknite na ime radnika kojem se nešto promijenilo.
3. Promijenite bruto ili sate. Od plaćenih sati posebno upišite prekovremene, one u kojima nije radio i bolovanje na teret poslodavca.
4. Dodajte **Neoporezivi primici**, na primjer prijevoz ili prehranu, i **Obustave iz neto plaće**, na primjer kredit.
5. Pritisnite **Preračunaj**.
6. Provjerite zbrojeve i pritisnite **Proknjiži plaću**.

![Nacrt obračuna plaće](slike/placa.webp)

Dok je obračun nacrt, možete ga mijenjati ili obrisati. Tko tog mjeseca nema plaću, izostavite ga gumbom **Izostavi iz obračuna**.

Ako klijent koristi modul **Kadrovska**, potvrđene odsutnosti već su u obračunu. Prekovremeni sati iz evidencije ne prenose se sami, ali Aldo upozori ako se razlikuju.

> Prekovremeni sati sami ne povećavaju plaću. Povećanje upišite u bruto.

Obračun koji pripremi agent čeka vas na ekranu **Provjera**. Otvara se u modulu **Plaće i isplate**, gdje ga proknjižite kao i svoj.

## Plaća iz COP-a

Proračunski korisnici plaće obračunavaju u Fininom COP-u, a Aldo ih samo knjiži. Aldo ne dohvaća podatke iz COP-a sam, nego ih čita iz datoteka koje preuzmete.

1. U COP-u otvorite rekapitulaciju obračuna plaće, dohvatite podatke i preuzmite CSV sintetike. Ako rashod želite podijeliti po elementima plaće, preuzmite i CSV analitike.
2. Na ekranu **Obračun plaće** pritisnite gumb za učitavanje iz COP-a i dodajte datoteke. Možete dodati i XML obrasca JOPPD, pa Aldo usporedi iznose.
3. Provjerite mjesec, vrstu obračuna i **Datum knjiženja**.
4. Odaberite konta. Sljedeći put ponuđena su ista.
5. Provjerite knjiženje i pritisnite **Proknjiži plaću**.

![Plaća iz COP-a](slike/placa-cop.webp)

Aldo odbija datoteku druge ustanove i obračun u kojem se zbrojevi ne slažu. Isti obračun ne može se proknjižiti dvaput. Za ispravak stornirajte temeljnicu i učitajte datoteke ponovno.

> Bolovanje koje vraća HZZO nije rashod ustanove. Za taj element odaberite konto potraživanja.

Rekapitulacije se spremaju uz temeljnicu. JOPPD sadrži osobne podatke radnika, pa ga Aldo samo pročita i ne sprema. Nakon knjiženja [rasporedite rashod](proracun.md#raspored-knjiženja) na izvore i aktivnosti.

## Isplatne liste

Na proknjiženom obračunu pritisnite **Isplatne liste**. Ispišite ih ili spremite kao PDF i dajte radnicima.

## JOPPD

![JOPPD za plaću](slike/joppd.webp)

1. Na proknjiženom obračunu pritisnite **JOPPD**.
2. Provjerite osobe i iznose. Pod **Značenje oznaka** piše što znači svaka oznaka na izvješću.
3. Preuzmite **XML za ePoreznu** i učitajte ga u ePoreznu.

Sve plaće, dobit i honorari isplaćeni isti dan idu u jedno izvješće, a oznaka izvješća ovisi o datumu isplate. Zato datum isplate provjerite prije knjiženja.

Izvješća koja se predaju od 1. veljače 2027. idu na novom obrascu, i kad su za ranije mjesece. Aldo ga odabere sam. Na njemu su i osnovna plaća, prekovremeni sati i bolovanje.

## Dobit i honorari

Na ekranu **Dobit i honorari** isplaćujete dobit i predujam dobiti vlasnicima te ugovore o djelu, autorske honorare, naknade za nadzorni odbor ili skupštinu i [napojnice](#napojnice). Primatelj ne mora biti zaposlen. Dovoljno je da je na popisu [Osobe](kadrovska.md#osobe), s OIB-om, IBAN-om i šifrom općine prebivališta.

1. Pritisnite **Nova isplata** i odaberite vrstu.
2. Upišite odluku ili ugovor na kojem se isplata temelji i datume.
3. Pod **Iznosi su** odaberite upisujete li bruto ili neto.
4. Odaberite osobu i upišite iznos. Za više osoba pritisnite **Dodaj primatelja**. Kod dobiti možete upisati ukupan iznos i udjele, pa Aldo podijeli iznos.
5. Za honorare i naknade upišite nižu stopu poreza iz prebivališta primatelja i mirovinski stup. Aldo ih zapamti za sljedeću isplatu.
6. Pritisnite **Spremi nacrt**, provjerite izračun i upozorenja, pa pritisnite **Proknjiži isplatu**.
7. Kliknite na ime primatelja za podatke naloga i barkod za plaćanje, a zatim pritisnite **JOPPD**.

![Isplata predujma dobiti](slike/isplata.webp)

> Dobit prvo mora biti na kontu zadržane dobiti. Aldo upozori ako je na njemu manje nego što isplaćujete, ali ne provjerava odluku članova društva.

Aldo pripremi JOPPD, a predajete ga vi u ePoreznoj na dan isplate ili idući radni dan. Isplata u banci također je vaša. Proknjiženu isplatu ispravljate storniranjem njezine temeljnice na ekranu **Temeljnice**.

## Napojnice

Napojnice koje ste [upisali uz račune](fakturiranje.md#napojnica) isplaćujete radnicima na ekranu **Dobit i honorari**.

1. Pritisnite **Nova isplata** i odaberite **Napojnice**. Aldo upiše iznos koji još nije isplaćen i podijeli ga jednako svim zaposlenima.
2. Za drukčiju podjelu uklonite osobe ili upišite sate ili udjele u polje **Udio ili sati**. Iznose možete upisati i sami. Kako se napojnica dijeli, određujete vi, internim aktom.
3. Odaberite isplaćujete li na račun ili u gotovini.
4. Ako je osoba ove godine primila napojnice i kod drugog poslodavca, iznos iz njezine pisane izjave upišite u polje **Primljeno kod drugih**.
5. Pritisnite **Spremi nacrt**, provjerite izračun i upozorenja, pa pritisnite **Proknjiži isplatu**.

![Podjela napojnica po satima](slike/napojnice.webp)

Bez poreza se isplaćuje do 3.600 EUR po osobi godišnje, kod svih isplatitelja zajedno, i samo napojnica prijavljena uz fiskalizirani račun. Na razliku Aldo obračuna 20 % poreza, bez doprinosa. Taj dio smije ići samo na račun u banci.

JOPPD za napojnice predaje se do 15. u idućem mjesecu, a do tada treba platiti i porez. Ako istog dana isplatite i plaću, sve ide u jedno izvješće, u roku za plaću. Napojnice iz prosinca najjednostavnije je isplatiti 31. 12. ili prijaviti do kraja godine.

Vlasniku društva koji u njemu ne radi napojnica se ne isplaćuje.

## Ispravak proknjižene plaće

1. Na ekranu **Temeljnice** stornirajte temeljnicu plaće.
2. Pripremite novi obračun za isti mjesec i proknjižite ga.
3. Ako je JOPPD već predan, ispravite ga u ePoreznoj.

## Tko vidi plaće

Iznose vide samo osobe s modulom **Plaće i isplate**. Agent radnike i druge primatelje vidi po evidencijskom broju, bez imena, OIB-a i IBAN-a, a JOPPD ne vidi.

## Što Aldo još ne radi

Isplate nerezidentima, izuzimanja, primitke u naravi, najam, umjetnička djela s izdatkom od 55 %, bolovanje na teret HZZO-a, staž s povećanim trajanjem, zaposlene umirovljenike, plaću u više dijelova i plaće iznad najviše osnovice obračunajte zasebno.
