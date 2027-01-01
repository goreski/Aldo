# Kako dodati sustav iz kojeg se knjiži plaća

Neki klijenti plaću ne obračunavaju u Aldu. Aldo tada pročita gotov obračun i samo ga proknjiži. Ostatak programa ne zna koji je sustav odabran.

| Sustav | Datoteka | Klijenti |
| --- | --- | --- |
| COP (Fina) | `src/uvoz/place/cop.ts` | proračunski korisnici |

## Koraci

1. Napravite `src/uvoz/place/<ime>.ts` koji izvozi objekt vrste `IzvorPlace` iz `src/vanjskePlace.ts`. Osim naziva sadrži:
   - `vrste`: kojim se klijentima nudi,
   - `adresa`: gdje se osoba prijavljuje u taj sustav,
   - `uputa`: koje datoteke treba preuzeti,
   - `procitaj`: iz datoteka vraća `VanjskiObracun`. `obustave` su `null` kad ih datoteka ne sadrži, a `elementi` su `null` bez analitike.
2. Dodajte ga u `IZVORI_PLACE` u `src/uvoz/place/index.ts`. Ključ se sprema uz knjiženje, pa ga poslije ne mijenjajte.
3. Prevedite `uputa` i poruke u `web/src/en.ts`.
4. Napišite testove po uzoru na `test/vanjskePlace.test.ts`.

`procitaj` ništa ne upisuje. Neka odbije datoteku drugog klijenta i obračun u kojem bruto bez doprinosa i poreza nije jednak neto plaći. U `zaPrilog` vraća samo datoteke bez podataka o radnicima, jer se spremaju uz temeljnicu.

## Što COP nudi

Provjereno 28. prosinca 2026. u [Fininim uputama](https://www.fina.hr/registar-zaposlenih):

- **Javnog sučelja za dohvat obračuna nema.** Na `copihrm.fina.hr/api` ustanova samo šalje XML u COP (radna mjesta, zaposlenike, povijest plaća), uz certifikat na kartici. Te sheme Fina daje na zahtjev.
- **Rekapitulacija obračuna plaće** preuzima se kao PDF, CSV ili XLS, sintetička i analitička. Raspored stupaca nije objavljen. Zato `cop.ts` traži redove po nazivima iz [korisničke upute](https://www.fina.hr/ngsite/content/download/13628/207450/1), poglavlje 6.3.5., a obračun prima samo kad se zbrojevi slažu. Čitanje još nije isprobano na stvarnoj datoteci iz COP-a.
- **JOPPD** se preuzima kao XML po službenoj shemi `ObrazacJOPPD-v1-1`. Nema obustava ni naziva elemenata plaće.
