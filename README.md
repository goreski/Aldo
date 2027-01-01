<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="logo/logo-tamna-podloga.svg"><img src="logo/logo.svg" alt="Aldo" width="260"></picture></p>

<p align="center"><a href="https://goreski.github.io/Aldo/"><img src="logo/gumb-proba.svg" alt="Isprobajte Aldo u pregledniku" width="380"></a></p>

<p align="center">Bez instalacije i prijave, s izmišljenim podacima · <a href="https://goreski.github.io/Aldo/">Try it in your browser</a></p>

**AI-first knjigovodstvo. Zauvijek otvorenog koda.**

Cilj je potpuno otvorena aplikacija za knjigovodstvo pojedinca, obrta, tvrtke i proračunskog korisnika u Hrvatskoj. AI agent čita dokumente i predlaže knjiženja, a u knjige ulazi samo ono što odobri osoba. Podaci ostaju na vašem računalu ili serveru.

*Aldo is open source, AI-first accounting for individuals, businesses and public sector bodies in Croatia. The interface is available in Croatian and English. [Contributions are welcome](CONTRIBUTING.md).*

> **Aldo je beta, pa su greške još moguće.** Dio funkcija još nije isproban u stvarnom radu, a popis je [niže](#što-još-nije-isprobano). Nemojte ga koristiti kao jedini program za knjigovodstvo dok je u Beti: rezultate usporedite s programom koji već koristite i posavjetujte se s računovođom.

![Glavna knjiga u Aldu](web/upute/slike/izbornik.webp)

## Isprobajte

| | Za koga | Kako |
| --- | --- | --- |
| **Proba u pregledniku** | tko želi samo pogledati, bez instalacije i prijave | [otvorite probu](https://goreski.github.io/Aldo/) s izmišljenim podacima ([kako radi](docs/razvoj.md#proba-u-pregledniku)) |
| **Osobna verzija** | jedna osoba, Windows, Mac ili Linux | [preuzmite](https://github.com/goreski/Aldo/releases/latest) i [instalirajte](namizje/PREUZIMANJE.md) |
| **Serverska verzija** | ured u kojem radi više ljudi | [postavite na server s Dockerom](server/POSTAVLJANJE.md) |
| **Iz koda** | tko želi mijenjati Aldo | Node 22.18 ili noviji, pa `npm start` |

Uz Aldo dolazi testna tvrtka s dvije godine izmišljenog poslovanja, pa sve možete isprobati bez svojih podataka. Kako se radi piše u [uputama](web/upute/README.md).

## Što Aldo ima

**Za tvrtke i obrte koji vode dvojno knjigovodstvo**

- Financijsko: temeljnice, glavna knjiga, bruto bilanca, kontni plan, zaključak godine, bilanca, račun dobiti i gubitka, prijava poreza na dobit, bilješke i GFI-POD
- Računi: izdavanje, predujmovi, napojnice, fiskalizacija i eRačuni preko posrednika po izboru
- Kupci, dobavljači i otvorene stavke
- Bankovni izvodi, blagajna i nalozi za plaćanje
- PDV: prijava, ZP i PDV-S, s datotekama za ePoreznu
- Porez na potrošnju za ugostitelje: Obrazac PP-MI-PO, s datotekom za ePoreznu
- Plaće, honorari, isplate dobiti i JOPPD
- Kadrovska evidencija, godišnji odmori, radno vrijeme i putni nalozi
- Roba i zalihe, dugotrajna imovina i amortizacija

**Za proračunske korisnike**

- Sve gore navedeno, uz financijski plan i izvršenje po izvorima, aktivnostima i kontima
- Knjiženje plaća iz COP-a

**Za pojedince**

- Kućni proračun, pregled imovine i osobni arhiv
- Ulaganja: kapitalni dobici, dividende i kamate
- Dugoročni i turistički najam
- Godišnji porez na dohodak, i s primicima iz inozemstva

**Za sve**

- Agent po izboru: Claude i drugi programi koji podržavaju MCP, ili razgovor u samom Aldu s modelom koji odaberete. Aldo radi i bez agenta.
- Prijenos knjiga iz iPOS-a ili iz Excela, CSV-a i DBF-a bilo kojeg programa, uz usporedbu salda
- Izvoz jednog klijenta sa svim dokumentima, iz kojeg se može vratiti u isti ili drugi Aldo
- Kalendar zakonskih rokova, hrvatski i engleski, svijetli i tamni izgled
- SQLite ili PostgreSQL, šifrirane sigurnosne kopije, prijava u dva koraka i povijest svake izmjene

## Što još nije isprobano

Obrasci i poruke provjereni su prema službenim shemama, ali ovo još nitko nije potvrdio u stvarnom radu:

- slanje računa na fiskalizaciju i eRačuna preko posrednika, sa stvarnim certifikatom i računom kod posrednika
- učitavanje prijava PDV-a, JOPPD-a, poreza na dobit i poreza na potrošnju u ePoreznu
- instalacija na različitim računalima i na serveru s vlastitom domenom
- potpisivanje PDF-a stvarnom karticom
- proba u pregledniku na mobitelu i u Safariju
- čitanje rekapitulacija iz COP-a i izvoda s platformi za ulaganje
- raspored konta u godišnjim izvještajima i zaključna knjiženja, koja treba potvrditi računovođa

Za većinu toga treba certifikat, pristup ili uređaj koji nema svatko. Ako ga imate, [pomozite isprobati](docs/probe.md). To je sada najvrjednija pomoć, a stvarne podatke pritom ne šaljete.

## Čega još nema

- Paušalni obrt i obrt koji vodi knjigu primitaka i izdataka
- Obrazac PR-RAS i datoteka za RKPFI
- Izravna veza s bankom i računi u stranoj valuti
- Bolovanje na teret HZZO-a i drugi posebni slučajevi u plaćama

Ograničenja svakog modula popisana su u [tehničkom opisu](docs/razvoj.md).

## Uključite se

Aldo treba ljude različitih znanja, a ne samo programere. Najviše sada pomaže [proba uživo](docs/probe.md).

- **Računovođe i porezni savjetnici:** provjerite knjiženja, obrasce i rokove te javite što u praksi izgleda drukčije.
- **Obrtnici, poduzetnici, ustanove i pojedinci:** isprobajte Aldo i recite što vam nedostaje ili smeta.
- **Programeri:** posrednici za eRačune, banke, izvori plaća, platforme i stari programi dodaju se kao zasebni konektori, najčešće u jednoj datoteci.
- **Dizajneri, prevoditelji i pisci uputa:** pomozite da Aldo bude jednostavan i onome tko se knjigovodstvom ne bavi.

Kako početi piše u [CONTRIBUTING.md](CONTRIBUTING.md). U prijave i priloge nikad ne stavljajte stvarne poslovne podatke.

## Više

- [Upute za rad](web/upute/README.md)
- [Video upute](https://www.youtube.com/playlist?list=PLDZ6eq-XakAQ): porez na dividendu i na kriptovalute
- [Kako je Aldo napravljen](docs/razvoj.md)
- Konektori: [posrednici za eRačune](docs/posrednici.md), [prijenos knjiga](docs/uvoz.md), [platforme za ulaganje](docs/platforme.md), [plaće](docs/place.md), [e-pošta](docs/posta.md), [potpis](docs/potpisi.md)
- [Sigurnost i prijava ranjivosti](SECURITY.md)

## Licenca

Copyright (C) 2026 Goran Oreški

Aldo je slobodan program pod licencom [GNU AGPL, inačica 3](LICENSE) (`AGPL-3.0-only`). Smijete ga koristiti, mijenjati i dijeliti. Tko izmijenjeni Aldo da drugima, ili im ga ponudi preko mreže, mora im dati i njegov izvorni kod pod istom licencom. Poveznica u podnožju vodi na izvorni kod, pa je u svojoj inačici promijenite u `repository` u `package.json`. Program dolazi bez ikakvog jamstva.

Sheme u `test/sheme/` objavila je Porezna uprava, a obrazac `src/obrasci/gfi-pod.xls` Fina. Nisu dio ove licence.
