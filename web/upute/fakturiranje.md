# Fakturiranje

Ovdje izdajete račune kupcima. Izdani račun odmah dobiva broj i knjiži se, a Aldo ga po potrebi fiskalizira ili pošalje kao eRačun.

Prije prvog računa ispunite [Podatke tvrtke](novi-klijent.md#2-podaci-tvrtke).

## Novi račun

![Obrazac za novi račun](slike/novi-racun.webp)

1. Otvorite **Fakturiranje**, pa **Novi račun**, ili pritisnite `G` pa `F`.
2. Odaberite kupca. Novoga dodajete gumbom plus, **Novi partner**, bez napuštanja računa.
3. Provjerite **Datum računa**, **Dospijeće** i **Način plaćanja**. Upišite datum isporuke samo ako je drugi.
4. Upišite stavke ili ih odaberite u polju **Iz cjenika**. Cijena je bez PDV-a.
5. Za još jednu stavku pritisnite **Dodaj stavku**.
6. Pročitajte što piše iznad gumba. Aldo ondje javlja hoće li se račun fiskalizirati ili poslati kao eRačun.
7. Pritisnite **Izdaj i proknjiži**.

> Izdani račun više se ne mijenja. Prije izdavanja provjerite kupca, iznose i datum.

Oznaka **KPD 2025** je službena šifra robe ili usluge, na primjer `62.10.11`. Traži se na eRačunima. Kad uđete u polje, Aldo ponudi šifre prema nazivu stavke, a možete i upisati drugi naziv ili samu šifru. Ako je upišete u cjenik, na račun dolazi sama.

## Izdani račun

![Izdani račun](slike/izdani-racun.webp)

Na računu gumbima gore možete:

- otvoriti ispis i PDF za slanje kupcu
- pokrenuti **Novi po uzoru na ovaj**, korisno za račune koji se ponavljaju
- pokrenuti **Ispravi račun**

Popis **Izdani računi** pokazuje što je plaćeno, što kasni i koji račun još nema JIR.

### Slikaj i plati

Na računu koji se plaća preko računa Aldo sam doda barkod „Slikaj i plati”. Kupac ga slika u aplikaciji svoje banke, a ona ispuni iznos, IBAN i poziv na broj. Barkod je i na ispisu i u PDF-u.

- Ako je dio računa već plaćen, barkod nosi samo ostatak. Iznos piše pokraj njega.
- Barkoda nema na plaćenom i storniranom računu, na ispravku, na probnom računu te kad kupac plaća gotovinom ili karticom ili je iz inozemstva.
- IBAN dolazi iz [podataka tvrtke](novi-klijent.md#2-podaci-tvrtke), a mora biti hrvatski.
- Ako oznaka poslovnog prostora ima slova, broj računa ne stane u poziv na broj, pa stoji u opisu plaćanja.

QR kod pokraj ZKI i JIR nije za plaćanje. Njime kupac provjerava račun kod Porezne uprave.

## Račun za predujam

Kad kupac plati unaprijed, a isporuka dolazi u kasnijem razdoblju PDV-a:

1. Otvorite **Novi račun** i u polju **Vrsta računa** odaberite **Račun za predujam**.
2. Upišite za što je predujam i **Primljeni iznos s PDV-om**. PDV Aldo izračuna iz tog iznosa.
3. Pritisnite **Izdaj i proknjiži**.

Kad isporučite, izdajte običan račun na cijelu isporuku. Aldo pod **Plaćeno predujmom** sam ponudi predujmove tog kupca. Smanjite iznos ako trošite samo dio, ili maknite kvačicu ako predujam nije za tu isporuku. Uz račun Aldo izda i storno računa za predujam, a kupac plaća samo razliku.

Vraćate li predujam, otvorite račun za predujam i pritisnite **Ispravi račun**.

> Ako isporučite i izdate račun prije nego što za isto razdoblje predate prijavu PDV-a, račun za predujam ne treba.

Agentu je dovoljno reći od koga je novac stigao i za što. Račun pripremi on, a vi ga odobrite.

## Napojnica

Napojnica nije stavka računa. Na fiskaliziranom računu pritisnite **Upiši napojnicu**, upišite iznos i način plaćanja, pa **Upiši i prijavi**. Rok je dva dana od izdavanja računa. Pogrešan iznos u tom roku ispravite novim upisom, a nula poništava napojnicu.

Napojnica se knjiži kao obveza prema radnicima. Isplaćujete je na ekranu [Dobit i honorari](place.md#napojnice).

## Porez na potrošnju i povratna naknada

Ugostitelj u [podacima tvrtke](novi-klijent.md#2-podaci-tvrtke) upiše stopu koju je propisao grad ili općina. Tko naplaćuje povratnu naknadu, upiše iznos po boci. Tek tada se na stavkama računa i u cjeniku pojave kvačica **Porez na potrošnju** i polje **Povratnih boca po jedinici**.

Upišite ih u cjenik, pa na račun dolaze sami. Oba iznosa pišu posebno na dnu računa i ne ulaze u osnovicu PDV-a.

### Obrazac PP-MI-PO

Kad je stopa upisana, u izborniku pod **Fakturiranje** pojavi se **Porez na potrošnju**. Aldo za svaki mjesec sam složi obrazac iz izdanih računa, a rokove stavi u kalendar: do 20. u idućem mjesecu za obrazac i do kraja tog mjeseca za uplatu.

1. U podacima tvrtke odaberite **Općina ili grad u kojem prodajete piće** i upišite **Šifra ispostave Porezne uprave**.
2. Kad mjesec završi, otvorite ga i pogledajte upozorenja i račune od kojih je obrazac nastao.
3. Pritisnite **XML za ePoreznu** i datoteku učitajte u ePoreznu. Aldo sam ne šalje ništa.

Neke općine i gradovi porez utvrđuju sami. Njima predajte ispisani obrazac, za svaki objekt posebno. Tko utvrđuje porez piše u odluci općine ili grada.

U obrazac ulazi samo piće s računa izdanih u Aldu. Promet s druge blagajne koji ste knjižili temeljnicom dodajte sami, a Aldo vas na takvo knjiženje upozori.

## Ispravak računa

1. Otvorite račun i pritisnite strelicu, **Ispravi račun**.
2. Aldo pripremi novi račun s istim stavkama i minusom, koji poništava cijeli račun.
3. Za djelomičan ispravak smanjite iznose ili uklonite stavke koje ostaju kakve jesu.
4. Izdajte ga, a zatim po potrebi izdajte novi, ispravan račun.

## Fiskalizacija i eRačuni

Aldo sam odredi kamo račun ide:

| Kupac | Što se događa |
| --- | --- |
| Potrošač, svaki način plaćanja | račun se fiskalizira |
| Tvrtka u Hrvatskoj, plaća preko računa | šalje se eRačun |
| Tvrtka u Hrvatskoj, plaća gotovinom ili karticom | račun se fiskalizira |
| Kupac iz inozemstva, plaća preko računa | obični račun, šaljete ga sami |

Zato kod svakog kupca upišite OIB, a građaninu kod partnera označite da je potrošač.

Administrator jednom postavi oboje, na dnu kartice **Podaci tvrtke** u [postavkama klijenta](korisnici.md#postavke-klijenta):

- **Fiskalizacija:** učita Finin certifikat, datoteku `.p12` ili `.pfx`, i upiše lozinku.
- **eRačuni:** odabere posrednika s kojim klijent ima ugovor i upiše podatke za pristup.

Oba dijela imaju testnu okolinu. Računi iz nje pravno ne vrijede, ali troše brojeve, pa probajte na zasebnom klijentu.

### Račun nema JIR ili eRačun nije poslan

Ako nema interneta, račun je svejedno izdan. Aldo ga pokušava poslati svakih deset minuta, a možete pritisnuti i **Pošalji sada**. JIR treba stići u roku od dva radna dana. Ako je račun odbijen, na njemu piše razlog. Ispravite uzrok pa ga pošaljite ponovno.

### Prijava naplate

Naplatu eRačuna treba prijaviti Poreznoj upravi do 20. u mjesecu za prethodni mjesec. Aldo na ekranu **Izdani računi** pokaže što čeka, a vi pritisnete **Prijavi naplatu**.

## Cjenik

![Cjenik](slike/cjenik.webp)

U **Cjenik** upišite robu i usluge koje često prodajete: naziv, jedinicu, cijenu bez PDV-a, stopu i šifru KPD. Za robu kojoj pratite količinu označite **Roba ili materijal, vodi se na zalihi**. Ono što više ne prodajete ne briše se, nego se makne kvačica **Nudi se na novim dokumentima**.
