# Kako dodati način digitalnog potpisivanja

Aldo sam sastavlja potpis u PDF-u, a način potpisivanja samo potpiše zadane bajtove ključem koji čuva. Zato su za novoga potrebni jedna datoteka i jedan redak. Svaka osoba bira svoj.

| Način | Datoteka | Gdje je ključ |
| --- | --- | --- |
| Kartica, USB ili certifikat u Windowsu | `src/server/potpisi/windows.ts` | na uređaju, ili u Windowsima |
| Certifikat u datoteci | `src/server/potpisi/datoteka.ts` | u datoteci .p12, zaključan lozinkom |

## Koraci

1. Napravite `src/server/potpisi/<ime>.ts` koji izvozi objekt vrste `NacinPotpisa` iz `potpis.ts`.
2. Dodajte ga u `NACINI_POTPISA` u `src/server/potpisi/index.ts`. Oznaka se sprema uz certifikat, pa je poslije ne mijenjajte. Obrasci nastaju iz `polja` i `uzPotpis`.
3. Naziv, opis i nazive polja prevedite u `web/src/en.ts`.
4. Napišite testove po uzoru na `test/potpisi.test.ts`.

## Što način mora poštovati

- **`pronadji`** vraća certifikate s lancem izdavatelja. U `pristup` ne smije staviti lozinku, PIN ni otključani ključ.
- **`potpisi`** dobiva bajtove i potpisuje njihov SHA-256. RSA ide po PKCS #1 v1.5, a ECDSA u DER-u. Usluzi u oblaku dovoljno je poslati sažetak, pa dokument ne napušta Aldo.
- **Tajna polja** imaju `tajno: true` i ne smiju ući u poruku greške.
- Aldo prije spremanja sam provjeri odgovara li potpis certifikatu.

## Potpis u oblaku

Certilia ima javno opisan [ePotpis](https://developer.certilia.com/docs/en/esign/overview/), koji uz svoje certifikate u oblaku prima i osobnu iskaznicu te Finin USB. Za njega treba:

- organizacija i usluga potpisivanja naručena na portalu Certilije
- HTTPS adresa na koju Certilia vraća potpis, pa Aldo mora biti dostupan s interneta
- korak u kojem osoba potpisuje na stranici Certilije. Ovo sučelje ga zasad nema, jer `potpisi` čeka odgovor u istom zahtjevu.

Fina za [integraciju](https://www.fina.hr/digitalne-usluge/e-potpis/integracija-potpisnih-rjesenja) upućuje na upit, a javnog opisa sučelja nema. Provjereno 24. prosinca 2026.

## Provjera nakon izmjene

`pades.ts` i `cms.ts` provjerite i alatom izvan Alda, na primjer `pdfsig potpisano.pdf` iz Popplera. PowerShell put testira se na Windowsima u GitHub Actions, s certifikatom koji test sam izradi.
