import { tr } from "./jezik.ts";

export const POLJA: Record<string, string> = {
  sifra: tr("Evidencijski broj"), ime: tr("Ime"), prezime: tr("Prezime"), oib: tr("OIB"), zaposlenOd: tr("Zaposlen od"), tjedniSati: tr("Sati tjedno"), opcina: tr("Općina ili grad prebivališta"), opcinaRada: tr("Općina ili grad rada"), bruto: tr("Bruto plaća"),
  nizaStopa: tr("Niža stopa poreza, %"), visaStopa: tr("Viša stopa poreza, %"), drugiStup: tr("Osiguran i u drugom mirovinskom stupu"), porezna: tr("Porezna kartica je kod nas"), djece: tr("Uzdržavane djece"), uzdrzavanih: tr("Drugih uzdržavanih"), invalidnost: tr("Invalidnost"),
  inventarniBroj: tr("Inventarni broj"), naziv: tr("Naziv"), skupina: tr("Porezna skupina"), datumNabave: tr("Datum nabave"), nabavna: tr("Nabavna vrijednost"), godisnjaStopa: tr("Godišnja stopa, %"), konto: tr("Konto"),
  vrsta: tr("Vrsta"), od: tr("Prvi dan"), do: tr("Zadnji dan"), datum: tr("Datum"), oznaka: tr("Oznaka"), komada: tr("Komada"), valuta: tr("Valuta"), iznos: tr("Iznos"), trosak: tr("Naknade"), tecaj: tr("Tečaj"),
  radnik: tr("Radnik"), nalog: tr("Podaci putnog naloga"), odrediste: tr("Odredište"), svrha: tr("Svrha puta"), vozilo: tr("Prijevoz"), predujam: tr("Predujam"), datumIsplate: tr("Datum isplate"), polazak: tr("Polazak"), povratak: tr("Povratak"), obracun: tr("Obračun"),
  skladisteId: tr("Skladište"), stavke: tr("Stavke"), kolicina: tr("Količina"), artiklId: tr("Artikl"), partner: tr("Partner"), dospijece: tr("Dospijeće"), datumKnjizenja: tr("Datum knjiženja"), datumDokumenta: tr("Datum dokumenta"), opis: tr("Opis"), osnovica: tr("Osnovica"), pdv: tr("Vrsta PDV-a"),
  pdvIznos: tr("Iznos PDV-a"), odbitakPosto: tr("Odbitak pretporeza, %"), jm: tr("Jedinica mjere"), cijena: tr("Cijena"), isprava: tr("Broj isprave"),
  mjesto: tr("Mjesto"), nekretninaId: tr("Nekretnina"), ugovorId: tr("Ugovor"), najmoprimac: tr("Najmoprimac"), sklopljen: tr("Dan potpisa"), najamnina: tr("Najamnina mjesečno"), danPlacanja: tr("Dan plaćanja u mjesecu"), ovjeren: tr("Ugovor je ovjeren ili solemniziran kod javnog bilježnika"),
  odobreno: tr("Dan odobrenja"), jedinica: tr("Porez se plaća po"), kategorija: tr("Kategorija mjesta"), godine: tr("Podaci po godinama"), godina: tr("Godina"), kreveti: tr("Glavnih kreveta"),
};

export function stoNedostaje(putovi: string[], najvise = Infinity): string {
  const nazivi = putovi.map((p) => {
    const dijelovi = p.split("."), polje = dijelovi.at(-1)!, stavka = /^stavke\.(\d+)\./.exec(p)?.[1], naziv = POLJA[polje] ?? polje;
    return stavka ? tr`${stavka}. stavka: ${naziv}` : naziv;
  });
  return nazivi.slice(0, najvise).join(", ") + (nazivi.length > najvise ? tr` i još ${nazivi.length - najvise}` : "");
}
