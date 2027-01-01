# Serverska verzija

Aldo radi na jednom računalu, a svi u uredu otvaraju ga u pregledniku. Na njihovim se računalima ništa ne instalira.

## Što treba

- Računalo ili virtualni server s Linuxom koji stalno radi, s barem 2 GB memorije.
- Docker, a za nove verzije i git. Ako ih nema: `sudo apt install -y git` i `curl -fsSL https://get.docker.com | sudo sh`.
- Slobodna vrata 80 i 443.
- Adresa. Najbolja je domena, na primjer `aldo.mojured.hr`, koja vodi na taj server. Za rad samo unutar ureda dovoljna je IP adresa ili ime servera.

## Postavljanje

Sa stranice [Releases](https://github.com/goreski/Aldo/releases) preuzmite `Aldo-Server.tar.gz`, prebacite ga na server i ondje pokrenite:

```sh
tar -xzf Aldo-Server.tar.gz
cd aldo
./server/postavi.sh
```

Naredba pita za adresu, složi i pokrene Aldo te ispiše poveznicu. Na njoj napravite administratora, ili pritisnite „Već imam Aldo, vrati iz kopije” ako selite podatke s drugog računala. Ostale korisnike zatim dodajete u samom Aldu.

Ako korisnik na serveru ne smije pokretati Docker, ispred naredbe dodajte `sudo`.

Umjesto paketa možete uzeti i kod: `git clone https://github.com/goreski/Aldo.git aldo`. Sve ostalo je isto.

## Baza podataka

Uz Aldo se sam postavi i PostgreSQL. Lozinku napravi postavljanje i zapiše je u `server/.env`, a baza nije dostupna izvan servera. Možete odabrati i drugo:

| Naredba | Baza |
| --- | --- |
| `./server/postavi.sh` | PostgreSQL, postavljen uz Aldo |
| `./server/postavi.sh --baza sqlite` | SQLite, bez zasebnog programa za bazu |
| `./server/postavi.sh --baza postgres://korisnik:lozinka@server/baza` | vaš PostgreSQL, verzija 16 ili novija |

Bira se pri prvom postavljanju, a poslije ostaje isto i bez te mogućnosti. Sa SQLitea na PostgreSQL prelazi se naredbom `./server/postavi.sh --baza postgres`: Aldo sam preseli podatke, a stare datoteke ostavi sa strane. Za drugi smjer napravite sigurnosnu kopiju i vratite je na novom serveru.

## Certifikat za HTTPS

- **Domena:** certifikat se pribavlja i obnavlja sam. Server zato mora biti dostupan s interneta na vratima 80 i 443. Naredba pričeka certifikat, a ako ga nema, napiše što treba ispraviti.
- **Rad samo u uredu:** Aldo izda vlastiti certifikat, pa preglednici upozoravaju dok na svako računalo ne dodate datoteku `server/aldo-certifikat.crt`, i to među pouzdane izdavatelje (Trusted Root Certification Authorities). Claude Desktop takvom certifikatu ne vjeruje, pa za rad s njim odaberite domenu.
- **Domena koja se ne vidi s interneta:** u `server/.env` upišite `ALDO_CERTIFIKAT="tls internal"` i ponovno pokrenite `./server/postavi.sh`.

## Nova verzija

Server svaku noć, malo iza tri, sam provjeri ima li nove verzije i postavi je. Nova se pripremi dok stara radi, pa prekid traje nekoliko sekundi. Ako se ne pokrene, vrati se stara, a sljedeći pokušaj čeka novu verziju. Što se događalo piše u `server/nadogradnja.txt`. Za to treba program `cron`, koji većina servera već ima.

Ne želite li da se nadograđuje sam, pokrenite `./server/postavi.sh --nadogradnja ne`, a natrag s `da`. Odmah se nadograđuje naredbom `./server/nadogradi.sh`, a ručno ovako:

```sh
git pull
./server/postavi.sh
```

Prije promjene baze sam napravi kopiju podataka.

## Podaci i kopije

Podaci su u Dockerovim spremištima na disku servera: dokumenti u `aldo-podaci`, a baza PostgreSQL u `aldo-baza`. Ostaju i nakon nove verzije i nakon `docker compose down -v`. Obrisala bi ih samo naredba `docker volume rm`.

Sigurnosnu kopiju pravi administrator u Aldu, na ekranu „O aplikaciji”, i sprema je na drugo računalo. Zaključana je lozinkom koju pri tome zada. U njoj su i dokumenti i baza, a može se vratiti na bilo koju od te dvije baze. Aldo redovite kopije ne radi sam.

Lozinke i ključevi za povezane usluge u bazi su šifrirani. Ključ je u spremištu `aldo-podaci`, u datoteci `/podaci/podaci.kljuc`, pa ga u bazi i njezinu ispisu nema.

## Obnova pristupa

Ako jedini administrator ostane bez lozinke, ili bez mobitela i rezervnih kodova, u mapi `server` pokrenite:

```sh
docker compose exec aldo node src/obnovi.ts
```

Otvorite poveznicu koju ispiše i postavite novu lozinku. Vrijedi 15 minuta i jednom.

## Druge naredbe

Pokreću se u mapi `server`:

| Naredba | Što radi |
| --- | --- |
| `docker compose logs aldo` | ispis Alda, za podršku |
| `docker compose stop` | gasi Aldo |
| `docker compose up -d` | ponovno ga pokreće |
| `docker compose exec aldo ls /podaci/backup` | popis kopija na serveru |

Nakon ponovnog pokretanja računala Aldo se pokrene sam.
