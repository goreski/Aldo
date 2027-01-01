**Ovo je beta izdanje, pa su greške još moguće.** Ne koristite ga kao jedini program za knjige i redovito radite sigurnosne kopije. Grešku [prijavite](https://github.com/goreski/Aldo/issues), bez stvarnih podataka.

## Preuzimanje

Za rad na jednom računalu odaberite osobnu verziju. Ako u Aldu treba raditi više ljudi, postavite serversku.

Odaberite datoteku za svoje računalo:

| Računalo | Datoteka |
| --- | --- |
| Windows 10 i 11 | `Aldo-Windows.exe` |
| Mac s Appleovim čipom (M1 i noviji), macOS 13 ili noviji | `Aldo-Mac-Apple-cip.dmg` |
| Mac s Intelovim procesorom, macOS 13 ili noviji | `Aldo-Mac-Intel.dmg` |
| Ubuntu, Mint, Debian | `Aldo-Linux.deb` |
| Drugi Linux | `Aldo-Linux.AppImage` |
| Server za više korisnika, Linux s Dockerom | `Aldo-Server.tar.gz` |

Koji Mac imate piše pod Appleovim izbornikom, na „O ovom Macu”. Ostale datoteke Aldo koristi sam, pa vam ne trebaju.

## Instalacija

Aldo još nema plaćeni potpis Microsofta i Applea, pa vas računalo pri prvom otvaranju upozori. Nastavite samo ako ste datoteku preuzeli s ove stranice.

**Windows**

1. Otvorite preuzetu datoteku.
2. Na plavom prozoru pritisnite „Više informacija” (More info), pa gumb za pokretanje (Run anyway).
3. Aldo se instalira i otvori. Poslije ga otvarate ikonom na radnoj površini.

**Mac**

1. Otvorite preuzetu datoteku i povucite Aldo u mapu Programi (Applications).
2. Otvorite Aldo. Mac javi da ga ne može provjeriti. Zatvorite tu poruku.
3. Otvorite postavke sustava, Privatnost i sigurnost (Privacy & Security). Pri dnu, uz poruku o Aldu, pritisnite gumb za otvaranje (Open Anyway) i potvrdite lozinkom.

**Linux**

- `.deb`: otvorite ga dvostrukim klikom i pritisnite instalaciju, ili pokrenite `sudo apt install ./Aldo-Linux.deb`.
- `.AppImage`: u svojstvima datoteke dopustite pokretanje, pa je otvorite.

Nove verzije poslije se na Windowsima postavljaju same, pri otvaranju Alda.

**Server**

Uz Docker na serveru dovoljno je pokrenuti ovo, u mapi u koju ste spremili datoteku:

```sh
tar -xzf Aldo-Server.tar.gz
cd aldo
./server/postavi.sh
```

Naredba pita za adresu, postavi Aldo i bazu te ispiše poveznicu za prvog korisnika. Ostalo piše u [uputama za server](https://github.com/goreski/Aldo/blob/main/server/POSTAVLJANJE.md).

## Prvo otvaranje

Upišite svoje ime, korisničko ime i lozinku. Time postajete administrator. Uz Aldo dolazi i testna tvrtka na kojoj možete vježbati.

Ako Aldo već imate na drugom računalu ili serveru, ondje napravite sigurnosnu kopiju na ekranu „O aplikaciji”. Ovdje pritisnite „Već imam Aldo, vrati iz kopije”, odaberite tu datoteku i upišite lozinku koju ste joj zadali.

Podaci ostaju na vašem računalu. Mapu otvara izbornik „Aldo”, pa „Otvori mapu s podacima”.

Ako zaboravite lozinku ili ostanete bez mobitela za drugi korak prijave, u istom izborniku odaberite „Obnovi pristup”.
