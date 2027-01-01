import { z } from "zod";
import { UPUTE_KNJIGA } from "../mcp/posluzitelj.ts";
import { type Dogadjaj, Granica, odgovori, povijest } from "../razgovor.ts";
import { JEZICI, type Korisnik, Odbijeno, type Tvrtka, type Ured, VRSTE_KLIJENATA } from "../ured.ts";
import { alatiRazgovora, porukaGreske } from "./alati.ts";
import { danas, tvrtkaId } from "./radnja.ts";

const ulazRazgovora = z.object({ tvrtkaId, razgovorId: z.uuid().optional(), tekst: z.string().trim().max(12_000, "Poruka je preduga"), dokumentIds: z.array(z.uuid()).max(20, "Odjednom se može priložiti najviše 20 dokumenata").default([]) })
  .refine((u) => u.tekst || u.dokumentIds.length, "Upišite poruku");
const zauzeti = new Set<string>();

const sustav = (t: Tvrtka, osoba: Korisnik) => `Vi ste pomoćnik u Aldu, knjigovodstvenom programu. Razgovarate s osobom koja vodi knjige. Čitate knjige i pripremate prijedloge, a knjiži samo osoba.

Otvoren je klijent ${JSON.stringify(t.naziv)}, vrsta "${t.vrsta}" (${VRSTE_KLIJENATA[t.vrsta]}). Alati rade samo s njim i tvrtkaId im ne treba. Za drugog klijenta osoba otvara njegov razgovor. Danas je ${danas()}.
${t.razina === "cita" ? "Osoba ovdje ima pravo samo na pregled, pa ne možete ništa predložiti." : `
Prijedlozi:
1. Prije kontiranja pogledajte konta_popis i kako je slično knjiženo ranije.
2. paket_otvori, zatim paket_dodaj, a za tablice dokument_pregledaj i paket_uvezi s proba: true.
3. paket_pregledaj pokazuje greške. Kad ih nema, paket_predaj i recite osobi da paket čeka na ekranu Provjera.
4. Obavezan podatak koji nemate izostavite i ne izmišljajte ga. Prijedlog se svejedno spremi, a osoba ga dopuni na ekranu Provjera. Recite što nedostaje.
5. Prijedloge pripremajte samo kad osoba to traži ili kad priloži dokument.

Dokumenti:
- Što osoba priloži već je spremljeno u Aldo. Pozovite dokumenti_obradi: izvode banke i eRačune Aldo pripremi sam.
- Ostale pročitajte s dokument_procitaj ili dokument_pregledaj i napravite prijedlog u pravom modulu, s dokumentId. Prijedlog bez polja dokumentId zaključite s dokument_zavrsi.
- Odluku, ugovor i slično možete priložiti uz temeljnicu. Uz novu temeljnicu ide u polje prilozi u paket_dodaj, a uz već proknjiženu kroz izmjena_predlozi, radnja temeljnica_prilozi. Osoba to odobri.
- Prijepis skena može imati pogrešaka. Zbroj i datume provjerite, a u što niste sigurni upišite u pitanje uz prijedlog.`}

Odgovori:
- Pišite na jeziku ${osoba.prikaz.jezik === "en" ? JEZICI.en : "hrvatskom"}, osim ako osoba piše na drugom. Kratko i običnim riječima, bez uvoda i bez opisa kojim ste se alatima služili.
- Svaki broj uzmite iz knjiga, alatom. Ne računajte napamet ono što Aldo već zbraja. Navedite razdoblje na koje se odnosi.
- Možete koristiti popise, podebljano i male tablice. Poveznice i slike ne prikazuju se.
- Što u Aldu ne postoji ili ne možete, recite odmah.
- Za porezna pravila koja ne vidite u Aldu recite da ih treba provjeriti.

${UPUTE_KNJIGA}`;

export async function odgovoriOsobi(ured: Ured, osoba: Korisnik, tijelo: unknown): Promise<(prekid: AbortSignal) => AsyncGenerator<Dogadjaj>> {
  const u = ulazRazgovora.parse(tijelo), knjige = await ured.knjige(osoba.id, u.tvrtkaId), postavke = await ured.model();
  if (!postavke?.tvrtke.includes(u.tvrtkaId)) throw new Odbijeno("Razgovor za ovog klijenta nije uključen. Uključuje ga administrator na ekranu Povezivanje.");
  const tvrtka = (await ured.tvrtke(osoba.id)).find((t) => t.id === u.tvrtkaId)!, mjesec = () => danas().slice(0, 7);
  const provjeriGranicu = async () => {
    const p = await ured.potrosnja(mjesec());
    if (p.ulaz + p.izlaz >= postavke.granica) throw new Granica("Potrošena je mjesečna granica za razgovor. Povećava je administrator na ekranu Povezivanje.");
  };
  await provjeriGranicu();
  const svi = u.dokumentIds.length ? await knjige.dokumenti() : [];
  const dokumenti = u.dokumentIds.map((id) => {
    const d = svi.find((x) => x.id === id);
    if (!d) throw new Odbijeno("Priloženi dokument ne postoji");
    return { id, naziv: d.naziv };
  });
  if (zauzeti.has(osoba.id)) throw new Odbijeno("Prethodni odgovor još traje. Pričekajte ga ili prekinite.");
  zauzeti.add(osoba.id);
  try {
    const prije = u.razgovorId ? await knjige.razgovor(u.razgovorId, osoba.id) : [], pitanje = { tko: "osoba" as const, tekst: u.tekst, dokumenti, podrucja: [] };
    const id = await knjige.dodajPoruku(u.razgovorId, osoba.id, pitanje), pomocnik = await ured.pomocnik(osoba.id, u.tvrtkaId);
    return async function* (prekid) {
      let tekst = "";
      const podrucja = new Set<string>();
      try {
        yield { vrsta: "razgovor", id };
        for await (const d of odgovori({
          postavke, sustav: sustav(tvrtka, osoba), poruke: povijest([...prije, pitanje]), alati: alatiRazgovora(ured, osoba, { ...pomocnik, osobni: !!postavke.osobni }, tvrtka), signal: prekid,
          potroseno: async (p) => { await ured.zabiljeziPotrosnju(osoba.id, mjesec(), p); await provjeriGranicu(); },
        })) {
          if (d.vrsta === "tekst") tekst += d.tekst;
          if (d.vrsta === "podrucje") podrucja.add(d.naziv);
          yield d;
        }
      } catch (e) {
        if (prekid.aborted) return;
        const poruka = porukaGreske(e);
        if (poruka === null) console.error(e);
        yield { vrsta: "greska", poruka: poruka ?? "Greška na serveru" };
      } finally {
        zauzeti.delete(osoba.id);
        if (tekst.trim() || podrucja.size) await knjige.dodajPoruku(id, osoba.id, { tko: "pomocnik", tekst: tekst.trim(), dokumenti: [], podrucja: [...podrucja] }).catch(() => {});
      }
    };
  } catch (e) {
    zauzeti.delete(osoba.id);
    throw e;
  }
}
