# Prvi koraci

Aldo vodi knjige za više klijenata odjednom. Svaki klijent ima svoje odvojene knjige, a vi vidite samo klijente i module za koje imate pravo.

> Aldo je zasad probna verzija. Za učenje služi [testna tvrtka](korisnici.md#testna-tvrtka) koja dolazi s njim.

## Prijava

1. Otvorite adresu koju vam je dao administrator.
2. Upišite **Korisničko ime** i **Lozinka**, pa pritisnite **Prijavi se**.

Ako ste zaboravili lozinku, novu vam postavlja administrator na ekranu **Korisnici**.

Tko prvi otvori instalirani Aldo odmah izrađuje račun prvog administratora. Kad se Aldo pokreće iz koda, poveznica za to ispiše se u prozoru u kojem se pokrenuo.

## Kako je složen ekran

![Izbornik lijevo, klijent gore desno i sadržaj u sredini](slike/izbornik.webp)

- Gore desno je klijent čije su knjige otvorene. Kliknite na naziv i upišite dio naziva ili OIB-a da prijeđete na drugog. Aldo ostaje na istom ekranu, ako ga i drugi klijent ima.
- Kad klijenta otvorite s popisa **Svi klijenti**, prvi se ekran razlikuje po vrsti: tvrtki je to **Glavna knjiga**, proračunskom korisniku **Izvršenje plana**, a pojedincu **Kapitalni dobici**.
- Lijevo je izbornik. Gore su **Provjera**, **Dokumenti**, **Povijest** i **Administracija**, a ispod crte moduli. Prijeđite mišem preko modula da vidite njegove ekrane. Klik na modul otvara prvi.
- Broj uz Provjeru kaže koliko prijedloga čeka vašu odluku.
- Dolje lijevo su svijetli i tamni izgled, hrvatski i engleski, prečaci, vaša slika i **Odjava**.

Izbornik se skriva i vraća gumbom s tri crte iznad njega. Na mobitelu je taj gumb uz logotip.

## Novosti i rokovi

Iznad sadržaja, u visini gumba izbornika, stoji traka s onim što je kod otvorenog klijenta važno. Hitno je prvo i ima narančastu sličicu. Klik vodi na ekran na kojem se to rješava. Što ne stane u red, otvara strelica ili broj na kraju trake.

- **PDV:** deset dana prije roka i kad rok prođe, a prijava u Aldu nije zaključena. Rok ovisi o tome predaje li klijent PDV mjesečno ili tromjesečno.
- **JOPPD:** od tri dana prije isplate proknjižene plaće do prvog radnog dana nakon nje. Aldo ne zna jeste li ga predali, pa poslije toga više ne podsjeća. Prestaje i kad ga u [kalendaru](#kalendar-obveza) označite kao obavljenog.
- **Računi:** kupci koji kasne, vaše dospjele obveze, eRačun koji je kupac odbio i računi koji nisu prošli slanje.
- **Ostalo:** prijedlozi koji čekaju vašu odluku, pitanja o dokumentima, certifikat za fiskalizaciju koji uskoro istječe i nova verzija Alda.

Križić sklanja stavku samo vama, u pregledniku u kojem radite. Vraća se kad takvih stvari bude više nego kad ste je sklonili, a sami je vraćate s **Vrati sklonjeno** u popisu na kraju trake.

## Gdje ste i kako natrag

Pri vrhu, desno od logotipa, piše gdje se nalazite, na primjer Financijsko / Glavna knjiga / Temeljnica 12/2026. Kliknite na bilo koji dio da otvorite taj ekran. Na mobitelu je putanja ispod logotipa.

Strelica ispred putanje vraća na prethodni ekran. Kad mišem stanete na nju, piše kamo vodi. Ekran vas dočeka kako ste ga ostavili: s istim traženjem, filtrima i razdobljem i na istom mjestu u popisu. Isto rade gumb za natrag u pregledniku i tipke `Alt` i strelica lijevo.

- Nakon spremanja novog računa ili naloga strelica vodi na popis, a ne na već ispunjen obrazac.
- Kad ekran otvorite iz izbornika, počinje ispočetka.
- Ono što ste upisali u obrazac, a niste spremili, ne čuva se kad odete s ekrana.

## Alati uz desni rub

Uz desni rub stoje ikone alata. Prijeđite mišem preko njih da vidite nazive. Alat se otvara preko ekrana, pa ono što ste počeli upisivati ostaje. Zatvarate ga tipkom `Esc` ili ponovnim klikom na ikonu.

- **Kontni plan:** tražite po broju ili nazivu. Strelicama birate redak, a klik, `Tab` ili `Enter` kopira broj konta.
- **Partneri:** OIB, adresa i IBAN kupca ili dobavljača. Strelicama i tipkom `Tab` prvo otvorite partnera, a zatim kopirate podatak, kao i klikom.
- **Kalendar:** [zakonski rokovi](#kalendar-obveza) otvorenog klijenta i vaši podsjetnici.
- **Kalkulator:** računa izraze, na primjer `(1.200 + 35,50) * 3`, i odmah pokazuje iznos s PDV-om i bez njega.
- **Upute:** otvara poglavlje o ekranu na kojem ste.

Na mobitelu su iste ikone na dnu izbornika.

## Kalendar obveza

**Kalendar** uz desni rub unaprijed je popunjen rokovima za predaju i plaćanje. Broj ili narančasta točka na danu znači da nešto dospijeva, prsten je vaš podsjetnik, a siva točka da je sve obavljeno. Ispod mjeseca je popis onoga što slijedi. Klik na dan pokazuje njegove obveze s izvorom, a klik na obvezu otvara ekran na kojem se rješava.

- Vidite samo rokove koji vrijede za otvorenog klijenta: prema vrsti klijenta, sustavu PDV-a, proknjiženim plaćama i uključenim modulima.
- Zupčanik otvara **Obveze klijenta**. Ondje birate plaća li klijent porez na dobit ili na dohodak te uključujete ono što nemaju svi, na primjer **Turistička članarina** ili **Članarina HGK**.
- Kvačica označava da je obveza obavljena, i to vide svi koji rade s tim klijentom. Time se ništa ne predaje. Zaključen PDV označen je sam.
- Kad propis rok s neradnog dana pomiče na prvi radni, pomaknut je i u kalendaru. Gdje to nije potvrđeno, ostaje propisani dan.
- Vlastiti podsjetnik dodajete tako da odaberete dan i upišete ga u **Novi podsjetnik**.

Kalendar računa s poslovnom godinom od siječnja do prosinca. Rokovi iz ugovora i rješenja, paušalni obrt te naknada za šume nisu u njemu, pa za njih upišite podsjetnik.

## Gumbi sa sličicom

Većina gumba ima samo sličicu. Zadržite miša na njoj i pokazat će se naziv. Ispisan naziv imaju spremanje i ono što se ne može vratiti, na primjer knjiženje, odobravanje i brisanje. Narančasti gumb je glavna radnja na ekranu. Najčešće su:

| Sličica | Što radi |
| --- | --- |
| Plus | Dodaje novo: račun, temeljnicu, klijenta, partnera ili stavku |
| Zupčanik | Otvara izmjenu ili postavke |
| Pisač | Otvara pregled za ispis i PDF |
| Strelica unatrag | Stornira, poništava ili ispravlja |
| Olovka | Otvara ispravak ili izmjenu |
| Strelica prema dolje | Prikazuje još redova. S ladicom ispod sebe preuzima datoteku |
| Križić | Uklanja, zatvara ili odustaje |

## Razdoblje

Na većini ekrana gore biračem birate razdoblje: **Ovaj mjesec**, tekuću ili prošlu godinu, **Od početka**, ili točne datume u poljima **Od** i **Do**. Odabrano razdoblje vrijedi i kad prijeđete na drugi ekran istog klijenta.

Knjige se ne zatvaraju i ne otvaraju svake godine. Početno stanje svakog razdoblja Aldo sam izračuna iz ranijih knjiženja.

## Upis iznosa i datuma

- Iznos se piše kao `1.234,56`. Točke za tisućice možete izostaviti.
- Datum se piše kao `05.01.2026`, na svakom računalu i u oba jezika. Dovoljno je upisati znamenke, `05012026`, a točke Aldo doda sam. Sličica kalendara u polju otvara kalendar.
- Kad obrazac nije potpun, sva polja koja treba popuniti ili ispraviti postanu blago crvena. Boja nestane čim je polje ispravno.
- U poljima za odabir, kao što su konto ili partner, upišite dio broja ili naziva pa odaberite s popisa.

## Prijedlozi dok tipkate

- Gdje se bira s popisa, na primjer konto, partner, osoba ili artikl, ne morate prvo otvoriti popis. Dođite na polje tipkom Tab i počnite tipkati broj, naziv ili OIB.
- U poljima za slobodan tekst, na primjer opis, svrha ili ime na uplatnici, Aldo nudi ono što je kod istog klijenta već upisano.
- Strelicama se označava redak. `Enter` ga uzima, `Tab` ga uzima i prelazi na sljedeće polje, a `Esc` zatvara popis. Strelica dolje u praznom polju pokazuje sve prijedloge.
- Prijedlog ne morate uzeti. Ostaje ono što ste upisali.
- Vidite samo prijedloge iz modula koji su vam uključeni.

## Prečaci na tipkovnici

Pritisnite `G`, pustite ga, pa pritisnite slovo ekrana. Slovo piše uz naziv u izborniku kad preko njega prijeđete mišem.

| Tipke | Što otvaraju |
| --- | --- |
| `G` pa `P` | Provjera |
| `G` pa `W` | Povijest |
| `G` pa `D` | Dokumenti |
| `G` pa `R` | Izdani računi |
| `G` pa `F` | Novi račun |
| `G` pa `U` | Ulazni računi |
| `G` pa `I` | Izvodi |
| `G` pa `B` | Bruto bilanca |
| `G` pa `A` | Drugi klijent |
| `Alt` i `←` | Natrag |
| `/` | Traženje na ekranu |
| `?` | Popis svih prečaca |

Dok pišete u polje, prečaci miruju. `Esc` izlazi iz polja za upis.

## Redoslijed u popisima

Kliknite na naslov stupca, na primjer **Datum**, **Dospijeće** ili **Ukupno**. Prvi klik slaže popis uzlazno, sljedeći silazno, a strelica pokazuje što je odabrano. Na mobitelu ti naslovi stoje iznad popisa. Ispis prati odabrani redoslijed.

Kartice sa saldom mogu se okrenuti samo po datumu. Uz svako knjiženje i dalje piše saldo nakon njega, a početno stanje tada je na dnu.

## Ispis i PDF

Gumb **Ispiši** otvara pregled onoga što će izaći na papir. Odatle dokument možete ispisati ili odabrati **Preuzmi PDF**. Gdje postoji službeni obrazac, uz njega se može preuzeti i **XML za ePoreznu**.

Računi, platne liste i službeni obrasci uvijek se ispisuju na hrvatskom, i kad je Aldo na engleskom.

## Pravila koja vrijede svugdje

- **Proknjiženo** se više ne mijenja i ne briše. Pogreška se ispravlja stornom, pa ostaju zapisane i pogreška i ispravak.
- Svaku temeljnicu odobrava osoba. Agent je može samo pripremiti.
- U zaključeno razdoblje ne može se knjižiti.
- Tko ima pravo **Pregled** vidi knjige, ali nema gumbe za knjiženje.

## Vaša slika

Kliknite na svoje ime dolje lijevo. Odaberite jedan od gotovih crteža ili pritisnite **Učitaj svoju sliku**.
