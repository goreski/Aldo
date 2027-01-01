export type Odluka = "odobreno" | "izmijenjeno" | "vraceno" | "odbijeno" | "obrisano" | "ponisteno";
type Predmeti = (ulaz: any, ishod: any) => (string | undefined)[];

const iz = (polje: string): Predmeti => (u) => [u[polje]], ishod = (polje: string): Predmeti => (_, i) => [i?.[polje]].flat();
const rasporedeno: Predmeti = (u) => u.stavke.map((s: { temeljnicaId: string; rb: number }) => `raspored:${s.temeljnicaId}:${s.rb}`);
const pdv: Predmeti = (u) => [`pdv:${u.razdoblje}`];
const vrijeme: Predmeti = (u) => [`vrijeme:${u.mjesec}`];
const izvodi: Predmeti = (_, i) => i.dodani.map((x: { id: string }) => x.id);

export const DOPUNA = "dopuna:";
export const IZMJENA = "izmjena:";
const izmjena: Predmeti = (u) => [IZMJENA + u.izmjenaId];
const dopuna: Predmeti = (u) => [DOPUNA + u.dopunaId];

export const PRIJEDLOZI: Record<string, { ekran: string; jedan?: boolean; predmeti: Predmeti }> = {
  paket_otvori: { ekran: "provjera", jedan: true, predmeti: ishod("paketId") },
  ...Object.fromEntries(["paket_dodaj", "paket_uvezi", "paket_ukloni", "paket_predaj"].map((r) => [r, { ekran: "provjera", jedan: true, predmeti: iz("paketId") }])),
  dokumenti_obradi: { ekran: "dokumenti", predmeti: (_, i) => [i.paketId, ...i.ishod.map((d: { izvodId?: string }) => d.izvodId)] },
  izvod_ucitaj: { ekran: "izvodi", jedan: true, predmeti: izvodi },
  izvod_dodaj: { ekran: "izvodi", jedan: true, predmeti: izvodi },
  izvod_rasporedi: { ekran: "izvodi", jedan: true, predmeti: iz("izvodId") },
  izvod_predlozi: { ekran: "izvodi", jedan: true, predmeti: iz("izvodId") },
  placa_predlozi: { ekran: "place", jedan: true, predmeti: ishod("id") },
  isplata_predlozi: { ekran: "isplate", jedan: true, predmeti: ishod("id") },
  putni_predlozi: { ekran: "putni", jedan: true, predmeti: ishod("id") },
  sredstva_predlozi: { ekran: "imovina", jedan: true, predmeti: ishod("sredstva") },
  osobe_predlozi: { ekran: "osobe", jedan: true, predmeti: ishod("osobe") },
  radnici_predlozi: { ekran: "osobe", jedan: true, predmeti: ishod("radnici") },
  odsutnosti_predlozi: { ekran: "odsutnosti", predmeti: ishod("odsutnosti") },
  radno_vrijeme_upisi: { ekran: "vrijeme", predmeti: (u) => u.dani.map((d: { dan: string }) => `vrijeme:${d.dan.slice(0, 7)}`) },
  raspored_predlozi: { ekran: "raspored", predmeti: rasporedeno },
  plan_predlozi: { ekran: "plan", predmeti: ishod("id") },
  ulaganja_predlozi: { ekran: "poslovi", predmeti: ishod("ulaganja") },
  primici_predlozi: { ekran: "dividende", predmeti: ishod("primici") },
  nekretnine_predlozi: { ekran: "nekretnine", predmeti: ishod("nekretnine") }, ugovori_najma_predlozi: { ekran: "najmovi", predmeti: ishod("ugovori") }, najamnine_predlozi: { ekran: "najmovi", predmeti: ishod("najamnine") }, gosti_predlozi: { ekran: "turizam", predmeti: ishod("racuni") },
  roba_predlozi: { ekran: "skladiste", predmeti: ishod("prijedlozi") },
  pdv_rucno_spremi: { ekran: "pdv", predmeti: pdv },
  izmjena_predlozi: { ekran: "provjera", predmeti: (_, i) => [IZMJENA + i.izmjenaId] },
};
export const BEZ_ODLUKE: Record<string, string> = { dokument_dodaj: "dokumenti", dokument_posalji: "dokumenti", dokument_pitaj: "dokumenti", dokument_zavrsi: "dokumenti", izmjena_povuci: "provjera", budzet_izvod_ucitaj: "promet", budzet_izvod_dodaj: "promet", budzet_rasporedi: "promet" };

const odluke = (odluka: Odluka, predmeti: Record<string, Predmeti>) => Object.entries(predmeti).map(([r, p]) => [r, { odluka, predmeti: p }] as const);
export const ODLUKE: Record<string, { odluka: Odluka; predmeti: Predmeti }> = Object.fromEntries([
  ...odluke("odobreno", {
    paket_odobri: iz("paketId"), izvod_proknjizi: iz("izvodId"), placa_proknjizi: iz("placaId"), isplata_proknjizi: iz("isplataId"), putni_izdaj: iz("nalogId"), putni_proknjizi: iz("nalogId"),
    sredstva_potvrdi: (u) => u.sredstva, radnici_potvrdi: (u) => u.radnici, odsutnosti_potvrdi: (u) => u.odsutnosti, ulaganja_potvrdi: (u) => u.ulaganja, primici_potvrdi: (u) => u.primici, najam_potvrdi: (u) => u.zapisi,
    radni_mjesec_potvrdi: vrijeme, raspored_spremi: rasporedeno, plan_donesi: iz("planId"), roba_prijedlog_proknjizi: iz("prijedlogId"), pdv_zakljuci: pdv, dopuna_zavrsi: dopuna, izmjena_odobri: izmjena,
  }),
  ...odluke("izmijenjeno", {
    paket_izostavi: iz("paketId"), paket_temeljnica_spremi: iz("paketId"), izvod_raspored: iz("izvodId"), placa_spremi: ishod("id"), isplata_spremi: ishod("id"), putni_spremi: iz("id"), putni_obracun_spremi: iz("nalogId"),
    sredstvo_spremi: iz("id"), radnik_spremi: iz("id"), ulaganje_spremi: iz("id"), primitak_spremi: iz("id"), nekretnina_spremi: iz("id"), ugovor_najma_spremi: iz("id"), najamnina_spremi: iz("id"), gost_spremi: iz("id"), pdv_rucno: pdv,
  }),
  ...odluke("vraceno", { paket_vrati: iz("paketId") }),
  ...odluke("odbijeno", { paket_odbaci: iz("paketId"), roba_prijedlog_obrisi: iz("prijedlogId"), dopuna_obrisi: dopuna, izmjena_odbij: izmjena, prijedlog_odbaci: ishod("predmeti") }),
  ...odluke("obrisano", {
    izvod_obrisi: iz("izvodId"), placa_obrisi: iz("placaId"), isplata_obrisi: iz("isplataId"), putni_obrisi: iz("nalogId"), sredstvo_obrisi: iz("sredstvoId"), radnik_obrisi: iz("radnikId"),
    odsutnost_obrisi: iz("odsutnostId"), ulaganje_obrisi: iz("ulaganjeId"), primitak_obrisi: iz("primitakId"), najam_obrisi: iz("zapisId"), plan_obrisi: iz("planId"),
  }),
  ...odluke("ponisteno", { izvod_ponisti: iz("izvodId"), putni_ponisti: iz("nalogId") }),
]);

export const NAZIVI_RADNJI: Record<string, string> = {
  tvrtke_popis: "Popis klijenata", stanje: "Stanje knjiga", konta_popis: "Kontni plan", bruto_bilanca: "Bruto bilanca", kartica_konta: "Kartica konta", glavna_knjiga: "Glavna knjiga",
  temeljnice_popis: "Temeljnice", temeljnica_pregledaj: "Temeljnica", partneri_popis: "Partneri", otvorene_stavke: "Otvorene stavke", otvorene_razlike: "Razlike otvorenih stavki", postavke_pregledaj: "Podaci tvrtke",
  kartica_partnera: "Kartica partnera", artikli_popis: "Cjenik", racuni_popis: "Popis računa", racun_pregledaj: "Račun", predujmovi_popis: "Otvoreni predujmovi", napojnica_upisi: "Napojnica uz račun", potrosnja_godina: "Porez na potrošnju po mjesecima", potrosnja_mjesec: "Obrazac PP-MI-PO", potrosnja_obrazac: "Ispis Obrasca PP-MI-PO", potrosnja_datoteka: "Obrazac PP-MI-PO za ePoreznu", pdv_razdoblja: "Razdoblja PDV-a", pdv_prijava: "Prijava PDV-a",
  pdv_evidencija: "Evidencija za PDV", pdv_zbirne: "Zbirna prijava i PDV-S", pdv_rucno_spremi: "Ručni podaci prijave PDV-a", pdv_rucno: "Ručni podaci prijave PDV-a",
  pdv_zakljuci: "Zaključenje prijave PDV-a", godisnji_izvjestaji: "Bilanca i račun dobiti i gubitka", izvodi_popis: "Popis izvoda", izvod_pregledaj: "Izvod banke",
  izvod_ucitaj: "Učitan izvod iz dokumenta", izvod_dodaj: "Upisan izvod banke", izvod_rasporedi: "Raspored stavki izvoda", izvod_predlozi: "Ponovni prijedlog konta za izvod",
  izvod_raspored: "Raspored stavki izvoda", izvod_proknjizi: "Knjiženje izvoda", izvod_ponisti: "Poništenje izvoda", izvod_obrisi: "Brisanje izvoda", blagajna_pregled: "Blagajnički izvještaj",
  imovina_popis: "Popis dugotrajne imovine", imovina_nabave: "Nabave koje nisu u popisu imovine", imovina_knjizenja: "Amortizacije i izlazi imovine", amortizacija_pripremi: "Obračun amortizacije",
  sredstva_predlozi: "Prijedlog novih sredstava", sredstvo_spremi: "Izmjena sredstva", sredstva_potvrdi: "Potvrda sredstava", sredstvo_obrisi: "Brisanje sredstva", osobe_popis: "Popis osoba",
  osobe_predlozi: "Prijedlog novih osoba", radnici_popis: "Popis zaposlenih", radnici_predlozi: "Prijedlog novih zaposlenika", radnik_spremi: "Izmjena osobe", radnici_potvrdi: "Potvrda osoba",
  radnik_obrisi: "Brisanje osobe", place_popis: "Popis obračuna plaće", placa_predlozi: "Nacrt obračuna plaće", placa_spremi: "Izmjena obračuna plaće", placa_pregledaj: "Obračun plaće",
  isplate_popis: "Popis isplata dobiti i honorara", napojnice_stanje: "Napojnice za isplatu", isplate_osobe: "Primatelji isplata", isplata_pregledaj: "Isplata", isplata_predlozi: "Nacrt isplate", isplata_spremi: "Izmjena isplate", isplata_proknjizi: "Knjiženje isplate",
  isplata_obrisi: "Brisanje nacrta isplate", isplate_postavke: "Konta za isplate", isplate_postavke_spremi: "Izmjena konta za isplate",
  vanjske_place_popis: "Plaće iz drugog sustava", vanjska_placa_pregledaj: "Čitanje plaće iz drugog sustava", vanjska_placa_proknjizi: "Knjiženje plaće iz drugog sustava",
  placa_proknjizi: "Knjiženje plaće", placa_obrisi: "Brisanje nacrta plaće", kadrovska_pregled: "Pregled kadrovske evidencije", odsutnosti_popis: "Popis odsutnosti",
  odsutnosti_predlozi: "Prijedlog odsutnosti", odsutnosti_potvrdi: "Potvrda odsutnosti", odsutnost_obrisi: "Brisanje odsutnosti", radno_vrijeme_popis: "Radno vrijeme u mjesecu",
  radno_vrijeme_upisi: "Upis radnog vremena", radni_mjesec_potvrdi: "Potvrda radnog vremena", putni_popis: "Popis putnih naloga", putni_pregledaj: "Putni nalog",
  putni_predlozi: "Prijedlog putnog naloga", putni_spremi: "Izmjena putnog naloga", putni_izdaj: "Izdavanje putnog naloga", putni_obracun_spremi: "Izmjena obračuna puta",
  putni_proknjizi: "Knjiženje putnog naloga", putni_ponisti: "Poništenje putnog naloga", putni_obrisi: "Brisanje putnog naloga", proracun_oznake: "Izvori i aktivnosti",
  proracun_izvrsenje: "Izvršenje plana", proracun_stavke: "Neraspoređene stavke proračuna", raspored_predlozi: "Prijedlog rasporeda na izvore", raspored_spremi: "Raspored na izvore",
  planovi_popis: "Financijski planovi", plan_predlozi: "Prijedlog financijskog plana", plan_donesi: "Donošenje financijskog plana", plan_obrisi: "Brisanje prijedloga plana",
  ulaganja_savjet: "Porez zamišljene prodaje", najam_popis: "Nekretnine, ugovori i primici od najma", najam_godina: "Najam u godini", nekretnine_predlozi: "Prijedlog nekretnina", nekretnina_spremi: "Izmjena nekretnine", ugovori_najma_predlozi: "Prijedlog ugovora o najmu", ugovor_najma_spremi: "Izmjena ugovora o najmu",
  najamnine_predlozi: "Prijedlog uplaćenih najamnina", najamnina_spremi: "Izmjena uplaćene najamnine", gosti_predlozi: "Prijedlog računa gostima i provizija", gost_spremi: "Izmjena računa gostu ili provizije", najam_potvrdi: "Potvrda zapisa o najmu", najam_obrisi: "Brisanje zapisa o najmu",
  ulaganja_popis: "Kupnje i prodaje", ulaganja_godina: "Kapitalni dobici u godini", ulaganja_predlozi: "Prijedlog kupnji i prodaja", ulaganje_spremi: "Izmjena kupnje ili prodaje",
  ulaganja_potvrdi: "Potvrda kupnji i prodaja", ulaganje_obrisi: "Brisanje kupnje ili prodaje",
  primici_godina: "Dividende i kamate u godini", primici_predlozi: "Prijedlog dividendi i kamata", primitak_spremi: "Izmjena dividende ili kamate", primici_potvrdi: "Potvrda dividendi i kamata", primitak_obrisi: "Brisanje dividende ili kamate",
  joppd_primici: "JOPPD za dividende i kamate", joppd_primici_predan: "Oznaka predanog JOPPD-a", platforme_popis: "Popis platformi za ulaganje", platforma_pregledaj: "Pregled izvoda s platforme", platforma_uvezi: "Uvoz izvoda s platforme",  skladista_popis: "Popis skladišta", zalihe_stanje: "Stanje zaliha", roba_kartica: "Kartica robe",
  roba_dokumenti: "Dokumenti skladišta", roba_racuni: "Računi bez primke ili izdatnice", roba_predlozi: "Prijedlog dokumenata skladišta", roba_prijedlozi: "Dokumenti skladišta koji čekaju",
  roba_prijedlog_proknjizi: "Knjiženje dokumenta skladišta", roba_prijedlog_obrisi: "Odbacivanje dokumenta skladišta", roba_pregledaj: "Dokument skladišta", dokumenti_popis: "Popis dokumenata",
  dokument_dodaj: "Dodan dokument", dokument_procitaj: "Čitanje dokumenta", dokumenti_obradi: "Obrada dokumenata", dokument_pitaj: "Pitanje o dokumentu",
  dokument_zavrsi: "Dokument označen kao gotov", dokument_pregledaj: "Pregled tablice iz dokumenta", paketi_popis: "Popis paketa", paket_pregledaj: "Stanje paketa",
  paket_prijedlozi: "Sadržaj paketa", paket_otvori: "Otvoren novi paket", paket_dodaj: "Dodani prijedlozi u paket", paket_uvezi: "Uvezena tablica u paket",
  paket_ukloni: "Uklonjeni prijedlozi iz paketa", paket_predaj: "Paket predan na provjeru", paket_izostavi: "Izmjena paketa", paket_temeljnica_spremi: "Izmjena temeljnice u paketu", paket_vrati: "Vraćanje paketa agentu",
  dopune_popis: "Popis prijedloga koje treba dopuniti", dopuna_zavrsi: "Dopunjen prijedlog", dopuna_obrisi: "Odbačen nepotpun prijedlog", prijedlog_odbaci: "Odbačen prijedlog",
  paket_odbaci: "Odbacivanje paketa", paket_odobri: "Odobrenje i knjiženje paketa", datoteka_pregledaj: "Pogledana datoteka prije slanja", dokument_posalji: "Poslan dokument s računala",
  zadana_konta: "Zadana konta", izmjena_oblik: "Popis izmjena koje se mogu predložiti", izmjena_predlozi: "Prijedlog izmjene", izmjene_popis: "Popis predloženih izmjena", izmjena_povuci: "Povučen prijedlog izmjene",
  izmjena_odobri: "Odobrena izmjena", izmjena_odbij: "Odbijena izmjena", postavke_spremi: "Izmjena podataka tvrtke", place_postavke_spremi: "Izmjena postavki plaća", putni_postavke_spremi: "Izmjena postavki putnih naloga",
  prijenos_pregledaj: "Pregled prijenosa", prijenos_tvrtka: "Podaci tvrtke iz starog programa", prijenos_dokument: "Dokument prenesene godine", prijenos_sve: "Svi dokumenti prijenosa",
  rgfi_popis: "RGFI po godinama", rgfi_pregledaj: "RGFI jedne godine", rgfi_spremi: "Bilješke i podaci za RGFI", rgfi_dokument_dodaj: "Dokument uz RGFI", rgfi_dokument_makni: "Dokument maknut s RGFI-ja", rgfi_dokumenti_spremi: "Spremljeni dokumenti za RGFI", rgfi_sifre: "Šifre za obrazac GFI-POD", rgfi_pod_spremi: "Podaci za obrazac GFI-POD", rgfi_pod_obrazac: "Popunjen obrazac GFI-POD", rgfi_predaja_upisi: "Predaja RGFI-ja", rgfi_predaja_ukloni: "Uklonjena predaja RGFI-ja",
  temeljnica_ispravi: "Ispravak temeljnice", temeljnica_storniraj: "Storno temeljnice", temeljnica_prilozi: "Dokument uz temeljnicu", temeljnica_makni_prilog: "Dokument maknut s temeljnice", razdoblje_zakljuci: "Zaključavanje razdoblja", izvjestaj_raspored_spremi: "Raspored konta u izvještajima", pd_spremi: "Podaci prijave poreza na dobit",
  partner_izmijeni: "Izmjena partnera", artikl_spremi: "Stavka cjenika", uplata_proknjizi: "Knjiženje uplate", nalog_izdaj: "Uplatnica ili isplatnica", nalog_storniraj: "Storno uplatnice ili isplatnice", eracuni_preuzmi: "Preuzimanje eRačuna dobavljača",
  amortizacija_proknjizi: "Knjiženje amortizacije", izlaz_proknjizi: "Isknjiženje sredstva", roba_ponisti: "Poništenje dokumenta skladišta", kadrovski_spremi: "Izmjena kadrovske evidencije", radni_mjesec_otvori: "Otvaranje potvrđenog radnog vremena",
  joppd_popis: "Popis JOPPD-a", joppd_pregledaj: "JOPPD s osobnim podacima", joppd_kapitalni: "JOPPD za kapitalne dobitke", dohodak_godina: "Godišnji porez na dohodak", dohodak_spremi: "Primici i olakšice za godišnji porez",
  osobni_podaci_spremi: "Izmjena osobnih podataka", kalendar_postavke_spremi: "Izmjena postavki kalendara", rok_oznaci: "Oznaka obavljenog roka", podsjetnik_spremi: "Novi podsjetnik", podsjetnik_obrisi: "Brisanje podsjetnika",
  proracun_oznake_spremi: "Izmjena izvora i aktivnosti", raspored_po_pravilima: "Raspored po pravilima",
  budzet_pregled: "Kućni proračun", budzet_stavke: "Promet kućnog proračuna", budzet_postavke: "Kategorije kućnog proračuna", budzet_izvod_ucitaj: "Učitan izvod u kućni proračun", budzet_izvod_dodaj: "Upisan izvod u kućni proračun", budzet_rasporedi: "Raspored po kategorijama",
  budzet_postavke_spremi: "Izmjena kategorija i plana", budzet_racun_spremi: "Naziv računa u kućnom proračunu", budzet_stavka_dodaj: "Trošak ili prihod bez izvoda", budzet_stavka_obrisi: "Brisanje upisanog troška ili prihoda", budzet_izvod_obrisi: "Brisanje izvoda iz kućnog proračuna",
  arhiv_popis: "Osobni arhiv", arhiv_spremi: "Zapis u osobnom arhivu", arhiv_obrisi: "Brisanje iz osobnog arhiva", neto_imovina: "Pregled imovine", neto_imovina_spremi: "Imovina ili dug", neto_imovina_obrisi: "Brisanje imovine ili duga",
  novosti: "Rokovi i događaji", skupine_konta: "Skupine kontnog plana", zakljucna_pripremi: "Priprema zaključnih knjiženja", racuni_bez_jira: "Računi bez JIR-a", certifikat_pregledaj: "Podaci o certifikatu", posrednik_pregledaj: "Posrednik za eRačune",
  naplate_popis: "Naplate za prijavu", eracuni_primljeni: "Primljeni eRačuni", pd_prijava: "Prijava poreza na dobit", nalog_pregledaj: "Uplatnica ili isplatnica", izlaz_pripremi: "Priprema isknjiženja sredstva", kalendar: "Kalendar rokova",
  skladiste_spremi: "Skladište i njegova konta", kontni_plan_ucitaj: "Učitavanje kontnog plana", tvrtka_izmijeni: "Izmjena klijenta i modula", kopija_napravi: "Izrada sigurnosne kopije", baza_stanje: "Stanje baze podataka", baza_provjeri: "Provjera baze podataka", baza_prijedi: "Prelazak na drugu bazu podataka", izvoz_napravi: "Izvoz podataka klijenta", uvoz_pokreni: "Prijenos knjiga iz drugog programa",
  sifre_popis: "Službene šifre za obrasce",
  adrese_popis: "Ulice i mjesta",
};

export const predmetiZa = (p: Predmeti | undefined, ulaz: unknown, ishodRadnje: unknown): string[] =>
  (p ? [...new Set([...p(ulaz, ishodRadnje), ...((ishodRadnje as { zaDopunu?: { id: string }[] } | null)?.zaDopunu ?? []).map((d) => DOPUNA + d.id)].filter((x) => x !== undefined && x !== null))] : []) as string[];

export const VRSTE_ZAPISA = ["citanje", "prijedlog", "odluka", "neuspjelo"] as const;
export type VrstaZapisa = (typeof VRSTE_ZAPISA)[number];
export interface ZapisPovijesti {
  id: number; kada: string; ime: string; tvrtkaId: string | null; tvrtka: string | null; vrsta: VrstaZapisa; radnja: string; opis: string; ulaz: string; greska: string | null;
  ekran: string | null;
  odluke: { odluka: Odluka; ime: string; kada: string; koliko: number }[];
  predmeta: number;
}
