# Povezivanje

Aldo radi i bez umjetne inteligencije. Ako je želite, dva su načina: spojite Claude Desktop ili drugi program, ili uključite razgovor u samom Aldu. Možete i oboje. Ovaj ekran vidi samo administrator.

> Ono što agent pročita iz knjiga odlazi njegovu pružatelju. Dajte mu samo klijente za koje je to dogovoreno i sklopite ugovor o obradi podataka prije rada sa stvarnim podacima.

## Claude Desktop

1. Otvorite **Administracija**, pa **Povezivanje**, i pritisnite **Poveži agenta**.
2. Upišite naziv po kojem ćete ga prepoznati u knjigama.
3. Odaberite smije li pripremati prijedloge ili samo čitati, i koje tvrtke vidi.
4. Pritisnite **Izradi ključ**.
5. Preuzmite proširenje i otvorite ga dvostrukim klikom na računalu na kojem je Claude Desktop.
6. Zalijepite ključ. Prikazuje se samo jednom.
7. Odaberite mapu iz koje Claude smije uzimati dokumente i uključite proširenje.
8. U Claudeu napišite: „Koje tvrtke vidiš u Aldu?”

![Izrada ključa za agenta](slike/povezivanje.webp)

### Isključite treniranje na svojim podacima

Prije prvog razgovora o knjigama isključite korištenje svojih razgovora za treniranje modela. Na osobnim pretplatama (Free, Pro i Max) to radite u Claudeu: otvorite postavke, pa „Privacy”, i isključite „Help Improve our AI models”. Vrijedi za nove razgovore. Na poslovnim pretplatama Anthropic prema svojim pravilima podatke ne koristi za treniranje, osim ako mu to dopustite ili pošaljete ocjenu odgovora.

Koristite li drugu AI aplikaciju, istu postavku potražite u njoj. Podaci i dalje odlaze pružatelju da bi odgovorio, samo se na njima ne trenira model.

### Nakon nadogradnje Alda

Aplikacija Claude popis mogućnosti Alda učita kad se pokrene. Nove mogućnosti Claude može koristiti i bez toga, a ako ih ipak ne nađe, zatvorite aplikaciju Claude do kraja i ponovno je pokrenite. Za to treba proširenje verzije 1.2.0 ili novije. Ako je vaše starije, na ekranu **Povezivanje** pritisnite **Preuzmite proširenje za Claude Desktop** i otvorite ga dvostrukim klikom. Zatraži li ključ koji više nemate, izradite novi.

### Što Claude smije

Claude može pripremiti gotovo sve što možete i vi: knjiženja, zadana konta i ostale postavke, ispravke i storno temeljnica, podatke o partnerima, radnicima i imovini, podsjetnike i zaključavanje razdoblja. Ništa od toga ne vrijedi dok ne odobrite.

Izmjenu postojećih podataka nađete na ekranu **Provjera**. Za svaki podatak piše što je **Sada**, a što **Bit će**. Možete ga ispraviti ili dopuniti, pa pritisnite **Odobri**.

### Osobni podaci i JOPPD

Claude zaposlene i ostale osobe vidi po evidencijskom broju, bez imena i OIB-a. JOPPD ih sadrži, pa ga Claude može otvoriti tek kad administrator na ekranu **Povezivanje** kod te veze označi **Osobni podaci** i potvrdi. Podaci s obrasca tada odlaze modelu, izvan Alda.

Claude tada čita stranice A i B, upozori na ono što treba provjeriti i da vam poveznicu na obrazac. Bez tog pristupa daje samo popis dana isplate i poveznice. Za razgovor u Aldu isto uključujete gumbom **Postavke razgovora**.

### Što ostaje vama

Samo vama ostaju odluke o prijedlozima, slanje Poreznoj upravi, posredniku i kupcu, lozinke i certifikati, korisnici i njihova prava, te dodavanje i brisanje klijenata.

## Drugi program

Program koji podržava MCP spaja se istim ključem. Nakon izrade ključa odaberite **Drugi program**, pa kopirajte adresu i zaglavlje koji se prikažu.

## Razgovor u Aldu

Za razgovor ne treba nikakav drugi program na računalu. Plaća se pružatelju modela prema potrošnji.

1. Uz **Razgovor u Aldu** pritisnite zupčanik, **Postavke razgovora**.
2. Upišite adresu pružatelja, naziv modela i ključ koji ste dobili od pružatelja.
3. Postavite **Najviše tokena mjesečno**, da potrošnja ne ode predaleko.
4. Odaberite klijente o kojima se smije razgovarati i pritisnite **Spremi**.

U izborniku tih klijenata tada se pojavi [Razgovor](razgovor.md).

## E-pošta za potvrde

Na e-poštu stižu kodovi kojima administrator potvrđuje [brisanje klijenta](korisnici.md#brisanje-klijenta).

1. Uz **E-pošta za potvrde** pritisnite **Postavi slanje**.
2. Upišite poslužitelj, vrata, adresu s koje se šalje, korisničko ime i lozinku. Daje ih vaš pružatelj e-pošte. Neki, na primjer Google, traže posebnu lozinku za aplikacije.
3. Upišite svoju lozinku za Aldo i pritisnite **Spremi**. Aldo odmah provjeri radi li prijava.
4. Pritisnite **Potvrdi moju adresu**, upišite adresu i kod koji na nju stigne.

Svaki administrator potvrđuje svoju adresu. Kad se poslužitelj ili adresa promijeni, brisanje je zaključano 24 sata, a ostali administratori dobiju obavijest. Isto vrijedi za prvu adresu novog administratora.

## Što su agenti radili

Ekran **Povijest** pokazuje sve što je umjetna inteligencija čitala i predlagala, i kroz Claude i kroz razgovor u Aldu, za klijenta koji je otvoren. Uz svaki prijedlog piše je li odobren, vraćen ili odbijen, tko je odlučio i kada. Klik na ishod vodi na ono što je agent pripremio.

- Zapise možete suziti po datumu i vrsti: **Prijedlozi**, **Odluke osoba**, **Čitanja** i **Neuspjelo**.
- Klik na radnju pokazuje što je agent točno poslao. Osobni podaci radnika tu se ne spremaju.
- Zapisi se ne mogu mijenjati ni brisati.
- Vidite samo module koji su vam uključeni, a administrator vidi sve.

Radnje koje ne pripadaju nijednom klijentu, na primjer popis klijenata ili odbijen poziv, administrator vidi na dnu ekrana **Povezivanje**, pod **Što su agenti radili**. Ondje su i radnje kod obrisanih klijenata.

## Prekid veze

Uz agenta pritisnite križić, **Prekini vezu**, i potvrdite. Ključ odmah prestaje vrijediti i ne može se vratiti. Prekinite vezu i kad računalo s ključem izgubite ili date drugome, pa po potrebi izradite novi ključ.

Kojim tvrtkama agent pristupa mijenjate na ekranu **Korisnici**, kao i za osobe.
