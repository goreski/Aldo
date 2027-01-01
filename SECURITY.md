# Sigurnost

## Je li moja kopija ista kao original

Podnožje Alda pokazuje verziju, commit i je li kod jednak potpisanom izdanju. To pomaže da se primijeti slučajna ili stara izmjena, ali **nije dokaz**: tko namjerno izmijeni Aldo, može izmijeniti i taj natpis. Zato se kopija provjerava alatom koji nije iz nje.

1. Preuzmite [`src/izvornost.ts`](https://github.com/goreski/Aldo/blob/main/src/izvornost.ts) s GitHuba i spremite ga **izvan** mape s Aldom.
2. Pokrenite ga i navedite mapu s Aldom:

   ```sh
   node izvornost.ts C:\putanja\do\Alda
   ```

3. Usporedite ispisani ključ izdavača s onim koji je vlasnik objavio na [Zenodu](https://zenodo.org), neovisno o GitHubu. Izdanja još nisu potpisana, a adresa zapisa pisat će ovdje uz prvo potpisano izdanje.

Alat preuzme original s GitHuba, provjeri potpis, instalira pakete i izgradi sučelje u privremenoj mapi, pa usporedi svaku datoteku: kod, izgrađeno sučelje i pakete. Ispiše `JEDNAKO` ili popis razlika. Iz provjeravane mape ništa ne pokreće i ništa u njoj ne mijenja. Vaše podatke ne čita.

Treba Node 22.18 ili noviji, git i internet.

### Što provjera ne može

- Računalo na kojem već radi zlonamjeran program može lagati i alatu za provjeru. Ako sumnjate na računalo, mapu provjerite s drugoga.
- Ako Aldo otvarate na tuđem poslužitelju, provjeriti ga može samo tko ima pristup tom računalu.
- Potpis kaže da je izdanje objavio vlasnik, a ne da u njemu nema grešaka.
- Mape koje počinju s `podaci` i mape uređivača koda nisu dio programa, pa se ne provjeravaju.
- Tko želi, smije napraviti svoju inačicu. Njezino podnožje može tvrditi bilo što, ali provjera će pokazati razlike.

## Kako stižu nove verzije

`npm start` povlači samo izdanja s ispravnim potpisom vlasnika. Ključ za potpis nije na GitHubu, pa ni netko tko preuzme račun ili repozitorij ne može korisnicima poslati svoju verziju. To vrijedi od prvog potpisanog izdanja. Dok je popis ključeva u `src/izvornost.ts` prazan, povlači se zadnji kod s grane `main`.

### Instalirani program

Za program preuzet kao instalacija to **ne vrijedi**. Nove verzije dobiva sa stranice izdanja na GitHubu i provjerava samo je li datoteka stigla cijela, a ne potpis vlasnika. Tko bi preuzeo GitHub račun vlasnika, mogao bi poslati svoju verziju. Kome je potrebna stroža provjera, neka Aldo pokreće iz koda.

## Prijava ranjivosti

Ne otvarajte javnu prijavu. Na kartici **Security** odaberite **Report a vulnerability**. Prijavu tada vidi samo vlasnik. Ne šaljite stvarne poslovne podatke, dovoljan je opis i izmišljen primjer.
