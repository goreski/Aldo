import type { Radnja } from "./radnja.ts";
import { PREDLOZIVO } from "./predlozivo.ts";

export const DRUGI_PUT: Record<string, string[]> = {
  konta_dodaj: ["paket_dodaj", "paket_uvezi"], temeljnica_proknjizi: ["paket_dodaj"], partner_dodaj: ["paket_dodaj"], racun_izdaj: ["paket_dodaj"], racun_zaprimi: ["paket_dodaj"],
  izvod_raspored: ["izvod_rasporedi"], pdv_rucno: ["pdv_rucno_spremi"], placa_spremi: ["placa_predlozi"], placa_uobicajeno: ["placa_predlozi"], isplata_spremi: ["isplata_predlozi"], isplate_osobe: ["osobe_popis"], odsutnost_dodaj: ["odsutnosti_predlozi"], radni_dan_spremi: ["radno_vrijeme_upisi"],
  putni_spremi: ["putni_predlozi"], putni_obracun_spremi: ["putni_predlozi"], putni_radnici: ["radnici_popis"], raspored_spremi: ["raspored_predlozi"], plan_spremi: ["plan_predlozi"], roba_proknjizi: ["roba_predlozi"],
  place_postavke: ["izmjena_oblik", "zadana_konta"], isplate_postavke: ["izmjena_oblik", "zadana_konta"], putni_postavke: ["izmjena_oblik", "zadana_konta"], izvjestaj_raspored: ["izmjena_oblik"], izvjestaji_godine: ["godisnji_izvjestaji"],
  na_provjeri: ["izmjene_popis", "paketi_popis", "dopune_popis"], prijedlozi_modula: ["izmjene_popis", "paketi_popis", "dopune_popis"], rijeseno_popis: ["paketi_popis", "izmjene_popis"], izmjena_pregledaj: ["izmjene_popis"], dopuna_pregledaj: ["dopune_popis"], dokument_opis: ["dokumenti_popis", "dokument_procitaj"],
  vanjska_placa_pregledaj: ["dokument_procitaj", "paket_dodaj"], vanjska_placa_proknjizi: ["paket_dodaj"],
  budzet_izvodi: ["budzet_pregled", "budzet_stavke"],
  temeljnica_nacini: ["izmjena_oblik"], platforme_popis: ["ulaganja_predlozi", "primici_predlozi"], platforma_pregledaj: ["ulaganja_predlozi", "primici_predlozi"], platforma_uvezi: ["ulaganja_predlozi", "primici_predlozi"], prijedlozi_polja: ["temeljnice_popis", "artikli_popis"],
};

const jer = (razlog: string, ...radnje: string[]) => radnje.map((r) => [r, razlog] as const);
export const SAMO_OSOBA: Record<string, string> = Object.fromEntries([
  ...jer("o prijedlogu koji čeka odlučuje osoba, na ekranu Provjera ili u modulu",
    "paket_odobri", "paket_vrati", "paket_odbaci", "paket_izostavi", "paket_temeljnica", "paket_temeljnica_spremi", "prijedlog_odbaci", "dopuna_zavrsi", "dopuna_obrisi", "izmjena_odobri", "izmjena_odbij",
    "izvod_proknjizi", "pdv_zakljuci", "sredstva_potvrdi", "radnici_potvrdi", "placa_proknjizi", "isplata_proknjizi", "odsutnosti_potvrdi", "radni_mjesec_potvrdi", "putni_izdaj", "putni_proknjizi", "plan_donesi", "ulaganja_potvrdi", "primici_potvrdi", "joppd_primici_predan", "najam_potvrdi", "roba_prijedlog_proknjizi", "roba_prijedlog_obrisi", "dokument_odgovori"),
  ...jer("podaci odlaze Poreznoj upravi, posredniku ili kupcu, pa slanje pokreće osoba", "racun_fiskaliziraj", "eracun_posalji", "eracuni_osvjezi", "eracun_odbij", "naplate_prijavi"),
  ...jer("lozinke, ključeve i certifikate upisuje samo administrator, u Administraciji, a za klijenta na kartici Podaci tvrtke u postavkama klijenta",
    "certifikat_spremi", "certifikat_ukloni", "posrednik_spremi", "posrednik_ukloni", "posta_pregledaj", "posta_spremi", "posta_iskljuci", "eposta_zatrazi", "eposta_potvrdi", "model_pregledaj", "model_spremi", "model_iskljuci"),
  ...jer("korisnicima, pravima i vezama agenata upravlja samo administrator", "korisnici_popis", "korisnik_dodaj", "korisnik_izmijeni", "korisnik_moduli", "korisnik_obrisi", "korisnik_dvokorak_iskljuci", "pristup_postavi", "veze_popis", "veza_dodaj", "veza_osobni", "veza_opozovi"),
  ...jer("klijente dodaje, briše i vraća samo administrator, na ekranu Klijenti", "tvrtka_dodaj", "brisanje_pregledaj", "brisanje_zatrazi", "brisanje_potvrdi", "testna_izbaci", "obrisani_popis", "obrisani_vrati", "trajno_zatrazi", "trajno_potvrdi"),
  ...jer("knjige iz starog programa kao novog klijenta prenosi administrator, na ekranu Prijenos iz drugog programa. U postojećeg klijenta možete ih prenijeti kroz paket_uvezi", "uvoz_stanje", "uvoz_pocni", "uvoz_pregledaj", "uvoz_pokreni", "uvoz_odustani"),
  ...jer("sadrži osobne podatke, koji ne izlaze iz Alda. Bez njih rade osobe_popis, radnici_popis, kadrovska_pregled i radno_vrijeme_popis", "kadrovski_pregledaj", "radno_vrijeme_pregledaj", "radno_vrijeme_godina", "osobni_podaci"),
  ...jer("podaci starog programa samo su ponuđeni u praznom obrascu Podaci tvrtke, a sprema ih osoba", "prijenos_tvrtka"),
  ...jer("ispis i datoteku za predaju osoba preuzima na ekranu, a iste podatke vraćaju alati za čitanje", "pdv_obrazac", "pdv_zbirna_obrazac", "pdv_datoteka", "pdv_zbirna_datoteka", "potrosnja_obrazac", "potrosnja_datoteka", "izvjestaj_obrazac", "pd_obrazac", "pd_datoteka", "ispis_pdf", "eracun_xml", "joppd_obrazac", "joppd_datoteka", "joppd_kapitalni_obrazac", "joppd_kapitalni_datoteka", "joppd_primici_obrazac", "joppd_primici_datoteka", "dohodak_obrazac", "prijenos_dokument", "prijenos_sve", "rgfi_obrazac", "rgfi_pod_obrazac", "rgfi_paket"),
  ...jer("sigurnosna kopija i izvoz sadrže sve podatke odjednom, pa ih uz lozinku pokreće samo administrator, na ekranu O aplikaciji", "kopija_stanje", "kopija_napravi", "izvoz_napravi"),
  ...jer("bazom podataka upravlja samo administrator, na ekranu O aplikaciji", "baza_stanje", "baza_provjeri", "baza_prijedi"),
  ...jer("potpis je osoban", "potpisi_moji", "potpis_pronadji", "potpis_dodaj", "potpis_ukloni", "dokument_potpisi"),
  ...jer("pripada samo osobi koja je prijavljena", "prikaz_spremi", "slika_spremi", "povijest", "razgovor_dostupan", "razgovori_popis", "razgovor_pregledaj", "razgovor_obrisi"),
]);

export const kakoDalje = (ime: string): string =>
  ime in PREDLOZIVO ? "To odobrava osoba. Pripremite s alatom izmjena_predlozi: isto ime pošaljite kao radnja, a podatke kao ulaz"
    : DRUGI_PUT[ime] ? `Za to koristite: ${DRUGI_PUT[ime].join(", ")}`
    : SAMO_OSOBA[ime] ? `To radi samo osoba u Aldu: ${SAMO_OSOBA[ime]}. Recite joj gdje i što treba napraviti`
    : "Taj alat ne postoji";

export const putevi = (r: Radnja): string[] => [r.alat && "alat", r.ime in PREDLOZIVO && "izmjena", r.ime in DRUGI_PUT && "drugi alat", r.ime in SAMO_OSOBA && "osoba"].filter((x) => x !== false);
