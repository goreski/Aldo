# Pomozite isprobati

Aldo prolazi automatske testove i službene sheme, ali dio posla može potvrditi samo netko s pravim certifikatom, pristupom ili uređajem. Ako nešto od ovoga imate, dovoljna je i jedna proba. Vrijedi i kad sve prođe, jer tek tada znamo da radi.

## Što treba isprobati

| Proba | Što vam treba | Kako |
| --- | --- | --- |
| **Fiskalizacija računa** | [Finin demo certifikat](https://www.fina.hr/finadigicert/certifikati-za-testiranje-i-demonstraciju) za fiskalizaciju | U testnoj okolini izdajte račun potrošaču. Treba dobiti JIR. Isprobajte i ispravak te napojnicu. |
| **eRačun, ePoslovanje** | račun u [testnoj okolini](https://eposlovanje.hr/za-developere/) i API ključ | Pošaljite račun, pa provjerite stanje, primljene račune, odbijanje i prijavu naplate. |
| **eRačun, mer (Moj-eRačun)** | pristup njihovoj demo okolini | Isto kao gore. |
| **ePorezna: PDV, ZP i PDV-S** | pristup ePoreznoj za svoju tvrtku | Učitajte [XML iz Alda](../web/upute/pdv.md#predaja-prijave) i stanite prije potpisa i predaje. |
| **ePorezna: JOPPD** | isto | Učitajte [XML za plaću ili isplatu](../web/upute/place.md#joppd) i stanite prije predaje. Od 1. veljače 2027. vrijedi novi obrazac, pa pomaže proba i prije i poslije. |
| **ePorezna: porez na dobit** | isto | Učitajte [XML prijave PD](../web/upute/financijsko.md#porez-na-dobit) i stanite prije predaje. |
| **ePorezna: porez na potrošnju** | isto, za ugostitelje | Učitajte [XML obrasca PP-MI-PO](../web/upute/fakturiranje.md#porez-na-potrošnju-i-povratna-naknada) i stanite prije predaje. |
| **Potpis karticom** | kartica, USB ili osobna iskaznica s certifikatom, Windows | [Potpišite PDF](../web/upute/dokumenti.md#digitalni-potpis) iz testne tvrtke i otvorite ga u Adobe Readeru. |
| **Plaće iz COP-a** | pristup Fininu COP-u, za proračunske korisnike | Učitajte [rekapitulaciju u CSV-u](../web/upute/place.md#plaća-iz-cop-a) i usporedite iznose. |
| **Izvodi za ulaganja** | račun na Trading 212, Trade Republicu, Revolutu ili Krakenu | Učitajte [izvod](../web/upute/ulaganja.md#izvodi-platformi) i usporedite ga s aplikacijom platforme. |
| **Instalacija** | Windows, Mac ili Linux | [Instalirajte Aldo](../namizje/PREUZIMANJE.md), a poslije i prvu nadogradnju. |
| **Server** | server s Dockerom i domena | [Postavite Aldo](../server/POSTAVLJANJE.md), otvorite ga s drugog računala i vratite sigurnosnu kopiju. |
| **Proba u pregledniku** | mobitel, Mac ili iPad | Otvorite [probu](https://goreski.github.io/Aldo/), izdajte račun i otvorite njegov PDF. Zatvorite stranicu, pa provjerite je li račun ostao. |
| **Godišnji izvještaji** | računovodstveno znanje, certifikat ne treba | Na testnoj tvrtki pregledajte bilancu, račun dobiti i gubitka i zaključna knjiženja. |

## Prije probe

- **Fiskalizacija i eRačun:** napravite [zasebnog klijenta](../web/upute/novi-klijent.md) s izmišljenim kupcima i odaberite testnu okolinu, i za certifikat i za posrednika. Klijent mora imati OIB na koji glasi certifikat. Testnoj tvrtki se oni ne mogu dodati. [Kako se postavljaju](../web/upute/fakturiranje.md#fiskalizacija-i-eračuni).
- **ePorezna:** nemojte predati obrazac samo zbog probe. Predana prijava je stvarna.
- **Svoje podatke** unosite samo u Aldo na svom računalu. Nama ne trebaju.

## Kako javiti

[Ispunite kratku prijavu](https://github.com/goreski/Aldo/issues/new?template=proba.yml). Trebamo samo:

- što ste isprobali i je li uspjelo,
- verziju Alda iz podnožja,
- ako nije uspjelo, na kojem koraku je stalo i što je pisalo. Iz poruke prvo izbrišite nazive, OIB-e, brojeve računa i iznose.

Kad Aldo krivo pročita datoteku iz COP-a ili s platforme, prepišite samo nazive stupaca i jedan redak s izmišljenim vrijednostima. To je dovoljno za ispravak.

**Prijave su javne. Nikad ne šaljite:**

- certifikat (`.p12`, `.pfx`), lozinku, PIN ni API ključ,
- izvorne datoteke: XML, izvod, rekapitulaciju, račun, potpisani PDF, sigurnosnu kopiju ili izvoz iz Alda,
- snimke zaslona na kojima se vide stvarni podaci.

Ako ste ključ ili certifikat ipak objavili, odmah ga opozovite kod izdavatelja, jer brisanje prijave nije dovoljno. Sigurnosni propust prijavite [privatno](../SECURITY.md#prijava-ranjivosti).
