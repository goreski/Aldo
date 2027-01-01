import { NAZIVI_KONTA } from "../../src/place.ts";
import { NAZIVI_KONTA_ISPLATA } from "../../src/isplate.ts";
import { NAZIVI_KONTA_PUTNIH } from "../../src/putni.ts";
import { tr } from "./jezik.ts";
import { POLJA } from "./nedostaje.ts";

import type { PoljeIzmjene } from "../../src/izmjene.ts";
import { NAZIV_DODATNOG } from "../../src/gfiPod.ts";
import { SEKCIJE } from "../../src/rgfi.ts";

const konta = (radnja: string, nazivi: Record<string, string>) => Object.fromEntries(Object.entries(nazivi).map(([k, n]) => [`${radnja}:konta.${k}`, tr(n)]));
const NAZIVI: Record<string, string> = {
  ...konta("place_postavke_spremi", NAZIVI_KONTA), ...konta("isplate_postavke_spremi", NAZIVI_KONTA_ISPLATA), ...konta("putni_postavke_spremi", NAZIVI_KONTA_PUTNIH),
  adresa: tr("Adresa"), postanskiBroj: tr("Poštanski broj"), mjesto: tr("Mjesto"), iban: tr("IBAN"), email: tr("E-adresa"), telefon: tr("Telefon"), uSustavuPdv: tr("Tvrtka je u sustavu PDV-a"), poNaplati: tr("Obračun prema naplaćenim naknadama"),
  razdobljePdv: tr("Predaja prijave PDV-a"), ispostava: tr("Šifra ispostave Porezne uprave"), prostor: tr("Oznaka prostora"), uredaj: tr("Oznaka uređaja"), "prviBroj.godina": tr("Prvi broj računa: godina"), "prviBroj.broj": tr("Prvi broj računa: broj"),
  rokPlacanja: tr("Rok plaćanja, dana"), napomena: tr("Napomena"), blagajnickiMaksimum: tr("Blagajnički maksimum prema odluci tvrtke"),
  "konta.kupci": tr("Kupci"), "konta.dobavljaci": tr("Dobavljači"), "konta.prihod": tr("Prihod"), "konta.banka": tr("Žiro račun"), "konta.blagajna": tr("Blagajna"),
  "konta.predujmovi": tr("Predujmovi kupaca"), "konta.napojnice": tr("Napojnice"), "konta.porezNaPotrosnju": tr("Porez na potrošnju"), "konta.povratnaNaknada": tr("Povratna naknada"), porezNaPotrosnju: tr("Porez na potrošnju, %"), "postavke_spremi:opcina": tr("Općina ili grad u kojem prodajete piće"), povratnaNaknada: tr("Povratna naknada po boci"),
  pnp: tr("Porez na potrošnju"), povratnih: tr("Povratnih boca po jedinici"), "napojnica_upisi:iznos": tr("Napojnica"), "napojnica_upisi:nacin": tr("Način plaćanja"),
  "pdv.25": `${tr("Obveza za PDV")}, 25 %`, "pdv.13": `${tr("Obveza za PDV")}, 13 %`, "pdv.5": `${tr("Obveza za PDV")}, 5 %`, "pretporez.25": `${tr("Pretporez")}, 25 %`, "pretporez.13": `${tr("Pretporez")}, 13 %`, "pretporez.5": `${tr("Pretporez")}, 5 %`,
  pdvPrijenos: tr("Obveza kod prijenosa"), pretporezPrijenos: tr("Pretporez kod prijenosa"), pdvObracun: tr("Obveza ili povrat nakon obračuna PDV-a"),
  "podnositelj.oznaka": tr("Oznaka podnositelja"), "podnositelj.mjesto": tr("Podnositelj JOPPD-a: mjesto"), "podnositelj.ulica": tr("Podnositelj JOPPD-a: ulica"), "podnositelj.kucniBroj": tr("Podnositelj JOPPD-a: kućni broj"), "podnositelj.email": tr("Podnositelj JOPPD-a: e-adresa"),
  dnevnica: tr("Dnevnica u zemlji"), kilometar: tr("Naknada po kilometru"),
  "skladiste_spremi:konto": tr("Konto zalihe"), kontoNabave: tr("Konto nabave"), kontoTroska: tr("Konto troška prodane robe"), kontoManjka: tr("Konto manjka"), kontoViska: tr("Konto viška"),
  "temeljnica_ispravi:datum": tr("Datum knjiženja"), duguje: tr("Duguje"), potrazuje: tr("Potražuje"), "stavke.razlog": tr("Obrazloženje konta"), partnerId: tr("Partner"), veza: tr("Broj računa"), datumRacuna: tr("Datum računa"), razlog: tr("Razlog"), nacin: tr("Način ispravka"),
  doDatuma: tr("Zaključava se do"), pozicija: tr("Pozicija"), suprotno: tr("Pozicija kad je saldo suprotan"), sifraDjelatnosti: tr("Šifra djelatnosti"), brojZaposlenih: tr("Broj zaposlenih"),
  iznosi: tr("Redak obrasca PD"), redak: tr("Redak obrasca PD"), posto: tr("Posto"), "gubici.godina": tr("Godina gubitka"), "gubici.iznos": tr("Iznos gubitka"), opca: tr("Opća darovanja"),
  hrana: tr("Darovana hrana"), priznato: tr("Porezno priznata darovanja"), povrat: tr("Razlika za povrat"), "primatelji.naziv": tr("Primatelj darovanja"), straniPorezniBroj: tr("Strani porezni broj"), drzava: tr("Država"),
  potrosac: tr("Kupac je potrošač"), kpd: tr("Šifra KPD"), aktivan: tr("U upotrebi"), zaliha: tr("Vodi se na skladištu"), osoba: tr("Uplatitelj ili primatelj"), "nalog_izdaj:svrha": tr("Svrha"),
  datumUporabe: tr("Datum uporabe"), kontoIspravka: tr("Konto ispravka vrijednosti"), kontoAmortizacije: tr("Konto troška amortizacije"), ranijeOtpisano: tr("Otpisano u drugom programu"),
  ranijeDo: tr("Zadnji mjesec obračunat u drugom programu"), racunId: tr("Račun"), stavkaRacuna: tr("Stavka računa"), mjesec: tr("Mjesec"), datumRodenja: tr("Datum rođenja"), uloge: tr("Uloge"),
  radnoMjesto: tr("Radno mjesto"), zaposlenDo: tr("Zaposlen do"), osnovna: tr("Osnovna plaća"), polaPoreza: tr("Prebiva u jedinici I. skupine razvijenosti ili u Vukovaru"),
  bezZdravstvenogDo: tr("Bez zdravstvenog doprinosa do"), kodDrugih: tr("Bruto plaća kod drugih poslodavaca"), "neoporezivo.sifra": tr("Vrsta neoporezivog primitka"),
  "neoporezivo.iznos": tr("Neoporezivi primitak"), "obustave.opis": tr("Obustava"), "obustave.iznos": tr("Iznos obustave"), spol: tr("Spol"), drzavljanstvo: tr("Državljanstvo"),
  dozvola: tr("Dozvola za boravak i rad"), dozvolaDo: tr("Dozvola vrijedi do"), obrazovanje: tr("Obrazovanje"), mjestoRada: tr("Mjesto rada"), ugovor: tr("Vrsta ugovora"), datumUgovora: tr("Datum ugovora"),
  ugovorDo: tr("Ugovor traje do"), probniDo: tr("Probni rad do"), prijavaMirovinsko: tr("Prijava na mirovinsko"), prijavaZdravstveno: tr("Prijava na zdravstveno"), odjava: tr("Datum odjave"),
  razlogPrestanka: tr("Razlog prestanka"), odmorDana: tr("Dana godišnjeg odmora"), prijenos: tr("Preneseno dana odmora iz godine"), "uvjerenja.naziv": tr("Uvjerenje"), vrijediDo: tr("Vrijedi do"),
  ulica: tr("Ulica"), kucniBroj: tr("Kućni broj"), "kalendar_postavke_spremi:oblik": tr("Način oporezivanja"), dodatne: tr("Dodatne obveze"), "rok_oznaci:kljuc": tr("Rok"), obavljen: tr("Obavljeno"),
  tekst: tr("Tekst"), izvor: tr("Izvor financiranja"), aktivnost: tr("Aktivnost"), "izvori.sifra": tr("Šifra izvora"), "izvori.naziv": tr("Naziv izvora"), "aktivnosti.sifra": tr("Šifra aktivnosti"),
  "aktivnosti.naziv": tr("Naziv aktivnosti"), godina: tr("Godina"), "eracuni_preuzmi:od": tr("Od datuma"), stecenoDana: tr("Stekao prethodni vlasnik"), izuzeto: tr("Ne oporezuje se"), uOznaka: tr("Za što"), uKomada: tr("Dobiveno komada"), simbol: tr("Burzovna oznaka"), kripto: tr("Kriptoimovina"), vrijeme: tr("Vrijeme"), primljeno: tr("Primljeno"), porezVan: tr("Porez plaćen vani"),
  referenca: tr("Broj posla kod brokera"), "najamnina_spremi:referenca": tr("Oznaka uplate iz banke"),
  mojUdio: tr("Moj udio, %"), "nekretnina_spremi:turizam.kategorija": tr("Kategorija mjesta"), prestanak: tr("Dan prestanka"), obroci: tr("Pristojba i članarina u tri obroka"), pomocni: tr("Pomoćnih kreveta"), pausal: tr("Paušal"), pristojba: tr("Pristojba"), clanarina: tr("Članarina"),
  polog: tr("Polog"), "promjene.od": tr("Nova najamnina od"), "promjene.iznos": tr("Nova najamnina"), dokumentId: tr("Dokument"), "gost_spremi:oznaka": tr("Broj računa"),
  "drustvo.pravniOblik": tr("Pravni oblik"), "drustvo.drzava": tr("Država osnivanja"), "drustvo.mb": tr("Matični broj"), "drustvo.mbs": tr("Matični broj subjekta (MBS)"), "drustvo.sud": tr("Registarski sud"), "drustvo.stanje": tr("Stanje društva"), zastupnik: tr("Osoba ovlaštena za zastupanje"), sastavljeno: tr("Datum sastavljanja"),
  zaposlenih: tr("Prosječan broj radnika"), zaposlenihPrije: tr("Prosječan broj radnika prethodne godine"), kategorija: tr("Kategorija poduzetnika"), revizija: tr("Izvještaji se revidiraju"), neaktivan: tr("Društvo je bilo neaktivno"), rasclamba: tr("Raščlamba po kontima u bilješkama"),
  biljeske: tr("Bilješka"), ...Object.fromEntries(Object.entries(SEKCIJE).map(([k, s]) => [`biljeske.${k}`, tr(s.naziv)])), nema: tr("Potvrđeno da toga nema"), "odluka.datum": tr("Datum odluka"), "odluka.donosi": tr("Odluke donosi"), "odluka.potpisuje": tr("Odluke potpisuje"), "odluka.prijedlog": tr("Odluke su tek prijedlog"),
  "raspodjela.namjena": tr("Namjena"), "raspodjela.iznos": tr("Iznos"), "rgfi_dokument_dodaj:vrsta": tr("Vrsta dokumenta"), "rgfi_predaja_upisi:svrha": tr("Svrha predaje"), "rgfi_predaja_upisi:datum": tr("Datum predaje"), "rgfi_predaja_upisi:oznaka": tr("Oznaka predaje"), "rgfi_predaja_upisi:spremi": tr("Spremi dokumente prije predaje"),
  nkd: tr("Glavna djelatnost, NKD 2025."), grad: tr("Šifra grada ili općine"), autonomnost: tr("Položaj u grupi"), matica: tr("Matični broj nadređenog društva"), zemljaMatice: tr("Šifra zemlje nadređenog društva"), vlasnistvo: tr("Vrsta vlasništva"), domaci: tr("Domaći kapital, %"),
  standard: tr("Standardi izvještavanja"), pocetak: tr("Početak poslovanja"), mjeseciPrije: tr("Mjeseci poslovanja prethodne godine"), sati: tr("Zaposleni prema satima rada"), satiPrije: tr("Zaposleni prema satima rada prethodne godine"), neplacenih: tr("Neplaćene osobe"), neplacenihPrije: tr("Neplaćene osobe prethodne godine"),
  oibRevizora: tr("OIB revizora"), misljenje: tr("Mišljenje revizora"), web: tr("Web stranica"), "kontakt.osoba": tr("Osoba za kontakt"), "kontakt.telefon": tr("Telefon osobe za kontakt"), "kontakt.email": tr("E-adresa osobe za kontakt"), "servis.mb": tr("Matični broj vanjskog računovodstva"), "servis.naziv": tr("Vanjsko računovodstvo"),
  dodatni: tr("Dodatni podatak"), dodatniPrije: tr("Dodatni podatak prethodne godine"), ...Object.fromEntries([...NAZIV_DODATNOG].flatMap(([a, n]) => [[`dodatni.${a}`, tr(n)], [`dodatniPrije.${a}`, `${tr(n)}, ${tr("prethodna godina")}`]])),
  "kategorije.id": tr("Oznaka kategorije"), "kategorije.naziv": tr("Kategorija"), "kategorije.vrsta": tr("Vrsta"), "kategorije.plan": tr("Mjesečni plan"), "pravila.tekst": tr("Tekst pravila"), "pravila.kategorija": tr("Pravilo vodi u kategoriju"), "budzet_stavka_dodaj:kategorija": tr("Kategorija"),
  strana: tr("Druga strana ili izdavatelj"), "arhiv_spremi:broj": tr("Broj dokumenta"), "arhiv_spremi:datum": tr("Datum dokumenta"), podsjetiPrije: tr("Podsjeti prije, dana"), dokumenti: tr("Izvornik"),
  "vrijednosti.datum": tr("Na dan"), "vrijednosti.iznos": tr("Vrijednost ili preostali dug"), "kredit.iznos": tr("Iznos na početku otplate"), kamata: tr("Godišnja kamata, %"), prvaRata: tr("Prva rata"), brojRata: tr("Broj rata"), "neto_imovina_spremi:oznaka": tr("Oznaka ulaganja"),
  isplatitelj: tr("Isplatitelj"), primitak: tr("Bruto primitak"), doprinosi: tr("Doprinosi iz primitka"), porezVani: tr("Porez plaćen u toj državi"), potvrda: tr("Potvrda inozemnog poreznog tijela"), metoda: tr("Metoda iz ugovora"),
  "dohodak_spremi:vrsta": tr("Vrsta primitka"), "dohodak_spremi:porez": tr("Predujam poreza plaćen u Hrvatskoj"), tko: tr("Tko se uzdržava"), "dohodak_spremi:ime": tr("Ime i prezime"), srodstvo: tr("Srodstvo"), odMjeseca: tr("Od mjeseca"), doMjeseca: tr("Do mjeseca"), udio: tr("Udio u odbitku, %"), oibDrugog: tr("OIB osobe s kojom dijelite"),
  invalidnostOd: tr("Invalidnost od mjeseca"), invalidnostDo: tr("Invalidnost do mjeseca"), hrvi: tr("HRVI, postotak invalidnosti"), podrucje: tr("Potpomognuto područje ili Vukovar"), podrucjeOd: tr("Potpomognuto područje od mjeseca"), podrucjeDo: tr("Potpomognuto područje do mjeseca"),
  "povratnik.drzava": tr("Povratnik: država"), "povratnik.od": tr("Povratnik: boravak od"), "povratnik.do": tr("Povratnik: boravak do"), "dohodak_spremi:zdravstveno": tr("Zdravstveni doprinos koji ste sami platili"), darovano: tr("Darovanja"),
  "kontni_plan_ucitaj:plan": tr("Kontni plan"), "tvrtka_izmijeni:iskljuceni": tr("Isključeni moduli"),
};

export function nazivPolja(radnja: string, put: string): string | null {
  const redni: number[] = [], dijelovi = put.split(".").filter((d, i, svi) => { if (!/^\d[\d~]*$/.test(d) || /^(pdv|pretporez|prijenos|iznosi|dodatni|dodatniPrije)$/.test(svi[i - 1] ?? "")) return true; redni.push(Number(d) + 1); return false; });
  for (let i = 0; i < dijelovi.length; i++) {
    const kraj = dijelovi.slice(i).join("."), n = NAZIVI[`${radnja}:${kraj}`] ?? NAZIVI[kraj] ?? POLJA[kraj];
    if (n) return redni.length ? `${redni.join(".")}. ${n}` : n;
  }
  const roditelj = NAZIVI[dijelovi.at(-2) ?? ""];
  return roditelj && /^\d/.test(dijelovi.at(-1)!) ? `${roditelj} ${dijelovi.at(-1)!.replaceAll("~", ".")}` : null;
}

export const nepopunjena = (polja: PoljeIzmjene[], upis: Record<string, string>): PoljeIzmjene[] => polja.filter((p) => p.obavezno && (p.vrsta === "popis" ? p.bit === null : !upis[p.put]));
