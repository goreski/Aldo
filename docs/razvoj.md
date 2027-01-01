# Kako je Aldo napravljen

Tehnički opis za one koji Aldo postavljaju, mijenjaju ili dopunjuju. Što Aldo jest i kako se uključiti piše u [README-u](../README.md), a kako se u njemu radi u [uputama](../web/upute/README.md).

## Instalacija

| | Osobna verzija | Serverska verzija |
| --- | --- | --- |
| Za koga | jedna osoba, jedno računalo | ured u kojem radi više ljudi |
| Što treba | ništa | računalo koje stalno radi, s Dockerom |
| Kako | preuzme se i otvori: [upute](../namizje/PREUZIMANJE.md) | `./server/postavi.sh`: [upute](../server/POSTAVLJANJE.md) |

Iz jedne u drugu prelazi se sigurnosnom kopijom: na prvom ekranu novog Alda odabere se **Već imam Aldo, vrati iz kopije** i upiše lozinka kopije. Kopija se raspakira i provjeri sa strane, pa tek onda zauzme mjesto praznog ureda (`src/vracanje.ts`). Može je vratiti samo tko ima kod za prvo postavljanje.

### Osobna verzija

Za korisnike postoji običan program za Windows, Mac i Linux, bez Nodea i gita. Preuzima se sa stranice [izdanja](https://github.com/goreski/Aldo/releases/latest), a kako se instalira piše u [namizje/PREUZIMANJE.md](../namizje/PREUZIMANJE.md).

- Kod je u `namizje/`: Electron otvori prozor i u svom procesu pokrene isti server (`src/namizje.ts`). Kad se prozor zatvori, gasi se i server, pa tada ni Claude ne može do Alda.
- Podaci su izvan programa, pa ih nova verzija ni uklanjanje programa ne diraju: `%LOCALAPPDATA%\Aldo` na Windowsima, `~/Library/Application Support/Aldo` na Macu, `~/.config/Aldo` na Linuxu. U istoj su mapi `backup` i `zapis.txt`, s ispisom zadnjeg pokretanja.
- Novu verziju traži pri pokretanju. Na Windowsima i s AppImageom preuzme samo ono što se promijenilo, postavi je i otvori se u njoj, bez pitanja. Kad je mreža spora ili nova izađe dok Aldo radi, postavi je nakon zatvaranja. Uz `.deb` pita, jer instalacija traži lozinku računala, a Mac otvori stranicu s koje se preuzima, jer bez Appleova potpisa program ne smije zamijeniti sam sebe.
- Izrada na svom računalu: `cd namizje && npm ci && npm run izradi`. Instalacija nastaje samo za sustav na kojem se gradi. `npm run proba -- <program>` pokrene je kao novi korisnik, s privremenim podacima.
- `overrides` u `namizje/package.json` drže pakete alata za izradu na verzijama bez poznatih ranjivosti. Kad ih electron-builder sam počne koristiti, treba ih maknuti.

### Serverska verzija

`Dockerfile` slaže Aldo iz koda, a `server/compose.yml` ispred njega stavlja Caddy, koji sam pribavlja i obnavlja certifikat za HTTPS. `server/postavi.sh` pita samo za adresu, a ponovno pokrenut nadograđuje Aldo. Svaku noć to radi `server/nadogradi.sh`, koji vrati staru verziju ako se nova ne pokrene. `node server/proba.ts` sve to isproba od početka, na računalu na kojem Alda još nema.

## Pokretanje iz koda

Treba Node 22.18 ili noviji.

```sh
npm start
```

Pri svakom pokretanju Aldo na grani `main` provjeri ima li nove verzije, povuče je, po potrebi instalira pakete i izgradi sučelje. Nova verzija priprema se u zasebnoj mapi, pa bez interneta, uz lokalne izmjene ili kod greške radi postojeća. Prije nadogradnje baze cijela mapa s podacima kopira se u `backup/podaci-prije-…`, uz mapu s podacima. Stare kopije Aldo ne briše. Verzija iz koje je izgrađeno sučelje piše u podnožju: izdanje je u `package.json`, a zadnji broj raste sa svakom promjenom na grani `main`. Uz nju je commit iz kojeg je izgrađeno, s poveznicom na GitHub i napomenom ako je kod na računalu mijenjan. Klik na verziju otvara ekran **O aplikaciji** u Administraciji: verzija i datum, puni commit, izvornost, licenca, popis otvorenih paketa i kopiranje podataka za podršku. Mapu s podacima, bazu i računalo na njemu vidi samo administrator.

Kad je u `src/izvornost.ts` javni ključ vlasnika, povlače se samo izdanja koja je on potpisao. Kako provjeriti da je kopija jednaka originalu piše u [SECURITY.md](../SECURITY.md).

Aldo pri prvom pokretanju ispiše poveznicu za izradu administratora. Uz njega dodaje i testnu tvrtku s izmišljenim poslovanjem, a i svaka nova tvrtka može se ispuniti podacima za probu.

| Varijabla | Značenje | Bez nje |
| --- | --- | --- |
| `ALDO_PODACI` | mapa s podacima | `podaci` |
| `ALDO_BAZA` | baza podataka PostgreSQL, u obliku `postgres://korisnik:lozinka@server/baza` | ono što je odabrano na ekranu **O aplikaciji**, a inače SQLite u mapi s podacima |
| `ALDO_BAZA_OZNAKA` | početak naziva shema, kad više odvojenih Alda koristi istu bazu | `aldo` |
| `ALDO_KLJUC` | datoteka s ključem za [šifriranje tajni](#šifriranje) | uz mapu s podacima, `podaci.kljuc` |
| `ALDO_ADRESA` | adresa na kojoj sluša | `127.0.0.1`, samo ovo računalo |
| `ALDO_VRATA` | vrata (port) | `4180` |
| `ALDO_AZURIRAJ` | `0` za pokretanje bez provjere nove verzije, `main` za sve s grane `main` i kad nije potpisano | provjerava |
| `ALDO_TESTNA` | `0` da se testna tvrtka ne doda | dodaje je jednom |
| `ALDO_URL` | adresa koju Aldo ispiše pri pokretanju, kad je iza HTTPS-a | adresa na kojoj sluša |
| `ALDO_HTTPS` | `1` kad je Aldo iza HTTPS-a. Bez toga, na adresi 127.0.0.1, odbija zahtjeve s drugim imenom računala | isključeno |

Ako mu se pristupa s drugih računala, Aldo mora biti iza HTTPS-a. Inače lozinke mrežom putuju nezaštićene.

## Proba u pregledniku

Cijeli Aldo može raditi i kao obična web stranica, bez servera: s istim kodom, bazom SQLite i testnom tvrtkom, sve u pregledniku posjetitelja. Posjetitelj je odmah prijavljen, a njegovi podaci ne napuštaju preglednik. Mapa `dist-proba` može se staviti na bilo koji poslužitelj statičnih stranica, na bilo kojoj putanji, i ne traži posebna zaglavlja. Potreban je HTTPS ili `localhost`.

```sh
npm run proba            # izgradi dist-proba
npm run proba:provjeri   # otvori je u Chromeu i usporedi s Aldom u Nodeu
npx vite preview -c proba/vite.config.ts   # otvori je sam
```

`ALDO_PREGLEDNIK` bira preglednik za provjeru: `chrome`, `firefox`, `webkit` ili putanja do programa.

- **Kako radi:** `proba/ulaz.ts` zahtjeve sučelja na `/api` šalje radniku (Web Worker), a `proba/radnik.ts` ih predaje istoj aplikaciji koja radi i na serveru. Kod u `src/` nema nijednu iznimku za probu.
- **Zamjene za Node:** moduli koje server uzima iz Nodea zamjenjuju se pri izgradnji, prema popisu `ZAMJENE` u `proba/vite.config.ts`. Ako nova izmjena u `src/` zatraži modul kojeg nema na popisu, izgradnja stane i kaže kojeg. Dodajte mu zamjenu u `proba/zamjene/`, a ako u pregledniku nema smisla, uputite ga na `nema.ts`.
- **Podaci** su u trajnom spremištu preglednika (OPFS). Ako ga preglednik ne dopušta, na primjer u nekim privatnim prozorima, proba radi dok se stranica ne zatvori i to piše na vrhu. „Počni ispočetka” briše sve i vraća testnu tvrtku.
- **Isključeno** je ono što šalje podatke van ili traži server: e-pošta, fiskalizacija i eRačun, certifikati i potpisi, preuzimanje knjiga iz drugog programa, vraćanje kopije, PostgreSQL te promjena lozinke i drugi korak. Te su rute u `proba/iskljuceno.ts`, a nova ruta koja šalje podatke van mora na taj popis.
- **Ograničenja:** istodobno radi u jednoj kartici, a druga čeka da se prva zatvori. Stranice PDF-a su slike, pa se tekst u njima ne može označiti. Razgovor s modelom nije isproban. Provjera prolazi u Chromeu, Firefoxu i WebKitu, a mobitel i Safari na Appleovu uređaju još nitko nije isprobao.

## Gdje su podaci

Podaci su kod korisnika, u običnim SQLite datotekama:

```
ured.sqlite                          korisnici, popis tvrtki i pristup
tvrtke/primjer-studio-1a2b3c4d/
  knjige.sqlite                      sve godine jedne tvrtke
  dokumenti/                         izvorne isprave
arhiva/                              knjige trajno obrisanih klijenata
```

Uz mapu, a ne u njoj, stoji `podaci.kljuc`, ključ kojim su šifrirane [spremljene tajne](#šifriranje).

S PostgreSQL-om su u bazi tablice ureda (shema `aldo_ured`) i svakog klijenta (`aldo_t_…`), a dokumenti, arhiva i kopije ostaju datoteke u istoj mapi. Kad se uz postojeće podatke zada `ALDO_BAZA`, Aldo ih pri pokretanju sam preseli, sve ili ništa, a stare datoteke premjesti u `sqlite-prije-selidbe-…`. S istom bazom radi samo jedan Aldo.

Bez varijabli se baza bira na ekranu **O aplikaciji**, u oba smjera. Adresa se tada zapiše u `podaci.baza`, uz mapu s podacima, s pravom čitanja samo za vlasnika, i ne ulazi u kopije. `ALDO_BAZA` ima prednost pred njom. Pri povratku na SQLite sheme u PostgreSQL-u ostaju, pod nazivom `prije_…`. U Dockeru se baza bira naredbom `server/postavi.sh --baza`, a na ekranu se samo vidi.

Datoteke otvara samo Aldo na računalu na kojem su i podaci. Mapa mora biti na lokalnom disku:
mrežni disk, Dropbox i slično mogu oštetiti bazu.
Dok Aldo radi, datoteke se ne kopiraju ručno, nego gumbom na ekranu **O aplikaciji**.

- **Sigurnosna kopija** (`napraviKopiju` u sloju za pohranu) je jedan ZIP cijele mape, u `backup/aldo-kopija-….zip.age`. Svaka se baza prenosi cjelovito i provjeri. Baze su u kopiji uvijek SQLite datoteke, pa se ista kopija može vratiti i na SQLite i na PostgreSQL. Vraća se na prvom ekranu novog Alda. Zaključana je lozinkom koja se zadaje pri izradi, a nešifrirane kopije iz starijih verzija i dalje se mogu vratiti.
- **Izvoz** (`src/izvoz.ts`) je ZIP jednog klijenta: `pregled.xlsx`, sve tablice u JSON-u i dokumenti. Nema razgovora ni ključeva i ne može se učitati natrag.
- Oboje traži administratora i njegovu lozinku, a agentima nije dostupno. Datoteka se preuzima poveznicom koja vrijedi 10 minuta i samo toj osobi (`src/server/preuzimanja.ts`).

## Šifriranje

Aldo neke tajne mora poslati u izvornom obliku, pa ne može čuvati samo njihov sažetak. To su ključ certifikata za fiskalizaciju, pristup posredniku, lozinka e-pošte, ključ pružatelja modela, certifikati za potpis i tajna drugog koraka prijave. U bazi ureda šifrirane su AES-om (256-GCM), svaka vezana uz svoj redak (`src/tajne.ts`).

- **Ključ** nastaje sam uz prvu tajnu i stoji u datoteci `podaci.kljuc`, uz mapu s podacima. `ALDO_KLJUC` je premješta drugamo, na primjer na drugi disk.
- **Od čega štiti:** tko dođe samo do baze, njezina ispisa ili kopije mape s podacima, tajne ne može pročitati. Tko na istom računalu čita i bazu i ključ, može. Knjige i dokumenti na disku nisu šifrirani, pa za ukradeno računalo treba šifriranje cijelog diska (BitLocker, FileVault, LUKS).
- **Izgubljen ključ:** Aldo radi i dalje, ali certifikate i lozinke treba upisati ponovno, a za drugi korak vrijede samo rezervni kodovi. Ako se datoteka vrati prije toga, sve radi kao prije.
- **Nova tajna** dodaje se u popis `TAJNE` u `src/sqlite/ured.ts`. Pri otvaranju se šifrira sve što je u izvornom obliku.
- **Sigurnosna kopija** cijela je u otvorenom obliku [age](https://age-encryption.org/v1) (`src/lozinkaKopije.ts`) i u njoj je i ključ. Otvara se i bez Alda: `age -d -o kopija.zip aldo-kopija-….zip.age`. Pri vraćanju tajne dobiju ključ novog računala.
- **Što ostaje nešifrirano:** sigurnosne kopije iz starijih verzija, kopije `podaci-prije-…` i mapa `sqlite-prije-selidbe-…` nastale prije ove verzije ili pri prelasku na nju. Aldo ih ne briše.

## Neprekinute knjige

Tvrtka ima jedan niz knjiženja kroz sve godine. Nova se godina ne otvara, a stanja se ne prenose:
početni saldo svakog razdoblja računa se iz ranijih knjiženja. Godina je samo raspon datuma u izvještaju.

Zakon o računovodstvu (NN 85/24, čl. 11. do 14.) i dalje traži popis imovine i obveza, zaključenje knjiga
najkasnije četiri mjeseca nakon poslovne godine i slijedne oznake. Zato ostaju zaključna knjiženja,
zaključavanje po datumu i broj temeljnice koji svake godine kreće od 1.

## Pravila koja provodi baza

- Duguje i potražuje moraju biti jednaki, a temeljnica se upisuje cijela ili nikako.
- Proknjiženo se ne mijenja, ne briše i ne dopunjuje. Ispravak je storno koji točno poništava izvornik.
- Ispravak ručne temeljnice u istom potezu knjiži ispravnu i stornira pogrešnu, ili ne radi ništa. Temeljnica nastala na drugom ekranu ispravlja se ondje.
- Svaku temeljnicu odobrava osoba. Agent je može samo predložiti.
- Povijest pamti svako čitanje i svaki prijedlog agenta te odluku osobe o njemu. Zapisi se ne mogu mijenjati ni brisati.
- Brojevi temeljnica teku bez rupa, po tvrtki i godini.
- Glavna knjiga pokazuje sva knjiženja po datumu ili po kontima sa saldom, a novo se upisuje na istom ekranu. Svako knjiženje vodi na svoju temeljnicu.
- Zaključeno razdoblje ne prima knjiženja.

Vlasnik datoteke može drugim alatom ukloniti ta pravila i izmijeniti zapise. `provjeri` otkriva oštećenje i
neravnotežu, ali ne i pažljivo izvedenu izmjenu.

## Sloj za pohranu

Ostatak programa zna samo za sučelja `Knjige` (`src/knjige.ts`) i `Ured` (`src/ured.ts`).
Izvedba je u `src/sqlite/`, a gdje su tablice određuje `Pohrana` (`src/sqlite/pohrana.ts`): SQLite datoteke ili PostgreSQL 16 i noviji (`src/postgres/`).

Upiti i migracije pišu se jednom, za SQLite. Za PostgreSQL ih prevodi `src/postgres/prijevod.ts`, a funkcije koje nema dodaje `funkcije.sql`. Zato u upitima:

- u `group by` idu svi stupci koji se čitaju izvan zbroja, a uz `on conflict … do update` i stupci ključa
- uvjet je usporedba, na primjer `izostavljen = 0`, a ne sam broj
- broj iz JSON-a traži se s `cast(json_extract(…) as integer)`
- nema `insert or replace`, `update or ignore` ni `last_insert_rowid`

Svi testovi moraju proći na obje baze. Na PostgreSQL-u se pokreću s `ALDO_TEST_BAZA=postgres://… npm test`, a GitHub pokreće oboje.
Zaključna knjiženja (`src/zakljucak.ts`) ne ovise o bazi.

## Server i sučelje

Sve što se u Aldu može napraviti popisano je kao radnja u `src/server/radnje.ts`: ulaz, potrebno pravo i izvedba.
Sučelje (`web/`) i MCP zovu iste radnje, pa agent nema svoj put do podataka.

Iznosi su u kodu i u bazi cijeli brojevi centi.

## Kontni plan

Gotov kontni plan za poduzetnike je u `src/planovi/poduzetnici.txt`: broj, naziv i, gdje treba, pozicija u izvještajima nakon znaka `@`. Drugi se plan dodaje kao nova datoteka i redak u `GOTOVI_PLANOVI` (`src/kontniPlan.ts`).

- Nazivi i razrada su Aldovi. Razredi i skupine prate raspored uobičajen u Hrvatskoj, na kojem počiva i `UOBICAJENI` u `src/izvjestaji.ts`.
- Objavljeni računski planovi mogu biti zaštićeni autorskim pravom, pa se **ne dodaju u repozitorij**. Korisnik svoj primjerak učitava iz datoteke na ekranu Kontni plan.
- Učitavanje dodaje samo ono čega nema. Naziv, knjiženja i mjesto u izvještajima postojećih konta ne mijenjaju se.
- Uobičajena konta za račune, PDV, plaće, putne naloge, robu, imovinu i zaključak su u `src/zadanaKonta.ts`. Nude se samo dok osoba ne spremi svoja, i samo kad kod klijenta konto postoji i naziv mu odgovara namjeni.
- Knjiži se na najnižu razinu, a ono iznad nje sprema se u `skupina_konta` samo za prikaz.

## Jezik, izgled i prečaci

Svaki korisnik u dnu izbornika dvama prekidačima bira hrvatski ili engleski te svijetli ili tamni izgled. Dok ne odabere, izgled prati postavku računala. Izbor se pamti uz korisnika.

- Hrvatski tekst u kodu je ključ: `tr("Spremi")` ili ``tr`Ukupno ${n}` ``. Prijevodi su u `web/src/en.ts`. Poruke servera ostaju hrvatske, a prevodi ih sučelje.
- Test `test/jezik.test.ts` pada kad nekom tekstu ili poruci nedostaje prijevod, pa se novi modul ne može dodati samo na jednom jeziku.
- Izdani računi, platne liste, blagajnički listovi i obrasci za Poreznu upravu uvijek su na hrvatskom (`izvorno`). Iznosi se na oba jezika pišu kao 1.234,56.
- Putanja i Natrag: put do ekrana slaže `web/src/Aplikacija.tsx`, a zadnji dio je naslov otvorenog ekrana (`Putanja.tsx`). Filtar ili odabir koji treba preživjeti povratak drži se u `usePamti` umjesto u `useState` (`povratak.ts`). Čuva se samo u memoriji i briše pri odjavi. Nakon spremanja ili brisanja ekran se otvara sa `zamijeni` ili `vratiSeNa`, da Natrag ne vodi na ispunjen obrazac ili obrisan zapis.
- Redoslijed klikom na naslov: `useRedoslijed` i `Stupac` (`web/src/Stupac.tsx`) za popise koji su cijeli učitani. Početni redoslijed je onaj koji šalje poslužitelj i samo se okreće. Glavna knjiga i temeljnice učitavaju se u dijelovima, pa ih slaže poslužitelj (`redoslijed` u `temeljnice_popis`).
- Prečaci: pritisne se G, pa slovo ekrana. `/` vodi u traženje, Esc izlazi iz polja, `?` otvara popis. Slova su u `web/src/slova.ts`. Dok se piše u polje, prečaci miruju.

Naziv otvorenog klijenta u zaglavlju ujedno je izbornik za brzi prelazak na drugog, s traženjem po nazivu i OIB-u. Otvara ga i G pa A. Drugi se klijent otvara na istom ekranu, ako ga ima.

Svatko klikom na svoje ime na dnu izbornika, iznad odjave, bira sliku: gotov crtež iz `web/src/crtezi.tsx` ili svoju. Vlastita slika smanji se već u pregledniku i sprema se u `ured.sqlite`.

Polja s popisom otvaraju se čim se na njima počne tipkati (`web/src/Izbor.tsx`), a polja za slobodan tekst nude ranije unose istog klijenta (`web/src/Upis.tsx`). Koja polja to imaju i kojem modulu pripadaju piše u `src/prijedlozi.ts`. Prijedloge dobiva samo osoba, i to iz modula koji su joj uključeni. Agenti ih ne dobivaju.

## Kalendar obveza

Zakonski rokovi su u `src/rokovi.ts`: jedan redak po obvezi, s danom, uvjetima i izvorom. Iz istog izračuna čitaju kalendar uz desni rub i traka s novostima. Kad se propis promijeni, mijenja se samo taj redak.

- U popis ide samo ono što je potvrđeno u propisu ili kod nadležnog tijela. `PROVJERENO_DO` je zadnja provjerena godina, a za kasnije kalendar pokazuje upozorenje. Pomiče se tek nakon nove provjere.
- `pomice` znači da rok s neradnog dana prelazi na prvi radni. Bez potvrde ostaje propisani dan.
- U bazi klijenta su samo način oporezivanja i dodatne obveze, podsjetnici te oznake da je nešto obavljeno.

## Brisanje klijenta

Klijenta briše samo administrator, u dva odvojena koraka. Agenti i razgovor te radnje nemaju.

1. **Brisanje:** upiše se puni naziv klijenta i vlastita lozinka, pa osmeroznamenkasti kod koji stigne e-poštom. Klijent nestaje svima i Aldo za njega više ništa ne šalje, ali su datoteke netaknute i svaki ga administrator može vratiti.
2. **Trajno brisanje:** moguće je tek nakon 30 dana, uz iste provjere i novi kod. Aldo ga nikad ne pokreće sam. Briše klijenta, prava, certifikat i podatke za posrednika iz `ured.sqlite`, a mapu s knjigama i dokumentima premješta u `arhiva/`. Arhivu ne briše.

- Kod vrijedi 10 minuta i pet pokušaja, samo za tu osobu, tu radnju i tog klijenta. U jednom satu šalje se najviše pet kodova. Pravila su u `src/server/potvrde.ts`, a rok od 30 dana provodi sloj za pohranu.
- Bez postavljene e-pošte i potvrđene adrese brisanje nije moguće. Drugog puta nema.
- Nakon promjene poslužitelja ili adrese, i za novog administratora, brisanje čeka 24 sata. Administratori s potvrđenom adresom o tome dobiju obavijest, kao i o svakom brisanju i vraćanju.
- Tko je što obrisao ili vratio piše u tablici `brisanje`, koja se ne može mijenjati.
- Način slanja e-pošte je zamjenjiv. Zasad je to SMTP, a kako dodati drugi piše u [docs/posta.md](posta.md).

Moduli sučelja učitavaju se tek kad zatrebaju (`web/src/lijeno.tsx`). Novi ekran zato se u `web/src/Aplikacija.tsx` dodaje kroz `ekrani(() => import("./Novi.tsx"))`, a ne običnim uvozom.

## Testna tvrtka

`src/testna.ts` u svaki ured jednom doda tvrtku s dvije godine izmišljenog poslovanja: novi je ured dobije uz prvog administratora, a postojeći pri prvom pokretanju ove verzije. Pristup dobiju administratori.

- **Oznaka:** `tvrtka.testna` upisuje se samo pri tom dodavanju. Nijedna je radnja ne prima, baza je ne da promijeniti i ured može imati najviše jednu takvu tvrtku.
- **Izbacivanje:** `testna_izbaci` traži samo administratora i ne prima klijenta, pa ne može obrisati nijednog drugog. Datoteke se brišu bez arhive, a ostaje zapis u tablici `brisanje`.
- **Ne vraća se:** redak u `testna_tvrtka` pamti da je već dodana.
- **Ništa ne šalje:** sloj za pohranu joj ne da spremiti certifikat ni posrednika. Nova veza prema van mora prije slanja pozvati `smijeVan`.

## Prijava

Pravila su u `src/server/prijava.ts`, a drugi korak u `src/server/dvokorak.ts` (RFC 6238, bez vanjske usluge).

- **Lozinka:** sažima se scryptom, najviše dvije odjednom, da poplava prijava ne potroši memoriju. Lake lozinke odbijaju se (`lakoSePogadja`), ali postojeće vrijede i dalje.
- **Čekanje:** nakon petog promašaja minutu, pa dvostruko dulje do četvrt sata, po korisničkom imenu. Imena koja ne postoje broje se jednako, ali se pamti samo zadnjih tisuću.
- **Sjednica:** 12 sati od zadnjeg korištenja i najviše 30 dana. Osoba vidi i prekida svoje.
- **Drugi korak** svatko uključuje za sebe. Kod vrijedi jednom, a rezervni kodovi spremljeni su kao otisci. Tajna je šifrirana, a ne sažeta, jer se iz nje računa kod.
- **Vlastita lozinka** traži se i prije nove osobe, nove lozinke drugoj osobi, novog administratora i novog ključa za agenta.
- **Obnova pristupa** (`src/obnova.ts`) služi kad jedini administrator ostane bez lozinke, mobitela i rezervnih kodova. Kod se izdaje samo na računalu na kojem Aldo radi: u izborniku instaliranog programa ili naredbom `npm run obnova`, a na serveru `docker compose exec aldo node src/obnovi.ts`. Vrijedi 15 minuta i jednom. Postavlja novu lozinku, gasi drugi korak i prekida sve prijave te osobe, a ostaje u povijesti prijava.
- **Povijest** u tablici `prijava` čuva se godinu dana. Uz nepostojeće ime ne sprema se što je upisano.
- **Mapa s podacima** na Macu i Linuxu dostupna je samo korisniku pod kojim Aldo radi.

## Brisanje korisnika

Administrator briše osobu ili agenta uz svoju lozinku. Prijave, ključevi, prava, certifikati za potpis i osobni podaci u `ured.sqlite` brišu se odmah, a ostaje samo ime, jer na njega pokazuju knjige i povijest. Vlastiti račun i zadnji administrator ne mogu se obrisati.

## Upute

Upute za rad u Aldu su u `web/upute`, jedna datoteka markdowna za svako poglavlje, a u Aldu pod Administracija, Upute. Čitaju se i na GitHubu.

- **Popis i redoslijed** poglavlja određuju poveznice u `web/upute/README.md`. Tekst je zasad samo na hrvatskom.
- **Podebljano** je samo ono što doslovno piše u Aldu. Test `test/upute.test.ts` pada kad se gumb ili ekran preimenuje, kad novi ekran nije spomenut, te kad nedostaje slika ili cilj poveznice.
- **Slike** ponovno snima `npm run build && node web/upute/slikaj.cjs`, sve ili samo navedene. Skripta sama otvori probne klijente, pa na slikama nema stvarnih podataka. Treba joj Playwright, koji nije među ovisnostima.
- **Videi** su na YouTubeu, a ne u Aldu, da program ostane malen. `web/src/videi.ts` drži adresu i ekran na kojem se video nudi. Poveznica stoji uz putanju u zaglavlju, a dok adrese nema, ne prikazuje se. Snima se samo na probnim podacima. Svaka tema ima jedan video: prvo pokazuje kako se radi kroz AI aplikaciju, a zatim ručno u Aldu. Istim redom u upute idu i dva naputka u koracima.

## Dokumenti

Aldo nema ekran za učitavanje. Dokumente osoba da Claudeu ili drugom agentu, a on ih kroz MCP spremi i pripremi prijedlog. Na ekranu
Dokumenti vidi se gdje je koji dokument i odgovara se na pitanja, a izvornik se otvara pokraj prijedloga. Iznimka su XML izvodi, koji se mogu
učitati i na ekranu Izvodi.

- Izvode banke (camt.053) i ulazne eRačune (UBL 2.1) Aldo pripremi sam (`dokumenti_obradi`). Konto uzima s prethodnog računa istog dobavljača, a za prvi pita. Što nije jasno ne pogađa.
- Slike, skenove, PDF i tablice čita agent (`dokument_procitaj`, `dokument_pregledaj`).
- Proširenje za Claude Desktop šalje izvornike iz mape koju je osoba dopustila i prepoznaje klijenta po OIB-u ili IBAN-u (`datoteka_pregledaj`). Drugi MCP klijenti spajaju se na `/mcp`, a dokument šalju kroz `dokument_dodaj`.
- **Nepotpuni prijedlozi:** kad agentu nedostaje obavezan podatak, prijedlog se spremi u `dopuna` umjesto da se odbije. Osoba ga dovrši u obrascu modula, gdje vrijede sva pravila. Novi alat koji predlaže zapise treba proći kroz `razvrstaj` iz `src/server/dopune.ts`.
- Datoteka priložena samo u razgovor ne može prijeći u Aldo kao izvornik. Agent je pročita i uz prijedlog upiše naziv i stranicu.

## Digitalni potpis

Svaki ispis i svaki PDF iz Dokumenata može se potpisati certifikatom osobe. Potpis je u samom PDF-u (PAdES, razina B-B), pa ga provjerava i Adobe Reader i drugi programi. Izvornik ostaje kakav je, a potpisani primjerak sprema se među Dokumente.

- **Kartica, USB i osobna iskaznica:** rade kroz spremište certifikata u Windowsima, kad je Aldo na istom računalu. PIN traži Windows i Aldo ga ne vidi.
- **Datoteka .p12:** sprema se zaključana, a lozinka se upisuje pri svakom potpisu.
- **Drugi pružatelji** dodaju se kao konektor, a kako piše u [docs/potpisi.md](potpisi.md).
- **Certifikati su osobni:** svatko vidi i koristi samo svoje. Agenti ne mogu potpisivati.
- **Provjera:** uz otvoreni PDF piše tko ga je potpisao i je li otad mijenjan. Opoziv i lanac povjerenja Aldo ne provjerava.

Aldo ne dodaje vremenski žig, pa se nakon isteka certifikata ne može dokazati da je potpis nastao prije toga. Potpisani PDF ne zamjenjuje eRačun ni XML za ePoreznu. **Potpis nije još isproban sa stvarnom karticom.**

## Rad kroz Claude Desktop

1. U Aldu otvorite **Povezivanje**, zatim **Poveži Claude**, i odaberite tvrtke koje smije vidjeti.
2. Preuzmite `aldo.mcpb` i otvorite ga dvostrukim klikom na računalu na kojem je Claude Desktop.
3. Zalijepite ključ, odaberite mapu iz koje Claude smije uzimati datoteke i uključite proširenje.

Claude tada čita knjige, šalje dokumente i priprema **pakete** prijedloga. Paket je odvojen od knjiga. Osoba ga na ekranu
Provjera odobri, vrati s komentarom ili odbaci. Odobravanje, zaključavanje i korisnici nisu dostupni agentu.

Prijenos iz drugog programa ide istim putem: Claude pogleda prvih nekoliko redaka izvoza (`.xlsx`, `.csv`, `.txt`, `.dbf`)
i napiše pravila, a sve retke po njima prenosi Aldo. Manje datoteke drugih vrsta Claude pročita i unese sam. Paket s neravnotežom, nepoznatim kontom ili partnerom, ili saldom koji se ne slaže
sa starim programom ne može se odobriti.

- Ono što Claude pročita odlazi Anthropicu. OIB, IBAN i nazivi zasad se ne skrivaju.
- Svaki poziv agenta zapisan je na ekranu Povezivanje, gdje se veza i prekida.
- Drugi MCP klijenti spajaju se na `/mcp` istim ključem, u zaglavlju `Authorization: Bearer`.
- Aldo radi i bez Claudea.

Proširenje je u `src/mcp/most.ts`: mali posrednik između Claude Desktopa i Alda.

## Razgovor u Aldu

Razgovor s modelom radi i bez Claude Desktopa. Administrator ga uključuje na ekranu Povezivanje: upiše adresu i ključ pružatelja, naziv modela, mjesečnu granicu i klijente o kojima se smije razgovarati. Dok se ne uključi, ništa ne izlazi iz Alda.

- Radi s pružateljem koji podržava OpenAI-jev oblik poziva (`/chat/completions`) i pozive alata. Ponuđene su postavke za Scaleway u Parizu, a može i vlastiti server s vLLM-om ili Ollamom.
- Svaki ured ima svoj Aldo, svoj ključ i svoje datoteke. Klijenti istog ureda odvojeni su i u razgovoru: model dobiva alate samo za otvorenog klijenta i drugoga ne može ni zadati.
- Vrijede prava osobe koja razgovara, a model najviše predlaže. Knjiži osoba na ekranu Provjera. Pozivi se vide na ekranu Povezivanje pod imenom osobe i riječju "razgovor".
- Pružatelju odlaze pitanje, prijašnje poruke tog razgovora i ono što model pročita iz knjiga. Radnike u plaćama vidi po evidencijskom broju, ali imena iz dokumenata i opisa knjiženja vidi.
- Dokument se prilaže spajalicom, povlačenjem ili lijepljenjem i odmah se sprema među Dokumente. Skenove prepisuje drugi model, onaj za slike.
- Razgovori su u datoteci klijenta (`knjige.sqlite`), vidi ih samo njihov vlasnik i može ih obrisati.
- Ključ pružatelja je u `ured.sqlite` [šifriran](#šifriranje).
- Granica se broji u tokenima, ulaz i izlaz zajedno. Provjerava se nakon svakog poziva modela, pa zadnji poziv može malo prijeći preko nje.

Petlja je u `src/razgovor.ts`, a prava i upute u `src/server/razgovor.ts` i `src/server/alati.ts`.

## Računi

Prije prvog računa treba ispuniti podatke tvrtke, u postavkama klijenta (zupčanik na popisu Svi klijenti): PDV status, oznake prostora i uređaja te uobičajena konta.

- Izdani račun odmah dobiva broj i temeljnicu. Više se ne mijenja, a ispravlja se novim računom s minusom.
- Isti račun dobavljača ne može se upisati dvaput. Greška u njemu ispravlja se stornom temeljnice.
- Ručna temeljnica na kontu kupca ili dobavljača nosi partnera, broj računa i dospijeće, pa ulazi u otvorene stavke (`src/saldakonti.ts`). Polja se nude na kontima iste skupine (prve dvije znamenke) kao konta kupaca i dobavljača iz podataka tvrtke. Partner bez broja računa vodi se kao „Bez računa”.
- Otvorene stavke upozoravaju kad se njihov zbroj razlikuje od salda konta i pokažu knjiženja bez partnera ili računa. Agent isto čita alatom `otvorene_razlike`.
- Uplata zatvara otvorene račune na ekranu Otvorene stavke. Djelomična uplata ostavlja razliku otvorenom.
- Claude priprema ulazne i izlazne račune u paketu. Izlazni dobiva broj tek kad ga osoba odobri.
- **Predujam:** račun za predujam ima jednu stavku, a PDV se izračuna iz primljenog iznosa. Račun za isporuku glasi na cijelu isporuku, kako od 2026. traži čl. 159. Pravilnika o PDV-u. Aldo u istom potezu izda storno računa za predujam, a uplatu prenese na novi račun. Agent otvorene predujmove vidi alatom `predujmovi_popis`, a paket ga upozori ako neki preskoči.
- **Porez na potrošnju i povratna naknada** upisuju se u podatke tvrtke, a na stavci ili u cjeniku označi se na što idu. Knjiže se kao obveza i ne ulaze u osnovicu PDV-a.
- **Obrazac PP-MI-PO** (`src/potrosnja.ts`) slaže se za svaki mjesec iz izdanih računa, po datumu isporuke, s retkom za svaku općinu i stopu. Porez se računa na zbroj osnovica, pa se od zbroja s računa može razlikovati za zaokruživanje. Broj objekata je broj oznaka prostora na računima. PDF prati prilog Zakona o lokalnim porezima (NN 115/16), a XML službenu shemu `ObrazacPPMIPO-v1-0`. Učitavanje u ePoreznu još nije isprobano. Rokovi su u kalendaru: 20. za obrazac i zadnji dan u mjesecu za uplatu. Agent isto čita alatima `potrosnja_godina` i `potrosnja_mjesec`.
- **Napojnica** se upisuje na fiskalizirani račun najkasnije dva dana nakon izdavanja. Knjiži se kao obveza prema radnicima i prijavljuje zasebnom porukom. Vrijedi zadnji upis. Radnicima se isplaćuje kao vrsta isplate Napojnice (`src/isplate.ts`): bez poreza do 3.600 EUR po osobi godišnje, a iznad toga uz 20 % poreza, s oznakama 74 i 4001/4056 na JOPPD-u. Koliko je preostalo za isplatu agent vidi alatom `napojnice_stanje`.

### Fiskalizacija i eRačuni

Aldo sam određuje kamo račun ide. Račun potrošaču fiskalizira se uz svaki način plaćanja. Tvrtki u Hrvatskoj ide eRačun, a ako plaća gotovinom ili karticom, račun se fiskalizira s njezinim OIB-om.

- **Fiskalizacija:** administrator u podacima tvrtke učita certifikat Fine. Račun dobiva ZKI pri izdavanju, a JIR kad ga Porezna uprava potvrdi. Bez veze se šalje naknadno.
- **eRačun:** svaki klijent odabire svojega informacijskog posrednika. Zasad su to ePoslovanje i mer (Moj-eRačun), a kako dodati drugoga piše u [docs/posrednici.md](posrednici.md). Aldo prati stanje poslanog računa, preuzima račune dobavljača među dokumente, odbija ih i prijavljuje naplatu.
- **Uloge:** agent samo predlaže. Račun odlazi tek kad ga osoba izda ili odobri, a odbijanje i prijava naplate traže pravo knjiženja.
- **Certifikat i lozinke** ostaju na računalu na kojem Aldo radi. Ne prikazuju se, ne ulaze u zapise i agent ih ne vidi.
- **Testna okolina:** odabire se posebno za certifikat i posrednika. Takvi računi pravno ne vrijede, pa za probu napravite zasebnog klijenta.

Poruke prolaze službene sheme i validator Porezne uprave, ali **slanje još nije isprobano sa stvarnim certifikatom ni računom kod posrednika**. Prije pravog rada prođite testnu okolinu.

## PDV

Prijava se računa iz računa, po redcima Obrasca PDV koji vrijedi od 2026. (NN 11/2026). Svaki redak vodi do računa od kojih je nastao, a `src/pdv.ts` je jedino mjesto na kojem piše koja vrsta PDV-a ide u koji redak.

- **Razdoblje:** izdani računi ulaze po datumu isporuke, ispravci po datumu ispravka, a primljeni po datumu knjiženja, ili po posebnom datumu za PDV.
- **Po naplati:** PDV ulazi razmjerno uplatama. Isto vrijedi za pretporez s računa dobavljača koji obračunava po naplati.
- **Ručni podaci:** uvoz, ispravci pretporeza, donacije hrane i drugo čega nema na računima. Može ih pripremiti i agent.
- **Zaključenje:** sprema prijavu i jednom temeljnicom zatvara konta PDV-a. Kasnija promjena traži ispravak prijave, koji knjiži samo razliku.
- **Kontrola:** Aldo upozorava na temeljnice na kontima PDV-a kojih nema u prijavi.
- **ZP i PDV-S:** podaci po partneru, za svaki mjesec.
- **ePorezna:** zaključena prijava, ZP i PDV-S preuzimaju se kao XML prema službenim shemama `ObrazacPDV-v11-0` (razdoblja od 2026.), `ObrazacZP-v1-0` i `ObrazacPDVS-v1-0`. Povrat ide na račun tvrtke ili ostaje kao predujam. Učitavanje u ePoreznu još nije isprobano.

Aldo ne računa godišnji razmjerni odbitak (redak V., u datoteci je 0), u ZP-u ne odvaja postupke 42 i 63 ni trostrani posao, ne podržava ustup i preknjiženje povrata te ne prati posebne postupke oporezivanja.

## Obrasci, ispis i godišnji izvještaji

Gumb za ispis svagdje otvara pregled pravog PDF-a, koji se može ispisati ili preuzeti. Gdje postoji službena shema, uz njega je i XML.

- **Obrasci:** PDV (razdoblja od 2026.), ZP, PDV-S, PP-MI-PO, JOPPD i PD crtaju se prema službenim predlošcima, u `src/obrasci/`. JOPPD i dalje ima i tekstualni zapis.
- **Ostali ispisi:** računi, isplatne liste, nalozi i popisi idu u PDF onako kako ih slaže stil za ispis. Preglednik šalje samo tekst, crte i njihov položaj.
- **Bilanca i RDG:** pozicije su iz Pravilnika o strukturi i sadržaju godišnjih financijskih izvještaja (NN 107/2025). Konta se raspoređuju prema uobičajenom planu za poduzetnike u `src/izvjestaji.ts`, a svaki klijent može imati iznimke. Konto bez pozicije se javlja, ne preskače. Za predaju Fini popunjava se njezin obrazac GFI-POD.
- **RGFI:** ekran RGFI vodi godišnje izvještaje po godinama. Bilješke, odluke i izjava o neaktivnosti slažu se iz knjiga i podataka osobe u `src/rgfi.ts`, prema HSFI 1.42, Zakonu o računovodstvu i Pravilniku o registru (NN 70/2026). Spremljeni dokument nosi otisak podataka iz kojih je nastao, pa se vidi kad više ne odgovara knjigama. Predaja se samo upisuje, a Fini se ništa ne šalje.
- **GFI-POD:** `src/obrasci/gfi-pod.xls` je izvorni Finin obrazac, verzija 6.0.2. `src/xls.ts` u njega upisuje vrijednosti na postojeća polja, a formule, zaštitu i ostale listove ne dira. Pravila i AOP oznake su u `src/gfiPod.ts`. Zbrojeve i kontrole računa Excel, pa osoba datoteku prije predaje mora otvoriti i spremiti. Novu verziju obrasca stavite umjesto stare i pokrenite `test/gfiPod.test.ts`.
- **PD:** prihodi, rashodi i nepriznata amortizacija dolaze iz knjiga, a ostale stavke upisuje osoba ili se uzimaju kao postotak konta. XML je prema shemi `ObrazacPD-v9-0` za 2025. i `ObrazacPD-v11-0` za 2026. Od 2026. redak 33.a umanjuje osnovicu za sponzorstva za općekorisne svrhe s konta 4155, a razlika za povrat ide na račun tvrtke ili u sljedeće razdoblje. Preknjiženje i ustup upisuju se u ePoreznoj. Obrazac za 2027. još nije provjeren.

Učitavanje XML-a za JOPPD i PD u ePoreznu još nije isprobano, samo provjera prema shemi. Raspored konta i prijenos gubitaka treba potvrditi računovođa.

## Izvodi i blagajna

Izvod se učitava kao XML iz internetskog bankarstva (camt.053), a izvod u PDF-u ili tablici upisuje Claude. Aldo ga prima samo ako početno stanje i stavke daju završno.

- **Prijedlog:** konto i račun traže se po broju računa u pozivu ili opisu, zatim po partneru i iznosu, pa po tome kako je ista stavka knjižena prije. Nesigurni prijedlozi označeni su za provjeru.
- **Knjiženje:** osoba knjiži cijeli izvod, jednom temeljnicom za svaki dan. Račun se ne može zatvoriti za više nego što je otvoreno. Poništenje stornira cijeli izvod i vraća ga na uređivanje.
- **Blagajna:** uplatnice i isplatnice imaju svoj niz brojeva u godini. Isplata ne može biti veća od novca u blagajni, a prelazak blagajničkog maksimuma se prijavljuje. Maksimum upisuje tvrtka prema svojoj odluci.

Zasad se čitaju samo izvodi u eurima. Izravna veza s bankom dolazi kasnije.

## Moduli i prava

Svi su moduli uključeni dok ih administrator ne isključi, za klijenta pri otvaranju i kasnije u postavkama klijenta na ekranu Svi klijenti, ili za osobu i agenta na ekranu Korisnici. Isključeni modul nestaje iz izbornika, a poslužitelj odbija i njegove radnje preko API-ja i MCP-a.

Povezani se moduli uključuju i isključuju zajedno. Roba, na primjer, treba fakturiranje te kupce i dobavljače. Popis veza je `TREBA` u `src/moduli.ts`, a primjenjuje ga i poslužitelj.

Kontni plan, partneri, cjenik, podaci tvrtke, dokumenti i paketi zajednički su i ostaju dostupni. Zato isključen modul Plaće i isplate ne skriva zbirna knjiženja plaća u bruto bilanci.

## Pojedinci

Klijent može biti i pojedinac. On nema poslovne knjige, nego osobne financije: kućni proračun, pregled imovine, ulaganja i osobni arhiv.

- **Kućni proračun:** promet iz izvoda camt.053, CSV-a ili Excela po kategorijama, uz mjesečni plan. Čitači su u `src/uvoz/osobni.ts`, a banka s drukčijim izvozom dodaje se kao novi redak u `CITACI` ili `STUPCI`. Izvodi se smiju preklapati, a kategoriju koju je odabrala osoba nitko drugi ne mijenja.
- **Pregled imovine:** stanja s izvoda, ulaganja, ručno upisana imovina i krediti, s kretanjem kroz zadnjih dvanaest mjeseci. Ostatak kredita računa se iz jednakih rata.
- **Osobni arhiv:** ugovori, jamstva, police i rješenja s izvornicima. Isteci su u kalendaru i novostima.

### Kapitalni dobici

- **Izračun:** prodaje se redom ono što je prvo nabavljeno (FIFO). Gubici se priznaju do visine dobitaka iste godine, a stopa je 12 %. Bez poreza je ono što je držano dulje od dvije godine ili nabavljeno prije 2016.
- **Strana valuta:** nabava i prodaja preračunavaju se svaka po tečaju svog dana. Tečaj upisuje osoba ili ga predlaže agent.
- **JOPPD:** izvješće vrste 11 s oznakama 1001 i 1006, a neoporezivi dobici idu u zaseban redak s oznakom 02. Aldo daje i podatke za uplatu, bez računa općine.
- **Agent:** prenosi izvod brokera kao prijedlog, a potvrđuje ga osoba. Isti posao s oznakom brokera ne može se upisati dvaput.

Izvode s Trading 212, Trade Republica, Revoluta i Krakena Aldo čita sam, uključujući kriptoimovinu, dividende i kamate. Kako dodati drugu platformu piše u [docs/platforme.md](platforme.md). Oblici izvoda još nisu potvrđeni na stvarnim datotekama.

Za dividende i kamate bez poreza plaćenog vani priprema JOPPD za svaki dan primitka, u roku 30 dana. Kad je porez plaćen vani, daje podatke za INO-DOH.

Nema trgovanja s polugom, izvedenica ni udjela u d.o.o. koji se prijavljuju zasebno.

### Godišnji porez na dohodak

Modul Godišnji porez računa konačni porez pojedinca na plaću, mirovinu i honorare, i one iz inozemstva, te procjenjuje povrat ili doplatu.

- **Propisi:** izračun je u `src/dohodak.ts`, s člankom uz svako pravilo, a stope i uplatni računi svih općina za 2025., 2026. i 2027. u `src/stopeDohotka.ts`, prepisani iz tablica Porezne uprave. Test ponavlja službene primjere iz uputa za INO-DOH.
- **Olakšice:** osobni odbitak za djecu i druge članove po mjesecima i udjelu, invalidnost, darovanja, vlastiti zdravstveni doprinos te umanjenja za mlade, umirovljenike, povratnike, potpomognuta područja i HRVI.
- **Inozemstvo:** strani se porez uračunava po državi, uz potvrdu i najviše do prosječne stope hrvatskog poreza. Metodu iz ugovora o izbjegavanju dvostrukog oporezivanja upisuje osoba.
- **Obrasci:** ZPP-DOH i INO-DOH kao PDF za prijepis u ePoreznu. Porezna uprava ne objavljuje shemu za datoteku.
- **Agent:** čita `dohodak_godina`, a izmjene predlaže. Imena i OIB-e uzdržavanih članova vidi samo ako mu je uključen pristup osobnim podacima.

Najam, dividende, kamate i kapitalni dobici oporezuju se konačno, pa u godišnji porez ne ulaze. Nema samostalne djelatnosti (DOH), doprinosa na honorare iz inozemstva ni više stope na ostali dohodak zbog izuzetog dohotka.

## Pojedinci i najam

Pojedinac u modulu Najam vodi nekretnine, ugovore, uplaćene najamnine, račune gostima i provizije platformi. Izračun je u `src/najam.ts`, a evidencija nije dio glavne knjige.

- Dugoročni najam: 12 % na najamninu umanjenu za 30 % izdataka, svaki mjesec, prema udjelu osobe.
- Turistički najam: godišnji paušal po krevetu ili jedinici, u četiri rate. Iznosi po kategorijama i godinama su u `PAUSALI`, s promjenom od 2027. (NN 142/2026).
- Rokovi s iznosima ulaze u kalendar i novosti: porez, prijava ugovora, RPO, pristojba i članarina, TZ 2 i PDV na proviziju.
- Zbroj godine daje alat `najam_godina`, odnosno `izracunajNajam`. Oba su dohotka konačna.

Nema izdavanja računa gostima, prijave u eVisitor, slanja obrazaca ni najma s poslovnim knjigama.

## Proračunski korisnici

Vode iste knjige kao tvrtke, a uz njih financijski plan i njegovo izvršenje po izvoru financiranja, aktivnosti i kontu.

- **Raspored:** svaka stavka na razredima 3 do 8 dobiva izvor i aktivnost, a može se i podijeliti. Raspored je zapis uz glavnu knjigu, pa se knjiženje ne mijenja. Pravila po početku konta rješavaju redovite stavke.
- **Plan:** donesen plan se ne mijenja, nego se donosi izmjena. Vrijedi zadnja donesena verzija.
- **Izvršenje:** plan, izvršeno, postotak i ostatak, uz višak ili manjak poslovanja, nefinancijske i financijske imovine.
- **Agent:** predlaže raspored i plan, a potvrđuje osoba. U zaključenom razdoblju raspored se više ne mijenja.

Računski plan iz Pravilnika o proračunskom računovodstvu treba uvesti na ekranu Kontni plan. Aldo ne stvara obrazac PR-RAS ni datoteku za RKPFI i ne prebacuje sam prihode po izdanim računima na trenutak naplate.

## Roba i zalihe

Zaliha se vodi po nabavnoj vrijednosti, a izlaz po prosječnoj ponderiranoj cijeni. Na zalihi su samo artikli koji su tako označeni u cjeniku.

- **Dokumenti:** početno stanje, primka, izdatnica, međuskladišnica i inventura. Svaki se odmah knjiži i dobiva svoj broj po vrsti i godini.
- **Konta:** svako skladište ima svoja. Račun dobavljača ide na konto obračuna nabave, a primka ga zatvara i prebacuje vrijednost na zalihu, zajedno s prijevozom i carinom.
- **Računi:** Aldo pokazuje račune dobavljača bez primke i račune kupcima čija roba još nije skinuta sa zalihe.
- **Redoslijed:** dokumenti istog artikla idu redom po datumu, jer o njemu ovisi prosječna cijena. Poništava se samo zadnji.
- **Kontrola:** popis zaliha na bilo koji dan uspoređuje se s glavnom knjigom.

Zasad nema maloprodajnih cijena s PDV-om, proizvodnje, serija i rokova trajanja.

## Dugotrajna imovina

Popis imovine vodi nabavnu, otpisanu i sadašnju vrijednost na bilo koji dan i uspoređuje ih s glavnom knjigom.

- **Nabava:** stavke ulaznih računa na kontima razreda 0 čekaju da ih osoba doda u popis, ili ih predloži agent. Imovina iz drugog programa dolazi s već otpisanim iznosom.
- **Amortizacija:** linearna, od prvog dana mjeseca nakon početka uporabe. Obračun ide za jedan ili više mjeseci odjednom i knjiži se jednom temeljnicom.
- **Porez na dobit:** skupine, stope, prag i ograničenje za osobne automobile su prema čl. 12. Zakona o porezu na dobit, u `src/imovina.ts`. Aldo pokazuje dio amortizacije koji se ne priznaje.
- **Izlaz:** prodaja, rashod, darovanje ili manjak obračunaju mjesec izlaza i isknjiže sredstvo. Prihod od prodaje knjiži se računom.
- **Ispravak:** storno temeljnice poništava i obračun u popisu.

Nema revalorizacije, naknadnih ulaganja u postojeće sredstvo ni PDV-a na manjak i darovanje.

## Plaće i isplate

Radnici su na popisu **Osobe**, s podacima za porez i doprinose u dijelu Plaća, a obračun za mjesec kreće od uobičajene plaće i pune satnice svih zaposlenih.

- **Propisi:** stope, odbici, umanjenje osnovice za I. stup i neoporezivi iznosi su u `src/place.ts`. Podržane su plaće za 2026. i 2027. Najviša osnovica za 2027. izračunata je iz objavljene prosječne plaće i treba je usporediti s naredbom kad izađe.
- **Knjiženje:** osoba knjiži cijeli obračun zadnjim danom mjeseca. Podaci radnika ostaju zapisani kakvi su bili tog dana, a ispravak ide stornom i novim obračunom.
- **JOPPD:** sve plaće isplaćene isti dan idu u jedno izvješće, kao XML ili tekstualni zapis `ObrazacJOPPD-v1-1`. Predaja u ePoreznoj još nije isprobana. Izvješća koja se predaju od 1. veljače 2027. idu na novom obrascu, i za ranija razdoblja: polje 17 je osnovna plaća za puni mjesec, 18 prekovremeni sati, a 19 bolovanje na teret poslodavca. Prekovremeni se upisuju u obračun, koji upozori kad se razlikuju od potvrđene evidencije. Za novi obrazac Aldo daje samo XML, jer opis tekstualnog zapisa nije objavljen.
- **Šifre:** općine, države, oznake JOPPD-a i djelatnosti biraju se po nazivu iz službenih kataloga koji dolaze s Aldom. Odakle su i kako se osvježavaju piše u [docs/sifrarnici.md](sifrarnici.md).
- **Adrese:** dok se tipka, Aldo nudi ulice i mjesta iz službenog registra, s poštanskim brojem i općinom. Popis dolazi s Aldom, pa radi bez interneta i nijedna adresa ne izlazi s računala. Izvor je zamjenjiv, a kako piše u [docs/adrese.md](adrese.md).
- **Plaća iz drugog sustava:** proračunski korisnici knjiže obračun iz Finina COP-a. Aldo čita rekapitulacije i JOPPD koje osoba preuzme, jer COP nema javno sučelje za dohvat obračuna. Čitanje rekapitulacija još nije isprobano na stvarnoj datoteci. Kako dodati drugi sustav piše u [docs/place.md](place.md).
- **Agenti:** mogu predložiti radnike i obračun. Radnika vide samo po evidencijskom broju, bez imena, OIB-a, IBAN-a, adrese, djece i invalidnosti. JOPPD ne vide. Osobni podaci koje agent pošalje ne ostaju u zapisu poziva.

Nema bolovanja na teret HZZO-a, drugog dohotka, staža s povećanim trajanjem, umirovljenika koji rade, plaće u više dijelova ni JOPPD-a za plaću iznad najviše osnovice.

## Kadrovska

Popis **Osobe** je jedan za module Kadrovska i Plaće i isplate. Na njemu su sve fizičke osobe, i one koje nisu zaposlene, na primjer članovi uprave, vanjski suradnici i najmodavci. U plaće, kadrovske evidencije i putne naloge ulaze samo zaposleni. Osoba ima dijelove Osoba, Ugovor, Odmor i rokovi te Plaća, a svatko vidi one koji pripadaju njegovim modulima. Kadrovska dodaje ono što traži evidencija o radnicima: ugovor, državljanstvo, obrazovanje, prijave na osiguranje, uvjerenja i rokovi koji istječu. Propisi su u `src/kadrovska.ts`, prema Zakonu o radu i Pravilniku o evidenciji o radnicima (NN 55/24).

- **Godišnji odmor:** pravo se računa iz datuma zaposlenja, u prvoj i zadnjoj godini razmjerno. Dani preneseni iz prošle godine vrijede do 30. lipnja. Blagdani i vikendi se ne troše.
- **Radno vrijeme:** dani se pune sami prema tjednoj satnici, blagdanima i odsutnostima, pa se upisuje samo odstupanje. Potvrđeni mjesec se zaključava, a ispravak traži da ga osoba ponovno otvori.
- **Obračun plaće:** potvrđene odsutnosti ulaze u novi obračun. Plaćeni dani idu u sate bez rada, a neplaćeni razmjerno smanjuju bruto. JOPPD za dane koje ne plaća poslodavac još se ne izrađuje.
- **Agenti:** predlažu odsutnosti i upisuju sate, na primjer iz tablice. Vide evidencijski broj, a od razloga odsutnosti samo godišnji odmor.

Tko nema modul Plaće i isplate ne vidi i ne mijenja bruto plaću ni ostale podatke za obračun, ni osoba ni agent. Radnika svejedno može dodati, a obračun ga zaustavi dok netko ne upiše podatke za plaću.
Računa se s radnim tjednom od ponedjeljka do petka. Nema smjena, preraspodjele radnog vremena ni kolektivnih ugovora.

## Putni nalozi

Nacrt priprema agent ili osoba, a osoba ga izdaje i tada dobiva broj. Izdan nalog se ne mijenja, nego poništava, pa u nizu nema rupa. Nakon puta dolazi obračun, a kad ga osoba proknjiži, isti nalog ide na JOPPD. Propisi su u `src/putni.ts`: čl. 7. i 8. Pravilnika o porezu na dohodak, Odluka o inozemnim dnevnicama (NN 16/24) i mišljenja Porezne uprave.

- **Dnevnice:** svaka 24 sata daju cijelu, ostatak preko 12 sati cijelu, a preko 8 pola. Prvo se utvrđuju inozemne, od granice do granice, a ostatak do ukupnog trajanja su domaće. Osiguran ručak ili večera umanjuje dnevnicu za 30 %. Boravak u državi do 12 sati pripada sljedećoj.
- **Privatni automobil:** 0,50 eura po kilometru, uz brojilo i relaciju.
- **Računi:** radniku se vraća ono što je sam platio. Što je platila tvrtka knjiži se kao ulazni račun ili s izvoda, a na nalogu se samo navodi. PDV s računa koje je platio radnik ne odbija se.
- **JOPPD:** dnevnice i kilometri idu pod oznakom 17, na dan isplate. Troškovi prema računima ne prijavljuju se.
- **Predujam:** isplata se knjiži u Novcu na konto predujma, a obračun ga zatvara. Ako je predujam veći od troška, radnik vraća razliku.
- **Agenti:** `putni_predlozi` priprema nalog i obračun, na primjer iz računa s puta. Radnika znaju samo po evidencijskom broju.

Modul treba Plaće i isplate, jer odande uzima radnike i podatke za JOPPD. Iznosi iznad neoporezivih nisu podržani. Ljetno i zimsko računanje vremena se ne uračunava.

## Prijenos iz drugog programa

Cijele knjige jedne tvrtke prenose se kao nova tvrtka u Aldu. Administrator na ekranu Svi klijenti otvori "Prenesi iz drugog programa" i odabere mapu, a Aldo sam prepozna program, tablice i stupce i prije upisa pokaže što će prenijeti. Stari program se samo čita, a kopije datoteka brišu se nakon prijenosa. Ako Aldo tablicu ne prepozna, stupce odabere osoba ili, na njezin zahtjev, postavljeni model, koji dobije prvih 8 redaka svake tablice.

Isto radi i naredba:

```sh
npm run uvoz -- --program ipos --mapa "C:/Ipos/DATA" --tvrtka partner5 --naziv "Primjer d.o.o." --oib 12345678901 --korisnik ime
```

- **iPOS:** sve godine, s računima, uplatama i partnerima, prijavama PDV-a, knjigama računa, izvješćima JOPPD i dugotrajnom imovinom.
- **Aldo:** izvoz jednog klijenta s ekrana O aplikaciji, sa svime što je u njemu (`--program aldo`).
- **Bilo koji drugi program:** glavna knjiga, konta, partneri i bruto bilanca izvezeni u Excel, CSV ili DBF (`--program tablice`).
- **Zajedničko svima:** nakon upisa uspoređuju se salda sa starim programom. Kod prve razlike nova se tvrtka briše, a ostale ostaju netaknute.
- **Dokumenti prošlih godina:** na ekranu Prijenos su bilance, prijave i ostali dokumenti svake godine, s naznakom jesu li iz starog programa ili sastavljeni iz knjiga i što nedostaje.

Priprema tablica, ograničenja i dodavanje novog programa opisani su u [docs/uvoz.md](uvoz.md). Tablice može pripremiti i prenijeti i Claude, kroz paket na ekranu Provjera.

## Rad

```sh
npm ci
npm test
npm run typecheck
npm run dev   # sučelje s trenutnim izmjenama, uz pokrenut npm start
```

SQLite je ugrađen u Node, pa se za njega ništa ne instalira. U Nodeu 24 taj je modul kandidat za stabilno izdanje,
a u Nodeu 22 još ispisuje upozorenje da je eksperimentalan.

## Još nije napravljeno

Devizni računi i izvodi, izravna veza s bankom, ključevi za API izvan MCP-a te automatske kopije.
Šifre ispostava Porezne uprave upisuju se ručno, jer službeni popis šifri nije pronađen.
Ponovno otvaranje zaključenog razdoblja zasad nije moguće.
Kontni plan u testovima služi samo kao primjer. Pravila, osobito zaključna knjiženja, treba potvrditi računovođa.
