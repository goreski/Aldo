# Kako dodati pružatelja e-pošte

Aldo e-poštom šalje samo kodove za potvrdu osjetljivih radnji i obavijesti administratorima. Ostatak programa ne zna tko poruku prenosi, pa su za novi način slanja potrebni samo jedna datoteka i jedan redak.

| Način | Datoteka | Za koga |
| --- | --- | --- |
| SMTP | `src/server/posta/smtp.ts` | gotovo svaki pružatelj i vlastiti poslužitelj |

## Koraci

1. Napravite `src/server/posta/<ime>.ts` koji izvozi objekt vrste `Posta` iz `posta.ts`.
2. Dodajte ga u `POSTE` u `src/server/posta/index.ts`. Ključ se sprema u postavke, pa ga poslije ne mijenjajte. Obrazac na ekranu Povezivanje nastaje iz `polja`.
3. Naziv i nazive polja prevedite u `web/src/en.ts`.
4. Napišite testove po uzoru na `test/brisanje.test.ts`.

## Što način slanja mora poštovati

- **`provjeri` ništa ne šalje**, samo potvrdi da prijava vrijedi.
- **`posalji` baca grešku** kad pružatelj nije preuzeo poruku. Aldo tada kod ne priznaje.
- **Tajna polja** imaju `tajno: true`. Ne vraćaju se pregledniku i ne smiju ući u poruku greške.
- **Veza je šifrirana.** SMTP bez TLS-a radi samo prema programu na istom računalu.
