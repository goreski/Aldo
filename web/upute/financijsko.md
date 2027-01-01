# Financijsko

Ovdje je glavna knjiga: temeljnice, salda konta, godišnji izvještaji i zaključak godine.

## Bruto bilanca

![Bruto bilanca](slike/bruto-bilanca.webp)

**Bruto bilanca** pokazuje sva konta s prometom i saldom u odabranom razdoblju. Pozitivan saldo je dugovni, a negativan potražni. Klik na konto otvara njegovu karticu.

**Kartica konta** pokazuje svako knjiženje na jednom kontu i saldo nakon njega. Konto birate gore, a razdoblje kao i drugdje.

## Glavna knjiga

**Glavna knjiga** ima dva prikaza:

- **Po datumu:** sva knjiženja, najnovije gore. Klik na naslov stupca **Datum** okreće redoslijed. Uz svaku temeljnicu vide se njezina konta i iznosi.
- **Po kontima:** kartice svih konta jedna ispod druge, isto od najnovijeg, s početnim stanjem, saldom i zbrojem prometa.

Klik na broj otvara temeljnicu, a klik na konto njegovu karticu. Za dio knjige upišite početak konta, na primjer 4 za troškove.

Novo knjiženje upisujete na istom ekranu:

1. Pritisnite **Novo knjiženje**. Unos se otvara iznad popisa, a kad je najstarije gore, ispod njega.
2. Upišite datum dokumenta i datum knjiženja, broj isprave, opis i stavke, kao kod nove temeljnice.
3. Pritisnite **Proknjiži**. Knjiženje se odmah pojavi u popisu, označeno drugom bojom, a unos ostaje otvoren za sljedeće. **Pokaži u popisu** vodi do njega.

Ispis i PDF prate odabrani prikaz i sadrže ono što je prikazano, ali uvijek od najstarijeg prema najnovijem. U velikim knjigama prvo pritisnite **Prikaži još**.

## Nova temeljnica

Većina temeljnica nastaje sama, iz računa, izvoda, plaća i drugih modula. Ručno upisujete samo ono što nijedan modul ne radi.

![Upis nove temeljnice](slike/nova-temeljnica.webp)

1. Otvorite **Financijsko**, pa **Temeljnice**, i pritisnite **Nova temeljnica**.
2. Upišite **Datum dokumenta**, **Datum knjiženja**, **Broj isprave** i **Opis**.
3. U svakom redu odaberite konto i upišite iznos na jednoj strani, **Duguje** ili **Potražuje**. Novi red pojavi se sam.
4. Zadnji red možete ispuniti gumbom **Upiši razliku**.
5. Pritisnite **Proknjiži**. Gumb radi tek kad su duguje i potražuje jednaki.

### Datum dokumenta i datum knjiženja

- **Datum dokumenta** je onaj koji piše na računu, odluci ili ugovoru. Smije biti i iz zaključenog razdoblja.
- **Datum knjiženja** određuje u koje razdoblje temeljnica ulazi. Po njemu idu broj temeljnice, glavna knjiga, kartice i svi izvještaji.

Datum knjiženja prati datum dokumenta dok ga sami ne promijenite. Kod računa Aldo oba datuma uzima s računa, a storno zadržava datum dokumenta izvorne temeljnice.

Temeljnice upisane dok je Aldo imao samo jedan datum zadržale su ga kao datum knjiženja, a datum dokumenta im je prazan. Iznimka su računi, jer je njihov datum već bio zapisan.

### Kupci i dobavljači u temeljnici

Kad odaberete konto kupca ili dobavljača, ispod tog reda otvore se polja za partnera i račun. Isto vrijedi za **Novo knjiženje** u glavnoj knjizi.

1. Odaberite **Partner**. Novog dodajete gumbom plus.
2. U polje **Broj računa** upišite broj ili odaberite jedan od otvorenih računa. Ako iznos još niste upisali, Aldo upiše cijeli otvoreni iznos na stranu koja račun zatvara.
3. Za račun koji još nije u knjigama upišite i **Datum računa** i **Dospijeće**.

Takvo knjiženje vidi se u [otvorenim stavkama](partneri.md#otvorene-stavke) i na kartici partnera. Koristite ga za početna stanja, prijeboje i ispravke. Račune i dalje upisujte na ekranima **Ulazni računi** i **Izdani računi**, jer ručna temeljnica ne ulazi u popis računa ni u knjigu računa za PDV.

> Koja su konta kupaca i dobavljača, Aldo zna iz [podataka tvrtke](novi-klijent.md#2-podaci-tvrtke). Polja se pojave na svim kontima iz iste skupine, na primjer na svima koja počinju s 12 i 22.

## Dokumenti uz temeljnicu

Uz svaku temeljnicu možete spremiti dokument na kojem se temelji, na primjer odluku, ugovor ili zapisnik. Dokument može biti PDF, slika ili bilo koja druga datoteka do 64 MB.

![Temeljnica s priloženom odlukom](slike/dokumenti-temeljnice.webp)

- **Kod nove temeljnice:** prije knjiženja pritisnite spajalicu, **Priloži dokument**, i odaberite jednu ili više datoteka.
- **Kod proknjižene temeljnice:** otvorite je klikom na broj i pritisnite istu spajalicu. Ako je dokument već u Aldu, pritisnite mapu, **Odaberi spremljeni dokument**.

### Kad dokument prilaže Claude

Isto može i Claude ili drugi spojeni agent, i uz novu i uz već proknjiženu temeljnicu. Vi to odobrite na ekranu **Provjera**.

- **U Claude Desktopu:** datoteku stavite u mapu koju ste odabrali u proširenju i napišite, na primjer: „Priloži odluku o isplati dobiti uz temeljnicu 123/2026.” Datoteku koju samo povučete u razgovor Claude može pročitati, ali je ne može spremiti u Aldo.
- **U [razgovoru u Aldu](razgovor.md):** dokument priložite spajalicom u samom razgovoru.

### Pregled i ispravak

Klik na naziv otvara dokument sa strane. Temeljnice koje imaju dokument u popisu su označene spajalicom.

Dokument ne mijenja knjiženje, pa ga možete dodati i nakon zaključenja razdoblja. Križić ga miče s temeljnice, ali on ostaje na ekranu **Dokumenti**. Kad temeljnicu ispravite, dokumenti prelaze i na ispravnu.

Datoteke su u mapi klijenta, u podmapi `dokumenti`. Kako napraviti [sigurnosnu kopiju](odrzavanje.md#sigurnosna-kopija) piše u poglavlju Održavanje i sigurnost.

## Ispravak temeljnice

Proknjižena temeljnica ne briše se, ali je možete ispraviti u jednom koraku. Svaki put sami birate kako.

![Odabir načina ispravka temeljnice](slike/ispravak-temeljnice.webp)

1. Na ekranu **Temeljnice** pritisnite olovku, **Ispravi**, na kraju reda. Isti je gumb i u otvorenoj temeljnici.
2. Odaberite **Način ispravka**.
3. Promijenite što je pogrešno i upišite **Razlog ispravka**.
4. Pritisnite **Spremi iznose** ili **Proknjiži ispravak**.

### Samo iznosi

Uz **Samo ispravi iznose** temeljnica zadržava svoj broj, a mijenjaju se samo iznosi. U otvorenoj temeljnici zauvijek ostaje zapisano koliki su bili, tko ih je ispravio, kada i zašto. U popisu uz nju piše **Iznosi su ispravljeni**.

To je moguće samo za temeljnice iz tekuće godine, dok im razdoblje nije zaključeno. Ne može se ni kad su iznosi već u zaključenoj prijavi PDV-a ili kad je temeljnica povezana s proknjiženim izvodom. Aldo tada napiše razlog i ostavi samo storno.

### Storno i nova temeljnica

Uz **Storno i nova temeljnica** možete promijeniti i datume, opis, konto ili partnera. Aldo stornira staru temeljnicu i proknjiži ispravnu, a obje ostaju zapisane. Storno dobiva datum stare temeljnice. Ako je njezino razdoblje zaključeno, storno i ispravak idu na datum koji odaberete u otvorenom razdoblju.

Kod proračunskog korisnika ispravljene stavke ponovno rasporedite na izvore i aktivnosti, koji god način odaberete.

> Olovke nema na temeljnici koja je nastala na drugom ekranu. Kad je otvorite, piše gdje se ispravlja. Račun kupcu ispravlja se novim računom, a izvod, blagajnički nalog i robni dokument poništavaju se na svom ekranu. Plaću, amortizaciju, putni nalog i račun dobavljača prvo stornirajte ovdje.

## Storno

Kad temeljnicu treba samo poništiti:

![Otvorena temeljnica sa stornom](slike/storno.webp)

1. Na ekranu **Temeljnice** kliknite na njezin broj.
2. Pritisnite strelicu, **Storniraj**.
3. Upišite **Razlog** i pritisnite **Proknjiži storno**.

Ako je razdoblje zaključeno, storno ide s datumom u otvorenom razdoblju.

## Bilanca i račun dobiti i gubitka

Ekrani **Bilanca** i **Račun dobiti i gubitka** slažu godišnje izvještaje iz glavne knjige, uz prošlu godinu za usporedbu. Za predaju Fini Aldo iznose sam upisuje u njezin [obrazac GFI-POD](#obrazac-gfi-pod). Bilješke, odluke i dokumenti svake godine su na ekranu [RGFI](#rgfi).

Aldo konta raspoređuje prema uobičajenom kontnom planu za poduzetnike. Ako klijent neki konto koristi drukčije:

1. Pritisnite zupčanik, **Raspored konta**.
2. Upišite početak konta i odaberite poziciju.
3. Pritisnite **Spremi**.

Ako neki konto nema poziciju, Aldo to javi iznad izvještaja. Izvještaj prije predaje treba pregledati računovođa.

## Porez na dobit

![Prijava poreza na dobit](slike/porez-na-dobit.webp)

1. Otvorite **Porez na dobit** i odaberite godinu.
2. Pritisnite **Uredi prijavu**.
3. Upišite šifru djelatnosti, broj zaposlenih prema satima rada, povećanja, smanjenja i uplaćene predujmove.
4. Pod **Iznosi iz knjiga** možete odrediti da dio prometa konta sam ide u redak, na primjer 50 posto reprezentacije.
5. Upišite gubitke iz ranijih godina i darovanja, ako ih ima, pa pritisnite **Spremi**.
6. Pregledajte retke, a zatim preuzmite **XML za ePoreznu** ili ispišite obrazac.

Prihodi, rashodi i nepriznata amortizacija dolaze iz knjiga, pa ih ne prepisujete.

## RGFI

![Godina RGFI-ja s dokumentima i onim što treba riješiti](slike/rgfi.webp)

**RGFI** čuva godišnje financijske izvještaje po godinama: dokumente, bilješke, odluke i zapis kad je što predano Fini. Klik na godinu otvara njezine dokumente.

1. Otvorite godinu i pritisnite **Uredi bilješke i odluke**.
2. Dopunite podatke o društvu i pregledajte tekstove koje je predložio Aldo.
3. Na svako pitanje odgovorite tekstom ili označite **Toga nema**. Aldo to nikad ne označi umjesto vas, a uz pitanje pokaže ako u knjigama ima iznosa koji na to upućuje.
4. Rasporedite dobit ili odredite pokriće gubitka, upišite datum odluka i pritisnite **Spremi**.
5. Kad popis **Prije predaje treba riješiti** nestane, pritisnite **Spremi gotove dokumente**. Dokumenti se zatim mogu potpisati.
6. Popunite [obrazac GFI-POD](#obrazac-gfi-pod), pritisnite **Preuzmi sve za predaju (ZIP)** i predajte izvještaje kroz e-RGFI ili u poslovnici Fine.
7. Pritisnite **Upiši predaju**. Time se i rok u kalendaru označi obavljenim. Potvrdu Fine priložite uz godinu, kao vrstu dokumenta Potvrda o predaji.

- **Što Aldo popuni:** bilancu, račun dobiti i gubitka, kategoriju poduzetnika, tablicu dugotrajne imovine, prosječan broj radnika iz proknjiženih plaća i iznose u odlukama.
- **Što upisujete vi:** matični broj, opis djelatnosti, odgovore na pitanja u bilješkama, raspodjelu dobiti i datume.
- **Rokovi:** za statistiku je rok 30. travnja, a za javnu objavu 30. lipnja.
- **Srednji i veliki poduzetnici:** izvještaj o novčanim tokovima, izvještaj o promjenama kapitala, godišnji izvještaj uprave i revizorski izvještaj Aldo ne slaže, nego ih priložite.
- **Ranije godine:** pritisnite **Dodaj raniju godinu**, priložite dokumente i upišite datum predaje.

Ako se knjige nakon predaje promijene, Aldo to javi uz predaju. Bilješke prije predaje treba pregledati računovođa.

### Obrazac GFI-POD

Od 2025. godine Aldo popunjava Finin Excel obrazac: bilancu, račun dobiti i gubitka, podatke o društvu i dodatne podatke za statistiku.

1. U godini RGFI-ja pritisnite **Upiši podatke za GFI-POD**.
2. Odaberite djelatnost, položaj u grupi i vlasništvo, upišite domaći kapital i osobu za kontakt.
3. Pregledajte dodatne podatke. Aldo upiše ono što pročita iz konta i dugotrajne imovine, a ostalo dopunite. Kad se vaš iznos razlikuje od knjiga, ispod njega piše koliko je u knjigama.
4. Pritisnite **Spremi** i riješite ono što piše pod **Obrazac još nije potpun**.
5. Odaberite za što se predaje i pritisnite **Preuzmi popunjeni GFI-POD**.
6. Otvorite datoteku u Microsoft Excelu, pritisnite F9 i na listu Kont provjerite da nema pogrešaka. Spremite je u istom obliku, .xls. To traži Fina, a LibreOffice i Google tablice ne prihvaća.
7. Spremljenu datoteku priložite uz godinu kao vrstu dokumenta Obrazac GFI-POD s dodatnim podacima.

Kad Fina objavi noviji obrazac, preuzmite ga s njezine stranice i pritisnite **Popuni noviji obrazac**. Ako mu se promijenio raspored, Aldo ga odbije i ne upisuje iznose na krivo mjesto.

## Kontni plan

Popis konta klijenta po razredima i skupinama. Klik na naziv otvara karticu. Knjiži se samo na konta, a ne na skupine.

Za kraći popis pritisnite **S prometom** i odaberite godinu. Ostaju samo konta na kojima se te godine knjižilo, a kartica se otvara za istu godinu. Konto koji ima samo početno stanje iz ranijih godina nije na popisu.

- **Cijeli plan:** pritisnite **Učitaj kontni plan** i odaberite gotov Aldov plan ili svoju datoteku. Prije spremanja vidite koliko je konta novo i koja već postoje pod drugim nazivom. Postojeća konta i njihova knjiženja ostaju kakva jesu.
- **Pojedina konta:** pritisnite **Dodaj konta** i upišite jedan konto u red ili zalijepite dva stupca iz Excela.

Plan možete učitati i kasnije, kad klijent već ima knjiženja. Dodaju se samo konta kojih nema. Gotov plan nude samo klijenti vrste tvrtka, jer proračunski korisnici imaju propisani računski plan koji se učitava iz datoteke.

## Zaključak godine

![Zaključna knjiženja i zaključavanje razdoblja](slike/zakljucak.webp)

**Prvi dio, zaključna knjiženja,** svodi prihode i rashode na nulu, a razliku prenosi na dobit ili gubitak:

1. Provjerite **Zadnji dan poslovne godine** i brojeve kojima počinju konta prihoda i rashoda.
2. Odaberite **Konto za dobit** i **Konto za gubitak**.
3. Pritisnite **Pripremi prijedlog**, pregledajte ga i pritisnite **Proknjiži**.

**Drugi dio, zaključavanje razdoblja,** sprječava svako daljnje knjiženje do odabranog dana:

1. Odaberite datum u polju **Zaključaj sve do**.
2. Označite da razumijete da se to ne može poništiti.
3. Pritisnite **Zaključaj**.

> Zaključano razdoblje ne može se ponovno otvoriti. Kasniji ispravci idu stornom u otvoreno razdoblje.
