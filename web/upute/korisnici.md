# Klijenti, korisnici i prava

Ove ekrane vidi samo administrator, osim popisa **Svi klijenti** i podataka tvrtke, koje svatko vidi za svoje klijente.

## Svi klijenti

![Popis klijenata](slike/svi-klijenti.webp)

Administrator iznad popisa ima tri kartice: **Klijenti**, **Obrisani** i **Zapisi o brisanjima**. Popis klijenata podijeljen je na skupine:

- **Čekaju vas:** klijenti s prijedlozima koje treba pregledati. Prvi je onaj koji ih ima najviše. Gumb **Na provjeri** vodi ravno na njih.
- **Ništa vas ne čeka:** ostali klijenti.

Klik na redak otvara knjige klijenta. Ikona i tekst ispod naziva govore je li to tvrtka ili obrt, proračunski korisnik ili pojedinac. Istu ikonu vidite i u popisu klijenata gore desno. Ako kod klijenta imate pravo samo gledati, uz njega piše **Samo pregled**. Među klijentima je i [testna tvrtka](#testna-tvrtka).

Nove klijente dodajete kako piše u poglavlju [Novi klijent](novi-klijent.md).

## Postavke klijenta

Na ekranu **Svi klijenti** pritisnite zupčanik, **Postavke klijenta**, u retku klijenta. Ondje su dvije kartice:

- **Podaci tvrtke:** naziv, OIB, adresa, IBAN, PDV, uobičajena konta, certifikat i posrednik za eRačune. Što se upisuje piše u poglavlju [Novi klijent](novi-klijent.md#2-podaci-tvrtke). Ovo vide svi koji vide klijenta, a mijenja tko ima pravo knjiženja. Certifikat i posrednika mijenja samo administrator.
- **Moduli i brisanje:** uključeni moduli i brisanje klijenta. Karticu vidi samo administrator.

Naziv i OIB upisani u podacima tvrtke vrijede i na računima i na popisu klijenata. Dok ostali podaci još nisu poznati, administrator može pritisnuti **Spremi samo naziv i OIB**.

Kod pojedinca umjesto podataka tvrtke stoje **Osobni podaci**: ime, OIB, adresa, općina prebivališta i e-adresa. Dok ostali podaci nisu poznati, administrator može pritisnuti **Spremi samo ime i OIB**.

Isključeni modul nestaje iz izbornika svima, ali podaci ostaju i vrate se kad ga ponovno uključite.

Neki moduli trebaju druge. Kad uključite robu, uključe se i fakturiranje te kupci i dobavljači. Aldo ispiše što se promijenilo.

## Testna tvrtka

Aldo dolazi s tvrtkom Testna tvrtka d.o.o., koja ima dvije godine izmišljenog poslovanja. Na njoj slobodno isprobajte sve što piše u ovim uputama. Certifikat i posrednik joj se ne mogu dodati, pa iz nje ništa ne odlazi Poreznoj upravi ni kupcima.

Vide je administratori, a drugima pristup dajete na ekranu **Korisnici**. Ako vam smeta:

1. Na ekranu **Svi klijenti** pritisnite križić, **Izbaci testnu tvrtku**, u njezinu retku.
2. Potvrdite istim gumbom.

Lozinka i kod s e-pošte za to ne trebaju. Tvrtka se briše odmah i zauvijek, sa svime što ste u njoj upisali, i ne vraća se ni nakon nadogradnje. Drugi se klijent ovako ne može obrisati.

## Brisanje klijenta

Klijenta briše samo administrator. Prije prvog brisanja postavite [e-poštu za potvrde](povezivanje.md#e-pošta-za-potvrde), jer se bez koda s e-pošte klijent ne može obrisati.

1. Na ekranu **Svi klijenti** pritisnite zupčanik, **Postavke klijenta**, u retku klijenta.
2. Otvorite karticu **Moduli i brisanje**, na dnu pritisnite **Obriši klijenta** i pročitajte što se briše.
3. Upišite puni naziv klijenta i svoju lozinku za Aldo.
4. Pritisnite **Pošalji mi kod**. Kod stiže na vašu e-poštu i vrijedi 10 minuta.
5. Upišite kod i još jednom pritisnite **Obriši klijenta**.

![Potvrda brisanja klijenta](slike/brisanje-klijenta.webp)

Klijent tada nestaje svima, i agentima. Aldo za njega više ne šalje račune. Knjige i dokumenti ostaju sačuvani, a administratori s potvrđenom adresom dobiju obavijest.

> Zakon o računovodstvu traži da se poslovne knjige i isprave čuvaju najmanje 11 godina, a analitička evidencija plaća i godišnji financijski izvještaji trajno. Rok teče od kraja poslovne godine. Prije brisanja provjerite tko ih čuva.

### Vraćanje

Obrisani klijenti su na ekranu **Svi klijenti**, na kartici **Obrisani**. Pritisnite strelicu, **Vrati klijenta**, i sve je kao prije, zajedno s pravima. Vratiti ga možete sve dok ga netko trajno ne obriše.

### Trajno brisanje

Nakon 30 dana uz klijenta se pojavi **Trajno obriši**. Traži isti postupak i novi kod. Aldo to nikad ne radi sam.

Klijent se tada više ne može vratiti u Aldu, a njegove knjige i dokumenti premještaju se u mapu `arhiva`, u mapi s podacima. Tu mapu Aldo ne briše. Kad rokovi čuvanja prođu, obrišite je sami.

Tko je i kada nešto obrisao ili vratio piše na kartici **Zapisi o brisanjima**.

## Novi korisnik

1. Otvorite **Korisnici** i pritisnite plus, **Novi korisnik**.
2. Upišite ime, korisničko ime i početnu lozinku od barem 10 znakova.
3. Upišite OIB ako osoba izdaje račune koji se fiskaliziraju.
4. Isključite module koje ne treba vidjeti.
5. Upišite svoju lozinku za Aldo i pritisnite **Dodaj korisnika**.
6. Pod **Pristup tvrtkama** odredite pravo za svakog klijenta.

![Korisnik, njegovi moduli i pristup tvrtkama](slike/korisnici.webp)

Novi korisnik ne vidi nijednog klijenta dok mu ne date pristup.

## Prava

| Pravo | Što smije |
| --- | --- |
| **Bez pristupa** | klijenta ne vidi |
| **Pregled** | gleda i ispisuje, ali ništa ne mijenja |
| **Predlaganje** | samo za agente: priprema prijedloge koje odobrava osoba |
| **Knjiženje** | sve u knjigama klijenta, i odobravanje i zaključavanje |

Administrator uz to dodaje klijente i korisnike, povezuje agente i učitava certifikate. Neka administratora bude malo, ali barem dva, da jedan drugome može postaviti novu lozinku.

## Moduli po osobi

Moduli isključeni osobi vrijede kod svih njezinih klijenata. Tko nema modul **Plaće i isplate**, ne vidi bruto plaće ni na popisu radnika. Zbirna knjiženja plaća ipak ostaju vidljiva u bruto bilanci.

## Kad netko ode ili zaboravi lozinku

- **Zaboravljena lozinka:** odaberite korisnika, pritisnite zupčanik, **Izmijeni podatke**, i upišite novu lozinku. Aldo traži i vašu.
- **Izgubljen mobitel:** osoba se prijavljuje rezervnim kodom. Ako nema ni njega, odaberite je i pritisnite **Isključi drugi korak**.
- **Vi ste jedini administrator:** pogledajte [obnovu pristupa](#obnova-pristupa-administratora).
- **Odlazak iz ureda:** obrišite korisnika.

## Prijava i sigurnost

Svatko na ekranu **Prijava i sigurnost**, u Administraciji, uređuje svoju prijavu.

- **Promijeni lozinku**: traži postojeću lozinku i odjavljuje vas na ostalim uređajima. Aldo ne prima lozinke koje se lako pogađaju.
- **Gdje ste prijavljeni**: popis uređaja. Prijavu koju ne prepoznajete prekinite i promijenite lozinku.
- **Povijest prijava**: uspjele i neuspjele prijave u zadnjih godinu dana. Administrator vidi i prijave ostalih. **Ispravna lozinka, pogrešan kod** znači da netko možda zna lozinku, pa je promijenite.

Nakon pet pogrešnih lozinki čeka se minutu, a nakon svake sljedeće sve dulje, do četvrt sata. Prijava prestaje nakon 12 sati bez rada, a najkasnije nakon 30 dana.

### Prijava u dva koraka

Uz lozinku se tada upisuje i kod s mobitela. Svatko bira za sebe, a preporučuje se administratorima i svima koji Aldo otvaraju s drugih računala.

1. Na mobitel instalirajte aplikaciju za kodove, na primjer Google Authenticator.
2. Pritisnite **Uključi prijavu u dva koraka** i upišite svoju lozinku.
3. Skenirajte prikazani kod aplikacijom i upišite šest znamenki koje pokaže.
4. Spremite deset rezervnih kodova izvan računala. Svaki vrijedi jednom, kad nemate mobitel.

Ako ste jedini administrator, rezervne kodove posebno čuvajte. Bez mobitela i bez njih ostaje samo obnova na računalu na kojem Aldo radi.

### Obnova pristupa administratora

Kad jedini administrator ostane bez lozinke, ili bez mobitela i rezervnih kodova, pristup se obnavlja na računalu na kojem Aldo radi. Preko mreže to nije moguće.

1. U instaliranom Aldu otvorite izbornik „Aldo” na vrhu prozora, a na Macu na vrhu ekrana, i odaberite „Obnovi pristup”. Na serveru osoba koja ga održava u mapi `server` pokrene `docker compose exec aldo node src/obnovi.ts` i otvori poveznicu koju naredba ispiše. Ako se Aldo pokreće iz koda, naredba je `npm run obnova`.
2. Dvaput upišite novu lozinku. Ako administratora ima više, prvo upišite korisničko ime onoga kojem je postavljate.
3. Pritisnite **Postavi lozinku i prijavi me**.
4. Ponovno uključite prijavu u dva koraka, jer se obnovom isključuje.

Poveznica vrijedi 15 minuta i samo jednom. Sve dosadašnje prijave te osobe se prekidaju, a obnova ostaje zapisana u povijesti prijava. Administratori s potvrđenom adresom dobiju i obavijest e-poštom.

Isti koraci pišu i na ekranu za prijavu, pod **Ne mogu se prijaviti**.

## Brisanje korisnika

1. Na ekranu **Korisnici** odaberite osobu ili agenta.
2. Pritisnite križić, **Obriši korisnika**.
3. Upišite svoju lozinku za Aldo i potvrdite.

Osoba se odmah odjavljuje i više se ne može prijaviti, a agentu prestaje vrijediti ključ. Brišu se i njihova prava i certifikati za potpis. Ime ostaje na temeljnicama i u povijesti, a popis je pod **Obrisani korisnici**.

Brisanje se ne može poništiti, ali istu osobu možete ponovno dodati, i s istim korisničkim imenom. Vlastiti račun ne možete obrisati, pa u uredu uvijek ostaje barem jedan administrator. Agenti koje je osoba povezala rade dalje dok i njih ne obrišete ili im ne prekinete vezu.
