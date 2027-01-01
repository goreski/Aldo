# Kako se uključiti

Hvala što želite pomoći. Možete pisati na hrvatskom ili engleskom.

## Bez programiranja

[Otvorite prijavu](https://github.com/goreski/Aldo/issues) i opišite:

- što ste htjeli napraviti,
- što se dogodilo, a što ste očekivali,
- verziju Alda, koja piše u podnožju.

Kad je riječ o propisu, navedite članak ili službenu uputu. Tako se pravilo može odmah provjeriti i upisati.

**Nikad ne šaljite stvarne podatke:** nazive, OIB-e, IBAN-e, izvode, izvoze i snimke zaslona iz svojih knjiga. Isti slučaj ponovite u testnoj tvrtki, koja dolazi s Aldom, ili ga opišite izmišljenim brojevima. Sigurnosni propust prijavite [privatno](SECURITY.md#prijava-ranjivosti).

## Pomozite isprobati

Dio Alda može isprobati samo netko s certifikatom, pristupom ePoreznoj ili računom kod posrednika. Što treba isprobati i kako to javiti piše u [popisu proba](docs/probe.md).

## S kodom

1. Za veću izmjenu prvo otvorite prijavu, da se dogovorimo prije nego što uložite vrijeme.
2. Napravite granu, izmjenu i test s izmišljenim podacima.
3. Pokrenite `npm ci`, `npm run typecheck`, `npm run build` i `npm test`.
4. Otvorite pull request.

Kako je Aldo složen piše u [tehničkom opisu](docs/razvoj.md). Tri pravila vrijede za sve:

- **Jednostavno:** novi ekran ili polje mora opravdati svoje mjesto.
- **Agent predlaže, osoba odobrava:** sve što osoba može u sučelju mora imati put i za agenta, a u knjige ništa ne ulazi bez osobe.
- **Bez vezanja uz jednog pružatelja:** vanjske usluge dodaju se kao zamjenjivi konektori.

Izdanja objavljuje vlasnik repozitorija. Prihvaćeni prijedlog ulazi u sljedeće izdanje, a vi zadržavate autorstvo. Slanjem prijedloga pristajete da se objavi pod licencom [AGPL-3.0-only](LICENSE).

## Nazivi i opisi izmjena

Naziv commita i pull requesta čita i netko tko Aldo vidi prvi put. Zato kaže što se promijenilo za korisnika, a ne koje su datoteke mijenjane.

| Umjesto | Napišite |
| --- | --- |
| `fix bug` | `Račun u stranoj valuti više ne gubi cente` |
| `izmjene u pdv.ts` | `Prijava PDV-a prima ispravak pretporeza` |
| `WIP`, `razno` | podijelite na izmjene koje se daju imenovati |

- Jedna izmjena, jedna rečenica, do 72 znaka, bez točke na kraju.
- U opis ide razlog, što se promijenilo za korisnika i kako je provjereno. Ako nešto nije isprobano, to i napišite.
- Bez stvarnih podataka, privatnih poveznica, internih oznaka i putova s vlastitog računala.
