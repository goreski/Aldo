# Izdavanje

Za vlasnika. Izdanje je commit na grani `main` koji je vlasnik potpisao. Korisnicima `npm start` donosi samo izdanja.

## Beta

Prvo javno izdanje je beta, jer su greške još moguće, a dio funkcija nije isproban uživo. Zato probe za koje treba certifikat ili pristup ne zadržavaju objavu, nego ih prepuštamo zajednici, prema [popisu proba](docs/probe.md).

- **Gdje piše:** na vrhu README-a, uz logo i broj verzije u Aldu, u naslovu izdanja i na vrhu `namizje/PREUZIMANJE.md`, koji je opis svakog izdanja.
- **Na GitHubu ne označujte *Set as a pre-release*.** Takvo izdanje ne otvara poveznica za preuzimanje, a instalirani Aldo ga ne nudi kao novu verziju.
- **Kad proba uspije:** maknite je iz `docs/probe.md` i s popisa u README-u.
- **Kraj bete:** `BETA` u `web/src/OAplikaciji.tsx`, naslov izdanja u `.github/workflows/instalacije.yml` i rečenice u README-u i `namizje/PREUZIMANJE.md`.

## Jednom: ključ

Naredbe su za PowerShell na Windowsima.

1. Napravite ključ na svom računalu i zadajte mu lozinku. Druga naredba traži lozinku i ispiše javni ključ, pa odmah znate da lozinka vrijedi:

   ```powershell
   mkdir -Force "$HOME\.ssh" | Out-Null; ssh-keygen -t ed25519 -C "Aldo izdanja" -f "$HOME\.ssh\aldo-izdanja"
   ssh-keygen -y -f "$HOME\.ssh\aldo-izdanja"
   ```

2. Datoteku `aldo-izdanja` nikome ne šaljite i ne stavljajte u repozitorij. Kopiju držite na mjestu koje nije na internetu, na primjer na USB-u u sefu, a lozinku odvojeno od nje.
3. Sadržaj datoteke `aldo-izdanja.pub` javan je. Dodajte ga na popis `KLJUCEVI` u `src/izvornost.ts`.
4. Na računalu na kojem želite odmah dobivati sve s grane `main`, a ne samo izdanja, jednom pokrenite `setx ALDO_AZURIRAJ main` i otvorite novi prozor. Napravite to prije nego što ključ uđe u `main`, jer se bez toga nove verzije više ne povlače do prvog potpisanog izdanja.
5. Otisak ključa (`ssh-keygen -lf "$HOME\.ssh\aldo-izdanja.pub"`) objavite na [Zenodu](https://zenodo.org), da ga se može provjeriti i ako netko preuzme GitHub račun. Koraci su [niže](#otisak-ključa-na-zenodu).
6. Ako želite da GitHub uz izdanje piše *Verified*, dodajte isti javni ključ na <https://github.com/settings/keys> kao **Signing Key**.

Izgubljeni ključ ne može se nadomjestiti: korisnici bi novu verziju tada morali povući ručno. Zato se novi ključ dodaje na popis dok stari još postoji, i to izdanjem potpisanim starim ključem. Ako je ključ ukraden, odmah tako objavite izdanje bez njega i obavijestite korisnike.

### Otisak ključa na Zenodu

Zenodo je besplatan javni arhiv CERN-a. Objava je trajna, pa se radi tek kad je repozitorij javan i kad postoji prvo potpisano izdanje.

1. Otvorite račun preko ORCID-a, a ne preko GitHuba, da ne ovisi o istom računu. Na ORCID-u uključite prijavu u dva koraka.
2. Napravite novi zapis vrste *Software* s licencom AGPL-3.0. Priložite ZIP koda tog izdanja i datoteku `otisak.txt` s ispisom naredbe iz 5. koraka. Otisak upišite i u opis.
3. Prije objave usporedite otisak s onim na svom računalu. Datoteke se poslije objave mogu ispravljati samo 30 dana.
4. Dobiveni DOI, trajnu adresu zapisa, upišite u [SECURITY.md](SECURITY.md).

Novi zapis ne treba za svako izdanje, nego samo kad se promijeni ključ. Tada objavite novu verziju istog zapisa.

## Svako izdanje

```sh
git pull
npm run izdaj
```

Naredba pokaže što se promijenilo od prošlog izdanja, pita za potvrdu, potpiše i objavi. Prije potvrde pregledajte izmjene i jesu li testovi prošli.

## Instalacije za Windows, Mac, Linux i server

1. Na GitHubu otvorite **Actions → instalacije → Run workflow**, ostavite *svi* sustavi, označite *Pripremi nacrt izdanja* i pokrenite. GitHub izradi instalacije, svaku instalira i isproba, pa pripremi nacrt izdanja. U nacrt sam doda i `Aldo-Server.tar.gz`, paket za server s Dockerom.
2. Nacrt je na stranici **Releases** i vidite ga samo vi. Preuzmite instalaciju za svoje računalo i otvorite je.
3. Pritisnite **Publish release**. Tek tada je dobivaju korisnici, a instalirani Aldo sam javi da postoji nova verzija.

- Kad postoji ključ, prvo pokrenite `npm run izdaj`, da izdanje dobije već potpisanu oznaku.
- Povučeno izdanje zamijenite novim s većim brojem. Aldo se ne vraća na stariju verziju, jer je baza možda već nadograđena.

## Postavke GitHuba

1. **Settings → Rules → Rulesets**, pravilo za granu `main`: zabrani brisanje i *force push*, traži pull request i uspješnu provjeru `test`. Popis izuzetaka ostavite prazan.
2. Drugo pravilo, za oznake `v*`: zabrani izmjenu i brisanje.
3. **Settings → Actions → General**: odobrenje za pokretanje provjera za sve vanjske suradnike, a dozvole tokena samo za čitanje.
4. **Settings → Advanced Security**: uključite Dependabot alerts, Secret scanning, Push protection, Code scanning i Private vulnerability reporting.
5. Na svom GitHub računu uključite prijavu u dva koraka, najbolje pristupnim ključem.

## Tuđi prijedlozi

Prijedlog mijenja samo svoju kopiju dok ga vlasnik ne spoji. Posebno pregledajte izmjene u `package.json`, `package-lock.json`, `.npmrc`, `.github/`, `namizje/`, `src/namizje.ts`, `src/azuriranje.ts`, `src/pokreni.ts`, `src/pripremi.ts`, `src/izvornost.ts`, `src/server/prijava.ts` i u datotekama `vite.config.ts`, jer se odatle može pokrenuti program na računalu korisnika ili zaobići prijava.
