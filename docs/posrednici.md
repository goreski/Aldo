# Kako dodati posrednika za eRačune

Aldo je otvoren za sve informacijske posrednike. Ostatak programa ne zna koji je odabran, pa su za novoga potrebni samo jedna datoteka i jedan redak. Svaki klijent ima svojega posrednika i svoje pristupne podatke.

| Posrednik | Datoteka | Opis sučelja |
| --- | --- | --- |
| mer (Moj-eRačun) | `src/server/posrednici/mer.ts` | [manual.moj-eracun.hr](https://manual.moj-eracun.hr/) |
| ePoslovanje | `src/server/posrednici/eposlovanje.ts` | [doc.eposlovanje.hr](https://doc.eposlovanje.hr/) |

## Koraci

1. Napravite `src/server/posrednici/<ime>.ts` koji izvozi objekt vrste `Posrednik` iz `posrednik.ts`. Što radi svaka funkcija piše [niže](#funkcije-posrednika).
2. Dodajte ga u `POSREDNICI` u `src/server/posrednici/index.ts`. Ključ se sprema uz poslane račune, pa ga poslije ne mijenjajte. Posrednik se odmah pojavljuje u podacima tvrtke, a obrazac za prijavu nastaje iz `polja`.
3. Nazive polja prevedite u `web/src/en.ts`.
4. Napišite testove po uzoru na `test/eposlovanje.test.ts`. Mrežu zamjenjuje `mreza.dohvati`, pa se u testovima ništa ne šalje.
5. Prije pravog rada prođite sve radnje u testnoj okolini posrednika.

## Funkcije posrednika

| Naziv | Što radi |
| --- | --- |
| `polja` | Što administrator upisuje. Vrijednosti ostaju na poslužitelju i nikad se ne vraćaju |
| `provjeri` | Baca grešku ako prijava ne vrijedi |
| `posalji` | Predaje eRačun u obliku UBL 2.1 i vraća njegovu oznaku kod posrednika |
| `nadji` | Oznaka računa koji smo već poslali, ili `null` |
| `stanje` | Je li račun poslan, preuzet, prihvaćen ili odbijen. Opis je razlog odbijanja ili neuspjeha |
| `primljeni` | eRačuni koje su nam poslali drugi, od zadanog dana. Smije vratiti i one koje Aldo već ima |
| `preuzmi` | XML primljenog eRačuna |
| `prijaviNaplatu` | Prijavljuje Poreznoj upravi naplatu računa koji smo izdali |
| `odbij` | Odbija primljeni račun i to prijavljuje Poreznoj upravi. Vrsta `N`: podaci se ne slažu, ali porez je isti. `U`: utječu na porez. `O`: ostalo |

## Što posrednik mora poštovati

- **Mreža:** svi pozivi idu kroz `zahtjev()`. On postavlja rok, ne slijedi preusmjeravanja i pazi da pristupni podaci ne uđu u poruku greške.
- **Trajna i prolazna greška:** `OdbioPosrednik` znači da isti zahtjev neće proći ni drugi put, pa Aldo čeka osobu. Svaka druga greška je prolazna i Aldo pokušava ponovno svakih deset minuta. `zahtjev()` odgovore 4xx smatra trajnima, osim 408 i 429. Ako posrednik i prolazne smetnje javlja kao 400, prepoznajte ih kao `PROLAZNO` u `eposlovanje.ts`.
- **Isti račun ne smije otići dvaput:** `nadji` se poziva prije svakog ponovnog slanja i vraća `null` samo kad posrednik sigurno nema račun. Ako to ne može saznati, neka baci grešku.
- **`provjeri` ništa ne mijenja.** Dobro je da uhvati krivi OIB i isključenu fiskalizaciju prije prvog računa.
- **Prijava Poreznoj upravi:** eRačun fiskalizira posrednik. Ako to nije uspjelo, `stanje` vraća `neuspjelo` s opisom.
- **Kupac izvan adresara:** ako mu posrednik ne može dostaviti račun, treba ga samo prijaviti Poreznoj upravi, a `stanje` neka u opisu kaže da kupcu račun treba poslati drugačije.
- **`odbij` se smije ponoviti** kad je prekinut na pola.

## Oblik eRačuna

`src/eracun.ts` sastavlja UBL 2.1 prema hrvatskoj specifikaciji i isti je za sve posrednike. Nakon svake promjene provjerite ga sljedećim provjerama. Prve dvije objavljuje Porezna uprava na [porezna.gov.hr](https://porezna.gov.hr/):

- XSD: `xmllint --noout --schema UBL-Invoice-2.1.xsd racun.xml`
- Schematron `HR-CIUS-EXT-EN16931-UBL.sch`, za koji treba alat s XSLT-om 2 ili novijim, na primjer Saxon.
- Europska pravila EN 16931, gotov XSLT iz [ConnectingEurope/eInvoicing-EN16931](https://github.com/ConnectingEurope/eInvoicing-EN16931). Upozorenja `UBL-CR` na hrvatske dodatke su očekivana.

Prve dvije provjere zadnji su put prošli svi oblici 23. prosinca 2026., prema pravilima od 13. ožujka 2026. i onima koja vrijede od 1. siječnja 2027.: sve stope PDV-a, prijenos porezne obveze, oslobođenja, stopa 0 %, tvrtka izvan sustava PDV-a, obračun po naplati, popust i ispravak. Sve tri su 28. prosinca 2026. prošli račun za predujam, njegov storno i povrat, konačni račun, porez na potrošnju i povratna naknada.

Popis šifri KPD je u `src/sifre/kpd.txt`. Kako se osvježava piše u [šifrarnicima](sifrarnici.md#kpd-2025).
