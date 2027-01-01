import { closeSync, mkdirSync, openSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { ispisiDatum } from "./datum.ts";
import type { Knjige, Razdoblje } from "./knjige.ts";
import { datotekeSheme } from "./sqlite/baza.ts";
import { VRSTE_KLIJENATA, type Tvrtka } from "./ured.ts";
import { type List, NAJVISE_REDOVA, upisiXlsx } from "./xlsx.ts";
import { napraviZip } from "./zip.ts";

const SVE: Razdoblje = { od: "0000-01-01", do: "9999-12-31" };
const uZagrebu = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Zagreb" });
const SMJEROVI = { izlazni: "Izlazni", ulazni: "Ulazni" } as const;

const svrstaj = (t: string) => t.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/^\.+|[. ]+$/g, "") || "dokument";
function naziviDatoteka(dokumenti: { id: string; naziv: string }[]): Map<string, string> {
  const zauzeti = new Set<string>(), nazivi = new Map<string, string>();
  for (const d of dokumenti) {
    const cijeli = svrstaj(d.naziv), tocka = cijeli.lastIndexOf("."), nastavak = tocka > 0 && cijeli.length - tocka <= 10 ? cijeli.slice(tocka) : "", ime = cijeli.slice(0, cijeli.length - nastavak.length).slice(0, 120);
    let n = `${ime}${nastavak}`;
    for (let i = 2; zauzeti.has(n.toLowerCase()); i++) n = `${ime} (${i})${nastavak}`;
    zauzeti.add(n.toLowerCase());
    nazivi.set(d.id, n);
  }
  return nazivi;
}

async function listovi(k: Knjige, datoteke: Map<string, string>): Promise<List[]> {
  const konta = await k.konta(), nazivi = new Map(konta.map((x) => [x.broj, x.naziv]));
  const svi: List[] = [
    { naziv: "Glavna knjiga", stupci: [{ naziv: "Temeljnica", sirina: 12 }, { naziv: "Datum knjiženja", vrsta: "datum" }, { naziv: "Datum dokumenta", vrsta: "datum" }, { naziv: "Isprava", sirina: 18 }, { naziv: "Opis", sirina: 40 }, { naziv: "Redak", vrsta: "broj", sirina: 7 }, { naziv: "Konto", sirina: 10 }, { naziv: "Naziv konta", sirina: 32 }, { naziv: "Duguje", vrsta: "iznos" }, { naziv: "Potražuje", vrsta: "iznos" }, { naziv: "Partner", sirina: 30 }, { naziv: "OIB partnera" }, { naziv: "Broj računa", sirina: 18 }, { naziv: "Dospijeće", vrsta: "datum" }, { naziv: "Predložio", sirina: 18 }, { naziv: "Odobrio", sirina: 18 }],
      redovi: (await k.dnevnik(SVE)).map((r) => [`${r.broj}/${r.godina}`, r.datum, r.datumDokumenta, r.isprava, r.opis, r.rb, r.konto, nazivi.get(r.konto), r.duguje, r.potrazuje, r.partner, r.partnerOib, r.veza, r.dospijece, r.predlozio, r.odobrio]) },
    { naziv: "Kontni plan", stupci: [{ naziv: "Konto", sirina: 10 }, { naziv: "Naziv", sirina: 60 }], redovi: konta.map((x) => [x.broj, x.naziv]) },
    { naziv: "Partneri", stupci: [{ naziv: "Naziv", sirina: 36 }, { naziv: "OIB" }, { naziv: "Strani porezni broj", sirina: 18 }, { naziv: "Adresa", sirina: 30 }, { naziv: "Poštanski broj" }, { naziv: "Mjesto", sirina: 20 }, { naziv: "Država", sirina: 8 }, { naziv: "E-pošta", sirina: 28 }, { naziv: "IBAN", sirina: 26 }, { naziv: "Rok plaćanja, dana", vrsta: "broj", sirina: 18 }],
      redovi: (await k.partneri()).map((p) => [p.naziv, p.oib, p.straniPorezniBroj, p.adresa, p.postanskiBroj, p.mjesto, p.drzava, p.email, p.iban, p.rokPlacanja]) },
    { naziv: "Računi", stupci: [{ naziv: "Smjer", sirina: 9 }, { naziv: "Broj računa", sirina: 18 }, { naziv: "Datum", vrsta: "datum" }, { naziv: "Datum knjiženja", vrsta: "datum" }, { naziv: "Dospijeće", vrsta: "datum" }, { naziv: "Partner", sirina: 34 }, { naziv: "Osnovica", vrsta: "iznos" }, { naziv: "PDV", vrsta: "iznos" }, { naziv: "Ukupno", vrsta: "iznos" }, { naziv: "Otvoreno", vrsta: "iznos" }, { naziv: "Temeljnica", sirina: 12 }, { naziv: "Napomena", sirina: 12 }],
      redovi: [...(await k.racuni("izlazni", SVE)), ...(await k.racuni("ulazni", SVE))].map((r) => [SMJEROVI[r.smjer], r.oznaka, r.datum, r.datumKnjizenja, r.dospijece, r.partner, r.osnovica, r.pdv, r.iznos, r.otvoreno, r.temeljnica, r.storniran ? "Storniran" : r.ispravlja ? "Ispravak" : null]) },
    { naziv: "Dokumenti", stupci: [{ naziv: "Datoteka u mapi dokumenti", sirina: 50 }, { naziv: "Izvorni naziv", sirina: 50 }, { naziv: "Dodano", vrsta: "datum" }, { naziv: "Dodao", sirina: 20 }], redovi: (await k.dokumenti()).map((d) => [datoteke.get(d.id), d.naziv, uZagrebu(new Date(d.kada)), d.dodao]) },
  ];
  return svi.filter((l) => l.redovi.length).flatMap((l) => Array.from({ length: Math.ceil(l.redovi.length / NAJVISE_REDOVA) }, (_, i) => ({ ...l, naziv: i ? `${l.naziv} ${i + 1}` : l.naziv, redovi: l.redovi.slice(i * NAJVISE_REDOVA, (i + 1) * NAJVISE_REDOVA) })));
}

function* uJson(redovi: object[]): Generator<string> {
  yield "[\n";
  for (let i = 0; i < redovi.length; i += 1000) yield redovi.slice(i, i + 1000).map((r) => JSON.stringify(r)).join(",\n") + (i + 1000 < redovi.length ? ",\n" : "\n");
  yield "]\n";
}

export interface ZapisIzvoza {
  aldo: "izvoz";
  shema: number;
  klijent: { naziv: string; oib: string | null; vrsta: Tvrtka["vrsta"]; iskljuceni: Tvrtka["iskljuceni"] };
  redaka: Record<string, number>;
  salda: { naDan: string; konta: Record<string, number> }[];
}
type Klijent = Pick<Tvrtka, "naziv" | "oib" | "vrsta" | "iskljuceni">;

async function salda(k: Knjige): Promise<ZapisIzvoza["salda"]> {
  const zadnji = new Map<string, string>(), r: ZapisIzvoza["salda"] = [];
  for (const { datum } of await k.dnevnik(SVE)) if (datum > (zadnji.get(datum.slice(0, 4)) ?? "")) zadnji.set(datum.slice(0, 4), datum);
  for (const naDan of [...zadnji.values()].sort()) r.push({ naDan, konta: Object.fromEntries((await k.brutoBilanca({ od: naDan, do: naDan })).map((x) => [x.konto, x.saldo])) });
  return r;
}

const opis = (klijent: Klijent, excel: boolean, manjkaju: string[]) => `ALDO, IZVOZ PODATAKA

Klijent: ${klijent.naziv}
Vrsta: ${VRSTE_KLIJENATA[klijent.vrsta]}
${klijent.oib ? `OIB: ${klijent.oib}\n` : ""}Izvezeno: ${ispisiDatum(uZagrebu(new Date()))}
${excel ? "\npregled.xlsx    glavna knjiga, kontni plan, partneri, računi i popis dokumenata, za Excel i slične programe\n" : ""}
dokumenti/      izvorni dokumenti
tablice/        svi podaci klijenta za prijenos u drugi program, svaka tablica u svojoj datoteci JSON
aldo.json       podaci po kojima Aldo prepozna izvoz i provjeri ga pri vraćanju

U tablicama su iznosi u centima, datumi u obliku GGGG-MM-DD, a vremena u UTC-u.
Cijena u tablici artikl je u desettisućinkama eura. Razgovora s modelom nema u izvozu, jer su osobni.
Certifikata, lozinki i ključeva za povezane usluge također nema.

Klijent se iz ove datoteke može vratiti u Aldo: na ekranu "Svi klijenti" odaberite "Prenesi iz drugog programa".
Za kopiju svih klijenata i korisnika odjednom služi "Sigurnosna kopija".
${manjkaju.length ? `\nOvih dokumenata nema na disku, pa nisu izvezeni:\n${manjkaju.map((n) => `- ${n}`).join("\n")}\n` : ""}`.replaceAll("\n", "\r\n");

async function zapisiTablice(knjige: Knjige, klijent: Klijent, mapa: string): Promise<ZapisIzvoza> {
  mkdirSync(mapa, { mode: 0o700 });
  const zapis: ZapisIzvoza = { aldo: "izvoz", shema: datotekeSheme("tvrtka").length, klijent: { naziv: klijent.naziv, oib: klijent.oib, vrsta: klijent.vrsta, iskljuceni: klijent.iskljuceni }, redaka: {}, salda: await salda(knjige) };
  for await (const t of knjige.tablice()) if (t.redovi.length) {
    zapis.redaka[t.naziv] = t.redovi.length;
    const d = openSync(join(mapa, `${t.naziv}.json`), "wx", 0o600);
    try { for (const dio of uJson(t.redovi)) writeFileSync(d, dio); } finally { closeSync(d); }
  }
  return zapis;
}

export async function izvezi(knjige: Knjige, klijent: Klijent, put: string): Promise<{ velicina: number; manjkaju: string[] }> {
  const excel = `${put}.xlsx`, tablice = `${put}.tablice`, manjkaju: string[] = [];
  try {
    const zapis = await zapisiTablice(knjige, klijent, tablice), dokumenti = await knjige.dokumenti(), datoteke = naziviDatoteka(dokumenti);
    const velicina = await napraviZip(put, async (z) => {
      const l = await listovi(knjige, datoteke);
      if (l.length) {
        await napraviZip(excel, (x) => upisiXlsx(x, l));
        await z.dodajDatoteku("pregled.xlsx", excel);
      }
      for (const naziv of Object.keys(zapis.redaka)) await z.dodajDatoteku(`tablice/${naziv}.json`, join(tablice, `${naziv}.json`));
      await z.dodaj("aldo.json", [JSON.stringify(zapis)]);
      for (const d of dokumenti) {
        const x = await knjige.dokument(d.id).catch((e: NodeJS.ErrnoException) => { if (e.code === "ENOENT") return null; throw e; });
        if (x) await z.dodaj(`dokumenti/${datoteke.get(d.id)}`, [x.sadrzaj]);
        else manjkaju.push(d.naziv);
      }
      await z.dodaj("PROCITAJ-ME.txt", [opis(klijent, l.length > 0, manjkaju)]);
    });
    return { velicina, manjkaju };
  } finally {
    await rm(excel, { force: true });
    await rm(tablice, { recursive: true, force: true });
  }
}
