# Kućni proračun

Ovaj modul imaju klijenti dodani kao pojedinac. Iz izvoda banke pokazuje koliko ste primili, potrošili i uštedjeli, i na što je novac otišao.

## Izvodi

![Prihodi i troškovi s neraspoređenim stavkama](slike/prihodi-i-troskovi.webp)

1. U internetskom bankarstvu preuzmite izvod kao XML (camt.053) ili promet kao CSV ili Excel.
2. Otvorite **Prihodi i troškovi** i datoteku povucite u označeni prostor.
3. Ako u datoteci nema IBAN-a, Aldo pita koji je to račun. Tako je kod Revoluta i nekih drugih banaka.

Izvodi se smiju preklapati. Promet koji je već u Aldu ne dodaje se dvaput. Čitaju se samo izvodi u eurima.

Izvod u PDF-u, ili datoteku koju Aldo ne prepozna, dajte Claudeu. On prepiše stavke, a Aldo provjeri slažu li se s početnim i završnim stanjem.

Trošak plaćen gotovinom dodajte gumbom **Dodaj bez izvoda**.

Krivo učitan izvod obrišite pod **Učitani izvodi**, na dnu ekrana. Briše se i promet s njega. Ako je dio tog prometa bio i na drugom izvodu, taj izvod zatim učitajte ponovno.

## Kategorije

Poznate trgovine, režije i plaću Aldo rasporedi sam. Ostalo čeka pod **Bez kategorije**. Kategoriju promijenite u samom retku, a Aldo isto napravi sa svima takvima, i ubuduće. Što ste sami odabrali, ni Aldo ni agent ne mijenjaju.

Prijenos na vlastitu štednju ili drugi račun stavite u kategoriju "Prijenosi i štednja". Ona ne ulazi u prihode ni troškove. Prijenos između dva računa koja su oba u Aldu prepozna se sam.

Na ekranu **Kategorije i plan** možete dodati svoje kategorije, svakoj upisati mjesečni plan i napisati pravila. Pravilo kaže: stavka u kojoj piše taj tekst ide u ovu kategoriju.

## Mjesečni pregled

![Mjesečni pregled troškova po kategorijama](slike/mjesecni-pregled.webp)

- **Ostaje do plana** kaže koliko još možete potrošiti u toj kategoriji.
- **Prosjek prije** je prosjek prethodna tri mjeseca, ili manje ako ranijih izvoda nema.
- Povrat novca umanjuje trošak u svojoj kategoriji.
- Dio **Računi** pokazuje do kojeg dana imate promet i koliko je bilo na računu. Stanje je poznato samo ako piše na izvodu.
