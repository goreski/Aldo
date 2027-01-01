# Dokumenti i provjera

Račune, slike, izvode i tablice dajete agentu, na primjer Claudeu. On ih spremi u Aldo i pripremi prijedlog knjiženja. Vi prijedlog usporedite s izvornikom i odobrite. Dok ga ne odobrite, u knjigama se ništa ne mijenja.

Kako spojiti agenta piše u poglavlju [Povezivanje](povezivanje.md).

## Put jednog dokumenta

1. Dokument date agentu, u Claude Desktopu ili u [razgovoru u Aldu](razgovor.md).
2. Dokument se pojavi na ekranu **Dokumenti**.
3. Ako nešto nije jasno, agent postavi pitanje i čeka vaš odgovor.
4. Kad je prijedlog gotov, čeka vas na ekranu **Provjera**.
5. Pritisnete **Odobri i proknjiži** i tek tada nastaju temeljnica ili račun.

## Ekran Dokumenti

![Dokumenti s pitanjima agenta](slike/dokumenti.webp)

Gore su **Pitanja za vas**. Na pitanje o kontu odaberite konto i pritisnite **Pripremi**. Na drugo pitanje upišite odgovor i pritisnite **Odgovori**. Ako dokument ne treba knjižiti, pritisnite križić, **Samo spremi, bez knjiženja**.

Kod prvog računa novog dobavljača Aldo uvijek pita za konto. Kod sljedećih uzima onaj s prethodnog računa.

| Stanje | Što znači |
| --- | --- |
| Čeka vaš odgovor | agent ima pitanje |
| Čeka agenta | dokument je spremljen, a agent ga još nije obradio |
| Na provjeri | prijedlog je gotov i čeka vas |
| Proknjiženo | dokument je u knjigama |
| Spremljeno | dokument je sačuvan, bez knjiženja |

Klik na naziv dokumenta otvara izvornik sa strane, pa ga možete čitati uz prijedlog.

## Digitalni potpis

Potpisati možete svaki PDF s ekrana **Dokumenti** i svaki ispis, na primjer račun, putni nalog ili bilancu.

1. Uz dokument pritisnite olovku, **Potpiši**. Kod ispisa prvo pritisnite **Ispiši**, pa u pregledu **Potpiši**.
2. Prvi put dodajte svoj certifikat:
   - **Kartica, USB ili certifikat u Windowsu:** priključite karticu ili USB i pritisnite **Pronađi certifikate**. Vrijedi za Finu, Certiliju i osobnu iskaznicu. Uz njih mora biti instaliran program izdavatelja.
   - **Certifikat u datoteci:** odaberite datoteku `.p12` ili `.pfx` i upišite njezinu lozinku.
3. Kliknite na stranicu gdje želite oznaku s imenom i vremenom. Ako je ne želite, isključite **Vidljiva oznaka na dokumentu**.
4. Pritisnite **Potpiši** i upišite PIN ili lozinku. Prozor za PIN može se otvoriti iza preglednika.

Potpisani primjerak sprema se na ekran **Dokumenti**, a izvornik ostaje kakav je. Ako dokument potpisuje više osoba, svaka sljedeća potpisuje već potpisani primjerak.

Kad otvorite potpisani PDF, i onaj koji ste dobili od drugoga, gore piše tko ga je potpisao i je li otad mijenjan. Aldo ne provjerava je li certifikat opozvan, pa važan tuđi potpis provjerite i kod izdavatelja.

Kao vlastoručni vrijedi kvalificirani potpis. Uz takav certifikat na kartici ili USB-u piše „kvalificirani”. Potpisani PDF ne zamjenjuje eRačun ni datoteku za ePoreznu.

## Što sve čeka na Provjeri

Ekran **Provjera** odgovara na jedno pitanje: što čeka vas. Pod **Čeka vas** je sve što je agent pripremio, u jednom popisu. Isplate su prve jer imaju datum, a zatim ide najstarije.

![Popis svega što čeka vašu odluku](slike/provjera.webp)

U svakom redu piše što je pripremljeno, tko je to pripremio i, ako ga ima, iznos. Natpis desno kaže što trebate učiniti:

| Natpis | Što znači |
| --- | --- |
| **Pregledaj i odobri** | sve je spremno, pogledajte i odlučite |
| **Dopuni podatke** | nešto nedostaje, a u redu piše što |
| **Pogledaj pitanje** | agent nešto nije mogao sam odlučiti, pa pita vas |

1. Kliknite na red. Račun, temeljnica i izmjena otvore se odmah za odluku, a obračun plaće, izvod, putni nalog i slično u svom modulu.
2. Odlučite. Aldo zatim sam otvori sljedeći prijedlog. Kad se odlučuje u modulu, iznad ekrana se pojavi gumb **Otvori sljedeći**.
3. Ako o nečemu još ne želite odlučiti, strelicama iznad prijedloga prijeđite na **Sljedeći prijedlog**.

Kad ima više vrsta prijedloga, gumbima iznad popisa ostavite samo jednu, na primjer **Plaće i isplate**. Po popisu možete ići i strelicama na tipkovnici.

Na dnu je sklopljeno ono što agent još priprema. S tim ne trebate ništa. Ondje je i paket koji ste vratili s komentarom, dok ga agent ne ispravi.

Pod **Riješeno** su paketi i izmjene o kojima je već odlučeno. Sve odluke redom su u Povijesti.

### Kad vam prijedlog ne treba

Na kraju svakog reda je znak **Odbaci prijedlog**. Aldo tada traži potvrdu, a možete i odustati. Ako red ima više zapisa, odbacuju se svi, pa pojedine radije potvrdite ili obrišite u njihovu modulu.

Briše se samo ono što je agent predložio, a vi niste potvrdili. Kod izdanog putnog naloga briše se samo predloženi obračun, a nalog ostaje. U knjigama se ne mijenja ništa, a u Povijesti uz prijedlog piše da je odbačen. Odbačeni prijedlog ne može se vratiti, ali ga agent može pripremiti ponovno.

### Agent nije imao sve podatke

Kad agentu nedostaje obavezan podatak, na primjer OIB novog zaposlenika, on spremi ostalo i ne izmišlja ga. Uz prijedlog tada stoji **Dopuni podatke** i piše što nedostaje.

1. Kliknite na prijedlog. Otvara se isti obrazac kao za ručni unos, s podacima koje je agent već upisao.
2. Upišite što nedostaje i provjerite ostalo.
3. Spremite kao i inače. Prijedlog nestaje s popisa, a otvara se sljedeći.

Dok ga ne spremite, ne ulazi ni u evidencije, ni u obračune, ni u knjige. Podatak možete reći i agentu, pa će ga on dopisati.

Tako rade osobe, zaposlenici, odsutnosti, sredstva, putni nalozi, robni dokumenti, ulaganja, najam, računi i temeljnice. Izvod banke mora biti potpun, jer se provjerava prema saldu.

**Povijest** pokazuje sve što je agent radio, i kad je samo čitao podatke. Zato je u njoj više redaka nego na Provjeri.

## Kako odobriti paket

Agent prijedloge slaže u pakete. U jednom paketu može biti jedan račun ili cijeli prijenos iz drugog programa.

![Paket koji čeka odluku](slike/paket.webp)

1. Otvorite **Provjera** i kliknite na paket.
2. Pročitajte što piše gore. Ako postoji popis zbog kojeg se paket ne može odobriti, treba ga prvo ispraviti.
3. Prođite kroz prijedloge. Kliknite na izvornik i usporedite iznos, datum, partnera i konto.
4. Odlučite:

| Gumb | Kad ga koristiti |
| --- | --- |
| **Odobri i proknjiži** | sve je u redu |
| **Izmijeni** | temeljnica je dobra, ali treba promijeniti konto, iznos, datum ili partnera |
| **Vrati s komentarom** | napišite agentu što treba ispraviti, pa će pripremiti novi prijedlog |
| **Izostavi** | jedan prijedlog ne valja, a ostali su u redu |
| **Odbaci** | cijeli paket ne treba |

Olovka **Izmijeni** stoji ispod svake predložene temeljnice. Otvara je kao običan unos, a **Spremi izmjenu** je samo pripremi. U knjige ulazi tek kad paket odobrite. Uz nju zatim piše da je izmijenjena, a zapisano ostaje i ono što je agent predložio. Račun u paketu ne mijenja se ovdje, nego ga vratite s komentarom.

Ako je agent uz neki prijedlog ostavio pitanje, prije odobravanja označite da su pitanja pregledana.

## Česta pitanja

### Zašto se ne nudi kartica?

Kartica radi samo kad je Aldo na Windowsima, na istom računalu na kojem ga otvarate. Ako Aldu pristupate s drugog računala, koristite certifikat u datoteci.

### Zašto ne mogu odobriti paket?

Paket s greškom ne može u knjige. Najčešće nedostaje konto ili partner, duguje i potražuje nisu jednaki, razdoblje je zaključeno, ili se salda ne slažu sa starim programom. Pogrešnu temeljnicu popravite olovkom **Izmijeni**, a za ostalo pritisnite **Vrati s komentarom** da agent ispravi.

### Odobrio sam pogrešan prijedlog. Što sad?

Račun kupcu ispravite novim računom, kako piše u poglavlju [Fakturiranje](fakturiranje.md#ispravak-računa). Ostalo ispravite ili stornirajte na ekranu **Temeljnice**.

### Gdje mogu sam učitati dokument?

XML izvode banke učitavate na ekranu **Izvodi**. Odluku, ugovor i slično možete [priložiti uz temeljnicu](financijsko.md#dokumenti-uz-temeljnicu). Ostale dokumente prima agent ili **Razgovor**, gdje ih prilažete spajalicom.
