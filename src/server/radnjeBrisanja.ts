import { ispisiDatum } from "../datum.ts";
import { uHrvatskoj } from "./fiskalizacija.ts";
import { z } from "zod";
import { Prekrsaj } from "../knjige.ts";
import { type Korisnik, Odbijeno, ROK_VRACANJA, type Ured } from "../ured.ts";
import { POSTE } from "./posta/index.ts";
import { KOD_MINUTA, obavijesti, posaljiKod, potvrdiKod, uzPostu, zapreka } from "./potvrde.ts";
import { provjeriLozinku } from "./prijava.ts";
import { eposta, mojaLozinka as lozinka, type Radnja, radnja, T, tvrtkaId } from "./radnja.ts";

const kod = z.string().max(40), ovaj = z.object({ tvrtkaId });
const O = "/obrisani/:tvrtkaId";
type Korak = "brisanje" | "trajno";

const NIJE_VI = "Ako to niste vi, nikome ne dajte kod i odmah promijenite svoju lozinku u Aldu.";
const uZagrebu = (t: string | number) => { const d = uHrvatskoj(new Date(t)); return `${ispisiDatum(d)} ${d.slice(11, 16)}`; };

async function klijentZa(ured: Ured, id: string, korak: Korak): Promise<{ naziv: string }> {
  const t = (korak === "brisanje" ? await ured.sveTvrtke() : await ured.obrisani()).find((x) => x.id === id);
  if (!t) throw new Prekrsaj("KN007", korak === "brisanje" ? "Klijent ne postoji" : "Klijent nije među obrisanima");
  return t;
}
async function bezZapreke(ured: Ured, korisnik: Korisnik): Promise<string> {
  const z = await zapreka(ured, korisnik);
  if (z?.razlog === "posta") throw new Odbijeno("Slanje e-pošte nije postavljeno, a bez koda s e-pošte klijent se ne može obrisati");
  if (z?.razlog === "adresa") throw new Odbijeno("Prvo potvrdite svoju adresu e-pošte na ekranu Povezivanje");
  if (z) throw new Odbijeno(`Adresa ili postavke e-pošte nedavno su promijenjene, pa je brisanje moguće od ${uZagrebu(z.od!)}`);
  return korisnik.eposta!;
}

const zatrazi = (korak: Korak) => async ({ ured, korisnik }: { ured: Ured; korisnik: Korisnik }, u: { tvrtkaId: string; naziv: string; lozinka: string }) => {
  const t = await klijentZa(ured, u.tvrtkaId, korak);
  if (korak === "trajno") await ured.smijeTrajno(u.tvrtkaId);
  const eposta = await bezZapreke(ured, korisnik);
  if (u.naziv.trim().normalize("NFC") !== t.naziv.trim().normalize("NFC")) throw new Prekrsaj("KN004", "Upisani naziv nije jednak nazivu klijenta");
  await provjeriLozinku(ured, korisnik, u.lozinka);
  await posaljiKod(ured, korisnik.id, `${korak}:${u.tvrtkaId}`, eposta, (k) => ({
    predmet: korak === "brisanje" ? "Aldo: kod za brisanje klijenta" : "Aldo: kod za trajno brisanje klijenta",
    tekst: `Zatraženo je ${korak === "brisanje" ? "brisanje" : "TRAJNO brisanje"} klijenta „${t.naziv}”.\n\nKod: ${k}\n\nVrijedi ${KOD_MINUTA} minuta. ${NIJE_VI}\n`,
  }));
  return { eposta, minuta: KOD_MINUTA };
};
const potvrdi = (korak: Korak) => async ({ ured, korisnik }: { ured: Ured; korisnik: Korisnik }, u: { tvrtkaId: string; kod: string }) => {
  const t = await klijentZa(ured, u.tvrtkaId, korak);
  await bezZapreke(ured, korisnik);
  potvrdiKod(korisnik.id, `${korak}:${u.tvrtkaId}`, u.kod);
  if (korak === "brisanje") {
    await ured.obrisiKlijenta(u.tvrtkaId, korisnik.id);
    await obavijesti(ured, "Aldo: klijent je obrisan", `Klijent „${t.naziv}” je obrisan. Obrisala ga je osoba: ${korisnik.ime}.\n\nKnjige i dokumenti su sačuvani. Svaki administrator može ga vratiti na ekranu Svi klijenti, na kartici Obrisani. Trajno se može obrisati tek nakon ${uZagrebu(Date.now() + ROK_VRACANJA)}.\n`);
    return;
  }
  const arhiva = await ured.trajnoObrisiKlijenta(u.tvrtkaId, korisnik.id);
  await obavijesti(ured, "Aldo: klijent je trajno obrisan", `Klijent „${t.naziv}” trajno je obrisan iz Alda. Obrisala ga je osoba: ${korisnik.ime}.\n${arhiva ? `\nKnjige i dokumenti premješteni su u mapu ${arhiva}, u mapi s podacima.\n` : ""}`);
  return { arhiva };
};

export const radnjeBrisanja: Radnja[] = [
  radnja("brisanje_pregledaj", "Što bi se obrisalo s klijentom i može li prijavljena osoba to potvrditi", "GET", `${T}/brisanje`, "administrator", ovaj,
    async ({ ured, korisnik }, u) => ({ sadrzaj: await ured.sadrzajKlijenta(u.tvrtkaId), zapreka: await zapreka(ured, korisnik) })),
  radnja("brisanje_zatrazi", "Provjerava naziv i lozinku i šalje kod za brisanje klijenta", "POST", `${T}/brisanje`, "administrator", ovaj.extend({ naziv: z.string().max(200), lozinka }), zatrazi("brisanje")),
  radnja("brisanje_potvrdi", "Briše klijenta uz kod s e-pošte. Još se može vratiti", "POST", `${T}/brisanje/potvrdi`, "administrator", ovaj.extend({ kod }), potvrdi("brisanje")),

  radnja("testna_izbaci", "Trajno briše testnu tvrtku koja je došla s Aldom. Klijent se ne zadaje, pa se ovako ne može obrisati nijedan drugi", "POST", "/testna/izbaci", "administrator", z.object({}),
    async ({ ured, korisnik }) => { if (!(await ured.izbaciTestnu(korisnik.id))) throw new Prekrsaj("KN007", "Testna tvrtka je već izbačena"); }),

  radnja("obrisani_popis", "Obrisani klijenti i zapis o brisanjima", "GET", "/obrisani", "administrator", z.object({}),
    async ({ ured, korisnik }) => ({ klijenti: await ured.obrisani(), povijest: await ured.povijestBrisanja(), zapreka: await zapreka(ured, korisnik) })),
  radnja("obrisani_vrati", "Vraća obrisanog klijenta, sa svim knjigama i pravima", "POST", `${O}/vrati`, "administrator", ovaj, async ({ ured, korisnik }, u) => {
    const { naziv } = await klijentZa(ured, u.tvrtkaId, "trajno");
    await ured.vratiKlijenta(u.tvrtkaId, korisnik.id);
    await obavijesti(ured, "Aldo: klijent je vraćen", `Obrisani klijent „${naziv}” ponovno je u Aldu. Vratila ga je osoba: ${korisnik.ime}.\n`);
  }),
  radnja("trajno_zatrazi", "Provjerava naziv i lozinku i šalje kod za trajno brisanje", "POST", `${O}/trajno`, "administrator", ovaj.extend({ naziv: z.string().max(200), lozinka }), zatrazi("trajno")),
  radnja("trajno_potvrdi", "Trajno briše klijenta iz Alda, a njegove datoteke premješta u arhivu", "POST", `${O}/trajno/potvrdi`, "administrator", ovaj.extend({ kod }), potvrdi("trajno")),

  radnja("korisnik_obrisi", "Trajno zatvara pristup osobi ili agentu, uz lozinku administratora. Ime ostaje u knjigama", "POST", "/korisnici/:korisnikId/obrisi", "administrator", z.object({ korisnikId: z.uuid(), mojaLozinka: lozinka }),
    async ({ ured, korisnik }, u) => {
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      const k = (await ured.korisnici()).find((x) => x.id === u.korisnikId);
      await ured.obrisiKorisnika(u.korisnikId, korisnik.id);
      await obavijesti(ured, "Aldo: korisnik je obrisan", `Korisnik „${k!.ime}” više nema pristup Aldu. Obrisala ga je osoba: ${korisnik.ime}.\n`, { dodatno: k!.administrator ? k!.eposta : undefined });
    }),

  radnja("korisnik_dvokorak_iskljuci", "Gasi drugi korak prijave osobi koja je ostala bez mobitela i rezervnih kodova, uz lozinku administratora", "POST", "/korisnici/:korisnikId/dvokorak/iskljuci", "administrator", z.object({ korisnikId: z.uuid(), mojaLozinka: lozinka }),
    async ({ ured, korisnik }, u) => {
      if (u.korisnikId === korisnik.id) throw new Odbijeno("Svoj drugi korak isključite na ekranu Prijava i sigurnost, uz kod");
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      const k = (await ured.korisnici()).find((x) => x.id === u.korisnikId);
      if (!k?.dvokorak) throw new Prekrsaj("KN007", "Prijava u dva koraka nije uključena");
      await ured.spremiDvokorak(k.id, null);
      await ured.zabiljeziPrijavu(k.id, "bez-dvokoraka", { uredjaj: "", adresa: null });
      await obavijesti(ured, "Aldo: isključen drugi korak prijave", `Korisnik „${k.ime}” prijavljuje se samo lozinkom. Drugi korak isključila je osoba: ${korisnik.ime}.\n`, { dodatno: k.eposta });
    }),

  radnja("posta_pregledaj", "Postavke slanja e-pošte, bez lozinke, i adresa prijavljene osobe", "GET", "/posta", "administrator", z.object({}),
    async ({ ured, korisnik }) => {
      const { postavke: p } = await ured.posta(), tajna = new Set(p && POSTE[p.vrsta]?.polja.filter((y) => y.tajno).map((y) => y.ime));
      return {
        odabrana: p && { vrsta: p.vrsta, pristup: Object.fromEntries(Object.entries(p.pristup).filter(([k]) => !tajna.has(k))) },
        moguce: Object.entries(POSTE).map(([vrsta, { naziv, polja }]) => ({ vrsta, naziv, polja })), eposta: korisnik.eposta ?? null,
      };
    }),
  radnja("posta_spremi", "Isproba i sprema slanje e-pošte. Ostali administratori dobiju obavijest", "POST", "/posta", "administrator",
    z.object({ mojaLozinka: lozinka, vrsta: z.string().refine((v) => Object.hasOwn(POSTE, v), "Način slanja ne postoji"), pristup: z.record(z.string().max(40), z.string().trim().max(500)) }),
    async ({ ured, korisnik }, u) => {
      const { polja, provjeri } = POSTE[u.vrsta]!, { postavke: prije } = await ured.posta();
      const isto = prije?.vrsta === u.vrsta && polja.every((y) => y.tajno || (prije.pristup[y.ime] ?? "") === (u.pristup[y.ime] ?? ""));
      const pristup = Object.fromEntries(polja.flatMap(({ ime, naziv, neobvezno, tajno }) => {
        const v = u.pristup[ime] || (tajno && isto ? prije!.pristup[ime] : "");
        if (!v && !neobvezno) throw new Prekrsaj("KN004", `Nedostaje podatak: ${naziv}`);
        return v ? [[ime, v]] : [];
      }));
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      await uzPostu(() => provjeri(pristup));
      await ured.spremiPostu({ vrsta: u.vrsta, pristup }, isto);
      if (prije && !isto) await obavijesti(ured, "Aldo: promijenjeno slanje e-pošte", `Postavke slanja e-pošte promijenila je osoba: ${korisnik.ime}. Sljedeća 24 sata nitko ne može obrisati klijenta.\n`, { posta: prije });
    }),
  radnja("posta_iskljuci", "Briše postavke slanja e-pošte. Klijenti se tada ne mogu brisati", "POST", "/posta/iskljuci", "administrator", z.object({ mojaLozinka: lozinka }),
    async ({ ured, korisnik }, u) => {
      const { postavke: prije } = await ured.posta();
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      await ured.spremiPostu(null);
      if (prije) await obavijesti(ured, "Aldo: isključeno slanje e-pošte", `Slanje e-pošte isključila je osoba: ${korisnik.ime}.\n`, { posta: prije });
    }),
  radnja("eposta_zatrazi", "Šalje kod na adresu koju osoba želi koristiti za potvrde", "POST", "/ja/eposta", "administrator", z.object({ adresa: eposta.max(200), mojaLozinka: lozinka }),
    async ({ ured, korisnik }, u) => {
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      await posaljiKod(ured, korisnik.id, `eposta:${u.adresa}`, u.adresa, (k) => ({ predmet: "Aldo: potvrda adrese", tekst: `Ovom adresom osoba ${korisnik.ime} želi potvrđivati osjetljive radnje u Aldu.\n\nKod: ${k}\n\nVrijedi ${KOD_MINUTA} minuta. ${NIJE_VI}\n` }));
    }),
  radnja("eposta_potvrdi", "Sprema adresu za potvrde. Ostali administratori dobiju obavijest", "POST", "/ja/eposta/potvrdi", "administrator", z.object({ adresa: eposta.max(200), kod }),
    async ({ ured, korisnik }, u) => {
      potvrdiKod(korisnik.id, `eposta:${u.adresa}`, u.kod);
      await ured.spremiEpostu(korisnik.id, u.adresa);
      await obavijesti(ured, "Aldo: nova adresa za potvrde", `${korisnik.ime} od sada osjetljive radnje u Aldu potvrđuje adresom ${u.adresa}.\n`, { dodatno: korisnik.eposta });
    }),
];
