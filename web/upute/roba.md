# Roba

Modul prati količinu i vrijednost robe. Zaliha se vodi po nabavnoj vrijednosti, a izlaz po prosječnoj cijeni koju Aldo sam računa.

## Prije početka

1. Na ekranu **Skladište** otvorite **Skladišta i konta**, dodajte skladište i odaberite konta za zalihu, nabavu, trošak, manjak i višak.
2. U [cjeniku](fakturiranje.md#cjenik) označite artikle koji se vode na zalihi.
3. Ako roba dolazi iz drugog programa, upišite dokument **Početno stanje**. Vrijednost te robe već mora biti u početnom stanju glavne knjige.

## Zalihe

![Stanje zaliha](slike/zalihe.webp)

Ekran **Zalihe** pokazuje količinu, prosječnu cijenu i vrijednost na odabrani dan. Klik na artikl otvara karticu sa svim ulazima i izlazima.

## Nabava robe

1. Račun dobavljača upišite kao i svaki drugi, ali na konto nabave robe, a ne na trošak.
2. Na ekranu **Skladište** taj se račun pojavi pod **Računi čija roba još nije upisana**. Pritisnite **Primka**.
3. Provjerite količine i vrijednosti. U polje **Prijevoz, carina i drugo** upišite dodatne troškove, pa će ih Aldo raspodijeliti na robu.
4. Pritisnite **Proknjiži**.

![Primka robe](slike/primka.webp)

## Prodaja robe

Račun kupcu ne skida robu sa zalihe. Nakon izdavanja na ekranu **Skladište** uz taj račun pritisnite **Izdatnica**, provjerite količine i proknjižite. Tako nastaje i trošak prodane robe.

## Ostali dokumenti

| Dokument | Kad ga koristiti |
| --- | --- |
| **Međuskladišnica** | seljenje robe iz jednog skladišta u drugo |
| **Izdatnica** bez računa | utrošak materijala u vlastitom poslu |
| **Inventura** | usporedba izbrojenog sa stanjem u knjigama |

## Inventura

1. Na ekranu **Zalihe** pritisnite **Inventura**.
2. Za svaki artikl upišite izbrojenu količinu, i kad je nula.
3. Pritisnite **Proknjiži**. Aldo sam proknjiži manjak ili višak.

![Inventura](slike/inventura.webp)

## Pogreške

Poništiti se može samo zadnji dokument nekog artikla, jer o redoslijedu ovisi prosječna cijena. Otvorite ga i pritisnite **Poništi dokument**. Ako je iza njega bilo drugih, prvo poništite njih.

Aldo zasad ne vodi maloprodajne cijene s PDV-om, proizvodnju, serije ni rokove trajanja.
