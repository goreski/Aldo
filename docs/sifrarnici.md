# Šifrarnici

Općine, države, djelatnosti i oznake s obrazaca nalaze se uz program, pa izbor po nazivu radi i bez interneta. Popis kataloga je `KATALOZI` u `src/sifre/index.ts`, a čitaju ih isti ekrani i agenti (`sifre_popis`).

| Katalog | Gdje je | Izvor | Kad ga treba provjeriti |
| --- | --- | --- | --- |
| Općine i gradovi, stope i uplatni računi | `src/stopeDohotka.ts` | [Porezna uprava, stope godišnjeg poreza na dohodak](https://porezna-uprava.gov.hr/hr/porezne-stope-godisnjeg-poreza-na-dohodak/4764) | svake godine, u prosincu |
| Prilozi 1. do 6. obrasca JOPPD | `src/sifre/joppd.ts` | [Porezna uprava, obrazac JOPPD](https://porezna-uprava.gov.hr/hr/joppd/3956), stanje NN 157/2025 | kad se mijenja Pravilnik o porezu na dohodak |
| Države | `src/drzave.ts` | ISO 3166 i [šifrarnik država Porezne uprave](https://porezna-uprava.gov.hr/hr/joppd/3956) | rijetko |
| Djelatnosti, NKD 2025. | `src/obrasci/gfi-pod.xls` | Finin obrazac GFI-POD | s novom verzijom obrasca |
| Roba i usluge, KPD 2025. | `src/sifre/kpd.txt` | [Državni zavod za statistiku](https://data.gov.hr/ckan/dataset/kpd-2025), otvorena dozvola | kad Porezna uprava objavi novi popis |

- Šifrarnik se mijenja u kodu, a korisnici ga dobiju s novom verzijom Alda.
- Spremljena šifra koje više nema u šifrarniku ostaje vidljiva kao broj. Na JOPPD-u Aldo na nju upozori.
- Plaća bez poreza smije se isplatiti samo po oznakama iz `NEOPOREZIVO` u `src/place.ts`. Ondje su i najviši iznosi.

## KPD 2025

Šifra se bira po nazivu, a dok je polje prazno nudi se ono što odgovara nazivu stavke. Traženje je na poslužitelju Alda, pa radi bez interneta i naziv stavke ne izlazi s računala. Isti popis provjerava račun prije slanja, prema datumu računa.

Osvježavanje:

1. Preuzmite JSON klasifikacije s [portala otvorenih podataka](https://data.gov.hr/ckan/dataset/kpd-2025), odluku o izmjenama iz Narodnih novina ([NN 119/2026](https://narodne-novine.nn.hr/clanci/sluzbeni/2026_10_119_1423.html)) i paket provjera eRačuna s [porezna.gov.hr](https://porezna.gov.hr/fiskalizacija/). Iz paketa treba datoteka `HR-CIUS-EXT-EN16931-UBL-codes.sch`.
2. Pokrenite `node src/sifre/osvjeziKpd.ts <klasifikacija.json> <odluka.html> <codes.sch>`. Ako se klasifikacija i popis Porezne uprave razlikuju, naredba ispiše razliku i ništa ne mijenja.
3. Pokrenite testove.

Riječi koje se u govoru razlikuju od klasifikacije, na primjer „najam” i „iznajmljivanje”, dodaju se u `ISTO` u `src/sifre/kpd.ts`.
