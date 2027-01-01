# Novac

Modul ima dva ekrana: **Izvodi** za račune u banci i **Blagajna** za gotovinu.

## Izvodi

### Učitavanje

1. U internetskom bankarstvu preuzmite izvod kao XML, u obliku `camt.053`.
2. Otvorite **Novac**, pa **Izvodi**, i povucite datoteku na označeno mjesto. Može i više njih odjednom.
3. Kad se račun u banci pojavi prvi put, odaberite konto na kojem se vodi.

Izvod koji imate samo u PDF-u dajte agentu, pa će ga upisati on. Aldo prima izvod samo ako početno stanje i sve stavke daju završno stanje. Zasad se čitaju izvodi u eurima.

![Popis izvoda](slike/izvodi.webp)

### Pregled i knjiženje

Aldo za svaku stavku predloži konto i račun koji se njome zatvara. Gleda broj računa u pozivu na broj, partnera, iznos i kako je ista stavka knjižena prije.

![Izvod sa stavkama za provjeru](slike/izvod.webp)

1. Otvorite izvod i pritisnite **Za provjeru**, da vidite samo nesigurne stavke.
2. Ako je prijedlog dobar, pritisnite kvačicu, **U redu je**.
3. Ako nije, pritisnite zupčanik, **Promijeni**, i odaberite račun ili konto. Jednu uplatu možete podijeliti na više računa.
4. Pritisnite **Proknjiži izvod**. Stavka bez konta zaustavlja knjiženje.

Kad proknjižite izvod, plaćeni računi nestaju s ekrana [Otvorene stavke](partneri.md#otvorene-stavke).

### Izvod koji je već proknjižen

Aldo pri učitavanju prepozna stavke koje su već u knjigama, bez obzira na to jesu li proknjižene temeljnicom, prenesene iz drugog programa ili s drugog izvoda istog računa. Uz njih piše **Već u knjigama** i broj temeljnice, i ne knjiže se ponovno. Ako su takve sve stavke, izvodu ne treba više ništa.

- Kad se datum razlikuje za nekoliko dana, ili je istih stavki na izvodu više nego u knjigama, stavka je **Za provjeru**. Potvrdite je kvačicom.
- Ako je to ipak druga stavka, pritisnite zupčanik i odaberite konto, pa će se proknjižiti.
- Ako ste promet proknjižili nakon što ste izvod učitali, otvorite izvod i pritisnite **Označi kao proknjiženo**. Dok to ne učinite, izvod se ne može proknjižiti.

### Pogreška u izvodu

Dok izvod nije proknjižen, slobodno ga mijenjajte ili obrišite i učitajte ponovno. Proknjiženi izvod otvorite i pritisnite **Poništi knjiženje**. Aldo stornira cijeli izvod i vraća ga na uređivanje.

## Blagajna

![Blagajna](slike/blagajna.webp)

Prije prve uplatnice u [podacima tvrtke](novi-klijent.md#2-podaci-tvrtke) odaberite konto blagajne i upišite blagajnički maksimum prema odluci tvrtke.

1. Pritisnite **Nova uplatnica** kad novac ulazi, a **Nova isplatnica** kad izlazi.
2. Upišite tko je uplatio ili primio novac i svrhu.
3. Odaberite račun koji se plaća ili konto, i upišite iznos.
4. Pritisnite **Izdaj i proknjiži**, a zatim ispišite nalog za potpis.

Uplatnice i isplatnice imaju zaseban niz brojeva za svaku godinu. Isplata ne može biti veća od novca u blagajni, a Aldo upozori kad je u blagajni više od maksimuma. Blagajnički izvještaj za razdoblje ispisujete gumbom **Ispiši**.

Pogrešan nalog otvorite i pritisnite **Storniraj**.
