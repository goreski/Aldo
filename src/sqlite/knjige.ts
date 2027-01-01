import type { Dopuna, NovaDopuna } from "../dopune.ts";
import type { Izmjena } from "../izmjene.ts";
import { createHash, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  Artikl, Centi, Napojnica, OtvoreniPredujam, Dokument, PotpisaniDokument, StanjeObrade, VrstaDokumenta, GlavnaKnjiga, Knjige, KontoGlavneKnjige, Konto, NovaTemeljnica, NoviArtikl, NoviPaket, NoviPartner, NoviRacun, NoviStorno, Ispravak, IspravakIznosa, OdobreniPaket, OtvorenaStavka, StavkaBezRacuna, Paket, Partner,
  Proknjizeno, Racun, Razdoblje, RedBilance, RedDnevnika, RedKartice, RedKarticePartnera, PrijedlogModula, RedPaketa, RedRacuna, SadrzajRacuna, Smjer, Stanje, Temeljnica,
} from "../knjige.ts";
import { Prekrsaj } from "../knjige.ts";
import type { NovoKnjizenjeImovine, PodaciSredstva, RedObracuna, Sredstvo, StavkaNabave } from "../imovina.ts";
import { type Dio, type Izvod, kljucStavke, type Nalog, type NoviIzvod, type NoviNalog, type Raspored, type RedBlagajne, type RedIzvoda, type StavkaIzvoda } from "../izvodi.ts";
import type { KnjizenjeRacuna, RijesenaStavka } from "../prepoznavanje.ts";
import { type NoviPrijedlog, otisak, type PrijedlogTemeljnice } from "../paket.ts";
import type { Kretanje, NacrtRobe, NovoSkladiste, PripremljeniRobni, RedKarticeRobe, RedRobnog, Robni, Skladiste, SpremljeniNacrt, StanjeRobe } from "../roba.ts";
import type { DioRasporeda, FinancijskiPlan, NoviPlan, NoviRaspored, PostavkeProracuna, StavkaProracuna } from "../proracun.ts";
import type { PostavkeVanjske, VanjskaPlaca, VanjskiObracun } from "../vanjskePlace.ts";
import type { PozicijaKonta } from "../izvjestaji.ts";
import type { PoljePrijedloga, Ponuda } from "../prijedlozi.ts";
import type { UnosDohotka } from "../dohodak.ts";
import type { UnosPd } from "../pd.ts";
import type { UnosPod } from "../gfiPod.ts";
import type { RacunPotrosnje } from "../potrosnja.ts";
import type { IzvorKnjiga, NovoPreneseno, Preneseno } from "../preneseno.ts";
import type { DokumentRgfi, NovaPredaja, PredajaRgfi, UnosRgfi } from "../rgfi.ts";
import { ISPRAVA_ZAKLJUCKA } from "../zakljucak.ts";
import type { NoviPrimitak, Primitak } from "../primici.ts";
import type { Najam, ZapisNajma } from "../najam.ts";
import type { NovoUlaganje, OsobniPodaci, Ulaganje } from "../ulaganja.ts";
import type { IzvodBudzeta, PostavkeBudzeta, RacunBudzeta, StavkaBudzeta } from "../budzet.ts";
import type { NoviZapisArhiva, ZapisArhiva } from "../arhiv.ts";
import type { NovaImovina, UpisanaImovina } from "../netoImovina.ts";
import type { KadrovskiPodaci, NovaOdsutnost, Odsutnost, PotvrdeniMjesec, SatiDana } from "../kadrovska.ts";
import { jeRadnik, type NacrtPlace, type Osoba, type Placa, type PodaciOsobe, type PostavkePlaca, type Radnik, type RedPlace } from "../place.ts";
import type { Isplata, KontaIsplata, PodaciIsplate, RedProknjizeneIsplate } from "../isplate.ts";
import type { ObracunPuta, PodaciNaloga, PostavkePutnih, PutniNalog } from "../putni.ts";
import type { NovaPrijava, RacunZaPdv, RucniPodatak, RucnoKnjizenje, RucnoZaRazdoblje, UplataZaPdv, ZakljucenaPrijava } from "../pdv.ts";
import type { Obavljeno, Podsjetnik, PostavkeKalendara } from "../rokovi.ts";
import type { FiskalniZapis, NacinPlacanja, NaplataERacuna, PrimljeniERacun, StanjeSlanja, ZapisERacuna } from "../fiskal.ts";
import type { Postavke } from "../racuni.ts";
import type { PorukaRazgovora } from "../razgovor.ts";
import { type Baza, uTransakciji } from "./baza.ts";

const stavkeRacuna = (smjer: Smjer, stupci: string) =>
  `select ${stupci}, r.datum as red from (select datum, sadrzaj from racun where smjer = '${smjer}' and ispravlja is null order by datum desc limit 3000) r, json_each(r.sadrzaj, '$.stavke') s`;
const izStavke = (k: string) => `json_extract(s.value, '$.${k}')`;
const izPodataka = (tablica: string, k: string) => `select json_extract(podaci, '$.${k}') as vrijednost, null as opis, rowid as red from ${tablica}`;
const izNaloga = (k: string) => `select json_extract(nalog, '$.${k}') as vrijednost, null as opis, rowid as red from putni_nalog`;
const RANIJI_UNOSI: Record<PoljePrijedloga, string> = {
  "opis-temeljnice": "select opis as vrijednost, null as opis, datum as red from temeljnica where vrsta_isprave is null and storno_od is null and uvoz is null",
  "opis-izlaznog": stavkeRacuna("izlazni", `${izStavke("naziv")} as vrijednost, null as opis`),
  "opis-ulaznog": stavkeRacuna("ulazni", `${izStavke("opis")} as vrijednost, ${izStavke("konto")} as opis`),
  jedinica: `select jm as vrijednost, null as opis, '' as red from artikl union all ${stavkeRacuna("izlazni", `${izStavke("jm")} as vrijednost, null as opis`)}`,
  kpd: `select kpd as vrijednost, naziv as opis, '' as red from artikl union all ${stavkeRacuna("izlazni", `${izStavke("kpd")} as vrijednost, ${izStavke("naziv")} as opis`)}`,
  odredba: stavkeRacuna("izlazni", `${izStavke("razlog")} as vrijednost, null as opis`),
  mjesto: "select mjesto as vrijednost, postanski_broj as opis, rowid as red from partner where drzava = 'HR'",
  "osoba-naloga": "select osoba as vrijednost, null as opis, datum as red from nalog",
  "svrha-naloga": "select svrha as vrijednost, null as opis, datum as red from nalog",
  odrediste: izNaloga("odrediste"), "svrha-puta": izNaloga("svrha"), automobil: izNaloga("automobil"),
  relacija: "select json_extract(obracun, '$.automobil.relacija') as vrijednost, null as opis, rowid as red from putni_nalog",
  "trosak-puta": `select ${izStavke("opis")} as vrijednost, null as opis, p.rowid as red from putni_nalog p, json_each(p.obracun, '$.troskovi') s`,
  "radno-mjesto": izPodataka("radnik", "radnoMjesto"),
  opcina: "select json_extract(podaci, '$.opcina') as vrijednost, json_extract(podaci, '$.adresa') as opis, rowid as red from radnik",
  "opcina-rada": izPodataka("radnik", "opcinaRada"),
  obustava: `select ${izStavke("opis")} as vrijednost, null as opis, r.rowid as red from radnik r, json_each(r.podaci, '$.obustave') s`,
  drzavljanstvo: izPodataka("kadrovski_podaci", "drzavljanstvo"), obrazovanje: izPodataka("kadrovski_podaci", "obrazovanje"), "mjesto-rada": izPodataka("kadrovski_podaci", "mjestoRada"),
  uvjerenje: `select ${izStavke("naziv")} as vrijednost, null as opis, k.rowid as red from kadrovski_podaci k, json_each(k.podaci, '$.uvjerenja') s`,
  "naziv-imovine": izPodataka("sredstvo", "naziv"), "mjesto-imovine": izPodataka("sredstvo", "mjesto"),
};

export class SqliteKnjige implements Knjige {
  readonly #db: Baza;
  readonly #dokumenti: string;

  constructor(db: Baza, mapaDokumenata: string) {
    this.#db = db;
    this.#dokumenti = mapaDokumenata;
  }

  async dodajKonto(k: Konto): Promise<void> {
    await this.dodajKonta([k]);
  }

  async dodajKonta(k: Konto[]): Promise<void> {
    uTransakciji(this.#db, () => this.#upisiKonta(k));
  }

  #upisiKonta(k: Konto[]): void {
    const u = this.#db.prepare("insert into konto (broj, naziv) values (?, ?)");
    for (const x of k) u.run(x.broj, x.naziv);
  }

  async dodajPlan(konta: Konto[], skupine: Konto[], raspored: PozicijaKonta[]): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#upisiKonta(konta);
      const u = this.#db.prepare("insert into skupina_konta (broj, naziv) values (?, ?) on conflict do nothing");
      for (const x of skupine) u.run(x.broj, x.naziv);
      this.#upisiRaspored(raspored);
    });
  }

  async skupineKonta(): Promise<Konto[]> {
    return this.#db.prepare("select broj, naziv from skupina_konta order by broj").all() as any;
  }

  async konta(sPrometom?: Razdoblje): Promise<Konto[]> {
    if (sPrometom) return this.#db.prepare("select broj, naziv from konto k where exists (select 1 from stavka where konto = k.broj and datum between ? and ?) order by broj").all(sPrometom.od, sPrometom.do) as any;
    return this.#db.prepare("select broj, naziv from konto order by broj").all() as any;
  }

  async ranijiUnosi(polje: PoljePrijedloga): Promise<Ponuda[]> {
    return this.#db.prepare(`select vrijednost, opis from (select vrijednost, opis, red, row_number() over (partition by vrijednost order by red desc) as mjesto from (${RANIJI_UNOSI[polje]}) u where trim(vrijednost) <> '') z
      where mjesto = 1 order by red desc, vrijednost limit 300`).all()
      .map(({ vrijednost, opis }) => (opis ? { vrijednost, opis } : { vrijednost })) as any;
  }

  async dodajPartnera(p: NoviPartner): Promise<string> {
    return uTransakciji(this.#db, () => this.#partner({ ...p, id: randomUUID(), drzava: p.drzava ?? "HR" }));
  }

  #partner(p: Partner): string {
    this.#db.prepare(`insert into partner (id, naziv, oib, strani_porezni_broj, adresa, postanski_broj, mjesto, drzava, email, iban, rok_placanja, potrosac)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(p.id, ...poljaPartnera(p));
    return p.id;
  }

  async izmijeniPartnera(id: string, p: NoviPartner): Promise<void> {
    uTransakciji(this.#db, () => {
      const { changes } = this.#db.prepare(`update partner set naziv = ?, oib = ?, strani_porezni_broj = ?, adresa = ?, postanski_broj = ?, mjesto = ?,
        drzava = ?, email = ?, iban = ?, rok_placanja = ?, potrosac = ? where id = ?`).run(...poljaPartnera(p), id);
      if (!changes) throw new Prekrsaj("KN007", "Partner ne postoji");
    });
  }

  async partneri(): Promise<Partner[]> {
    return this.#db.prepare(`select id, naziv, oib, strani_porezni_broj as straniPorezniBroj, adresa, postanski_broj as postanskiBroj, mjesto, drzava, email, iban,
      rok_placanja as rokPlacanja, iif(potrosac, 1, null) as potrosac from partner order by naziv, id`).all().map((r) => bezPraznih({ ...r, potrosac: r.potrosac && true })) as any;
  }

  async postavke(): Promise<Postavke | null> {
    const r = this.#db.prepare("select podaci from postavke").get();
    return r ? JSON.parse(r.podaci as string) : null;
  }

  async spremiPostavke(p: Postavke): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into postavke values (1, ?) on conflict (jedna) do update set podaci = excluded.podaci").run(JSON.stringify(p));
    });
  }

  async artikli(): Promise<Artikl[]> {
    return this.#db.prepare("select * from artikl order by naziv, id").all().map(({ rowid: _, ...a }) => bezPraznih({ ...a, aktivan: a.aktivan === 1, zaliha: a.zaliha === 1, pnp: a.pnp === 1 })) as any;
  }

  async spremiArtikl(a: NoviArtikl, id: string = randomUUID()): Promise<string> {
    uTransakciji(this.#db, () => {
      this.#db.prepare(`insert into artikl (id, naziv, jm, cijena, pdv, kpd, konto, aktivan, zaliha, pnp, povratnih) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        on conflict (id) do update set naziv = excluded.naziv, jm = excluded.jm, cijena = excluded.cijena, pdv = excluded.pdv, kpd = excluded.kpd,
          konto = excluded.konto, aktivan = excluded.aktivan, zaliha = excluded.zaliha, pnp = excluded.pnp, povratnih = excluded.povratnih`)
        .run(id, a.naziv, a.jm, a.cijena, a.pdv, a.kpd ?? null, a.konto ?? null, a.aktivan ? 1 : 0, a.zaliha ? 1 : 0, a.pnp ? 1 : 0, a.povratnih || null);
    });
    return id;
  }

  async upisiRacun(r: NoviRacun): Promise<{ id: string; oznaka: string; prije: string[] }> {
    return uTransakciji(this.#db, () => this.#racun(r));
  }

  #racun(r: NoviRacun): { id: string; oznaka: string; prije: string[] } {
    const { predlozioId, odobrioId, paketId } = r, prije = (r.prije ?? []).map((x) => this.#racun({ ...x, predlozioId, odobrioId, paketId }));
    const sadrzaj = prije.length ? { ...r.sadrzaj, predujmovi: r.sadrzaj.predujmovi?.map((p, i) => ({ ...p, storno: prije[i]!.oznaka })) } : r.sadrzaj;
    let broj: number | null = null, oznaka = r.oznaka ?? "";
    if (r.smjer === "izlazni") {
      const godina = Number(r.datum.slice(0, 4)), prvi = this.#db.prepare("select podaci from postavke").get();
      const p = prvi ? (JSON.parse(prvi.podaci as string) as Postavke) : null;
      const zadnji = this.#db.prepare("select max(broj) as b from racun where godina = ? and prostor = ? and uredaj = ?").get(godina, r.prostor!, r.uredaj!)!.b as number | null;
      const pocetak = p?.prviBroj?.godina === godina && p.prostor === r.prostor && p.uredaj === r.uredaj ? p.prviBroj.broj : 1;
      broj = zadnji === null ? pocetak : zadnji + 1;
      oznaka = `${broj}-${r.prostor}-${r.uredaj}`;
    }
    const { veza, ...t } = r.temeljnica(oznaka);
    const temeljnica = this.#upisi({ ...t, predlozioId: r.predlozioId, odobrioId: r.odobrioId, paketId: r.paketId, dokumentId: r.dokumentId, izvor: r.izvor });
    const id = randomUUID();
    this.#db.prepare(
      `insert into racun (id, smjer, broj, prostor, uredaj, oznaka, veza, datum, datum_knjizenja, dospijece, partner_id, osnovica, pdv, ukupno, porezi, sadrzaj, ispravlja, temeljnica_id, datum_pdv, po_naplati, predujam, placeno_predujmom)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, r.smjer, broj, r.prostor ?? null, r.uredaj ?? null, oznaka, veza, r.datum, r.datumKnjizenja, r.dospijece, r.partnerId,
      r.osnovica, r.pdv, r.iznos, JSON.stringify(r.porezi), JSON.stringify(sadrzaj), r.ispravlja ?? null, temeljnica.id, r.datumPdv, r.poNaplati ? 1 : 0, r.predujam ? 1 : 0, r.placenoPredujmom ?? 0);
    if (r.fiskaliziraj && broj !== null) {
      const { kada } = this.#db.prepare("select kada from racun where id = ?").get(id) as { kada: string };
      this.#db.prepare("insert into racun_fiskalni (racun_id, podaci) values (?, ?)").run(id, JSON.stringify(r.fiskaliziraj({ broj, kada })));
    }
    if (r.eracun) this.#db.prepare("insert into racun_eracun (racun_id, okolina, operater_oib) values (?, ?, ?)").run(id, r.eracun.okolina, r.eracun.operaterOib);
    return { id, oznaka, prije: prije.map((x) => x.id) };
  }

  async otvoreniPredujmovi(): Promise<OtvoreniPredujam[]> {
    return this.#db.prepare(
      `select id, oznaka, datum, "partnerId", partner, opis, preostalo from (
         select r.id, r.oznaka, r.datum, r.partner_id as "partnerId", p.naziv as partner, json_extract(r.sadrzaj, '$.stavke') as opis, r.kada,
           r.ukupno + coalesce((select sum(i.ukupno) from racun i where i.ispravlja = r.id), 0) as preostalo
         from racun r join partner p on p.id = r.partner_id where r.predujam = 1 and r.ispravlja is null) x
       where preostalo <> 0 order by datum, kada`).all().map((r) => ({ ...r, opis: JSON.parse(r.opis as string)[0].naziv })) as any;
  }

  async upisiNapojnicu(racunId: string, n: { iznos: Centi; nacin: NacinPlacanja }, t: NovaTemeljnica | null): Promise<void> {
    uTransakciji(this.#db, () => {
      const temeljnicaId = t && this.#upisi(t).id;
      this.#db.prepare("insert into racun_napojnica (racun_id, redni, iznos, nacin, temeljnica_id) values (?, (select coalesce(max(redni), 0) + 1 from racun_napojnica where racun_id = ?), ?, ?, ?)").run(racunId, racunId, n.iznos, n.nacin, temeljnicaId);
    });
  }

  #napojnica(racunId: string): Napojnica | null {
    const n = this.#db.prepare("select iznos, nacin, poslano, greska, trajna from racun_napojnica where racun_id = ? order by redni desc limit 1").get(racunId);
    return n ? ({ ...n, trajna: n.trajna === 1 } as any) : null;
  }

  async zbrojNapojnica(): Promise<{ primljeno: Centi; neprijavljeno: Centi }> {
    return { ...this.#db.prepare(`select coalesce(sum(n.iznos), 0) as primljeno, coalesce(sum(case when n.poslano is null then n.iznos else 0 end), 0) as neprijavljeno
      from racun_napojnica n where n.redni = (select max(redni) from racun_napojnica where racun_id = n.racun_id)`).get() } as any;
  }

  async napojniceZaSlanje(): Promise<{ racunId: string }[]> {
    return this.#db.prepare(`select n.racun_id as racunId from racun_napojnica n join racun_fiskalni f on f.racun_id = n.racun_id join racun r on r.id = n.racun_id
      where n.poslano is null and n.trajna = 0 and f.jir is not null and n.redni = (select max(redni) from racun_napojnica where racun_id = n.racun_id) order by r.kada`).all().map((r) => ({ ...r })) as any;
  }

  async zabiljeziNapojnicu(racunId: string, i: { poslano: true } | { greska: string; trajna: boolean }): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare(`update racun_napojnica set poslano = ${"poslano" in i ? "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')" : "null"}, greska = ?, trajna = ?, pokusaja = pokusaja + 1
        where racun_id = ? and redni = (select max(redni) from racun_napojnica where racun_id = ?)`).run("greska" in i ? i.greska : null, "trajna" in i && i.trajna ? 1 : 0, racunId, racunId);
    });
  }

  async racuni(smjer: Smjer, r: Razdoblje): Promise<RedRacuna[]> {
    return this.#db.prepare(`${RACUN} where r.smjer = ? and r.datum_knjizenja between ? and ? order by r.datum_knjizenja desc, r.broj desc, r.kada desc`)
      .all(smjer, r.od, r.do).map(uRed) as any;
  }

  async racun(id: string): Promise<Racun | null> {
    const r = this.#db.prepare(`${RACUN} where r.id = ?`).get(id);
    if (!r) return null;
    const d = this.#db.prepare(`select r.porezi, r.sadrzaj, r.temeljnica_id as temeljnicaId, r.kada, k.ime as operater, t.dokument_id as dokumentId, d.naziv as dokument
      from racun r join temeljnica t on t.id = r.temeljnica_id join korisnik k on k.id = t.odobrio_id left join dokument d on d.id = t.dokument_id where r.id = ?`).get(id)!;
    const ispravci = this.#db.prepare("select id, oznaka, ukupno as iznos from racun where ispravlja = ? order by kada").all(id);
    return { ...uRed(r), ...d, porezi: JSON.parse(d.porezi as string), sadrzaj: JSON.parse(d.sadrzaj as string), ispravci, fiskalni: this.#fiskalni(id), eracun: this.#eracun(id), napojnica: this.#napojnica(id) } as any;
  }

  #fiskalni(id: string): FiskalniZapis | null {
    const f = this.#db.prepare("select podaci, jir, poslano, naknadno, pokusaja, greska, trajna from racun_fiskalni where racun_id = ?").get(id);
    if (!f) return null;
    const { podaci, trajna, naknadno, ...stanje } = f as any;
    return { ...JSON.parse(podaci), ...stanje, trajna: trajna === 1, naknadno: naknadno === null ? null : naknadno === 1 };
  }

  #eracun(id: string): ZapisERacuna | null {
    const e = this.#db.prepare("select okolina, operater_oib as operaterOib, posrednik, vanjski_id as vanjskiId, stanje, opis, trajna, pokusaja, poslano from racun_eracun where racun_id = ?").get(id);
    return e ? ({ ...e, trajna: e.trajna === 1 } as any) : null;
  }

  async otvoreniERacuni() {
    return this.#db.prepare(`select r.id, r.oznaka, r.kada, e.stanje, e.opis, e.trajna from racun_eracun e join racun r on r.id = e.racun_id
      where e.stanje in ('ceka', 'poslan', 'preuzet') order by r.kada, r.broj`).all().map((r) => ({ ...r, trajna: r.trajna === 1 })) as any;
  }

  async poslaniXml(racunId: string): Promise<string | null> {
    return (this.#db.prepare("select xml from racun_eracun where racun_id = ?").get(racunId)?.xml as string | null | undefined) ?? null;
  }

  async zabiljeziERacun(racunId: string, i: { posrednik: string; vanjskiId: string; xml: string } | { greska: string; trajna: boolean } | { stanje: Exclude<StanjeSlanja, "ceka">; opis?: string }): Promise<void> {
    uTransakciji(this.#db, () => {
      const sada = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
      if ("xml" in i) this.#db.prepare(`update racun_eracun set posrednik = ?, vanjski_id = ?, xml = ?, stanje = 'poslan', opis = null, trajna = 0, pokusaja = pokusaja + 1, poslano = ${sada} where racun_id = ?`).run(i.posrednik, i.vanjskiId, i.xml, racunId);
      else if ("greska" in i) this.#db.prepare("update racun_eracun set opis = ?, trajna = ?, pokusaja = pokusaja + 1 where racun_id = ? and stanje = 'ceka'").run(i.greska, i.trajna ? 1 : 0, racunId);
      else this.#db.prepare("update racun_eracun set stanje = ?, opis = ? where racun_id = ? and stanje <> 'ceka'").run(i.stanje, i.opis ?? null, racunId);
    });
  }

  async naplateZaPrijavu(doDatuma: string): Promise<NaplataERacuna[]> {
    return this.#db.prepare(
      `with naplata as (
         select r.id, r.oznaka, r.partner_id, s.datum, sum(s.potrazuje - s.duguje) as iznos
         from racun_eracun e join racun r on r.id = e.racun_id
         join stavka s on s.partner_id = r.partner_id and s.veza = r.veza and s.konto = (select konto from stavka where temeljnica_id = r.temeljnica_id and rb = 1)
         where e.stanje <> 'ceka' and r.ispravlja is null and s.datum <= ?
           and not exists (select 1 from racun x join temeljnica t on t.id = s.temeljnica_id where x.temeljnica_id in (t.id, t.storno_od))
         group by r.id, s.datum)
       select n.id as racunId, n.oznaka, p.naziv as partner, n.datum, n.iznos - coalesce((select sum(iznos) from racun_naplata where racun_id = n.id and datum = n.datum), 0) as iznos
       from naplata n join partner p on p.id = n.partner_id order by n.datum, n.oznaka`,
    ).all(doDatuma).filter((n) => (n.iznos as number) > 0) as any;
  }

  async zabiljeziNaplatu(racunId: string, datum: string, iznos: Centi, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => { this.#db.prepare("insert into racun_naplata (racun_id, datum, iznos, prijavio_id) values (?, ?, ?, ?)").run(racunId, datum, iznos, korisnikId); });
  }

  async primljeniERacuni(): Promise<PrimljeniERacun[]> {
    return this.#db.prepare(`select e.posrednik, e.okolina, e.vanjski_id as vanjskiId, e.dokument_id as dokumentId, d.naziv as dokument, e.kada, e.odbijen
      from eracun_primljen e join dokument d on d.id = e.dokument_id order by e.kada desc`).all() as any;
  }

  async dodajPrimljeni(e: Pick<PrimljeniERacun, "posrednik" | "okolina" | "vanjskiId" | "dokumentId">): Promise<void> {
    uTransakciji(this.#db, () => { this.#db.prepare("insert into eracun_primljen (posrednik, okolina, vanjski_id, dokument_id) values (?, ?, ?, ?) on conflict do nothing").run(e.posrednik, e.okolina, e.vanjskiId, e.dokumentId); });
  }

  async zabiljeziOdbijanje(e: Pick<PrimljeniERacun, "posrednik" | "okolina" | "vanjskiId">, razlog: string, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => { this.#db.prepare("update eracun_primljen set odbijen = ?, odbio_id = ? where posrednik = ? and okolina = ? and vanjski_id = ?").run(razlog, korisnikId, e.posrednik, e.okolina, e.vanjskiId); });
  }

  async bezJira() {
    return this.#db.prepare(`select r.id, r.oznaka, r.kada, f.greska, f.trajna from racun_fiskalni f join racun r on r.id = f.racun_id where f.jir is null order by r.kada, r.broj`)
      .all().map((r) => ({ ...r, trajna: r.trajna === 1 })) as any;
  }

  async zabiljeziSlanje(racunId: string, i: ({ jir: string } | { greska: string; trajna: boolean }) & { naknadno?: boolean }): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare(`update racun_fiskalni set jir = ?, greska = ?, trajna = ?, naknadno = ?, pokusaja = pokusaja + 1, poslano = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where racun_id = ?`)
        .run("jir" in i ? i.jir : null, "greska" in i ? i.greska : null, "trajna" in i && i.trajna ? 1 : 0, i.naknadno === undefined ? null : i.naknadno ? 1 : 0, racunId);
    });
  }

  async racuniZaPdv(r: Razdoblje): Promise<{ racuni: RacunZaPdv[]; uplate: UplataZaPdv[] }> {
    const racuni = this.#db.prepare(
      `select r.id, r.smjer, r.oznaka, r.veza, r.datum, r.datum_pdv as datumPdv, r.po_naplati as poNaplati, r.partner_id as partnerId, p.naziv as partner,
              coalesce(p.strani_porezni_broj, p.oib) as porezniBroj, p.drzava, r.ukupno as iznos, r.porezi,
              (select konto from stavka where temeljnica_id = r.temeljnica_id and rb = 1) as konto
       from racun r join partner p on p.id = r.partner_id
       where not exists (select 1 from temeljnica where storno_od = r.temeljnica_id)
         and (r.datum_pdv between $od and $do
           or r.po_naplati = 1 and (
             exists (select 1 from racun x where x.partner_id = r.partner_id and x.veza = r.veza and x.smjer = r.smjer and x.datum_pdv between $od and $do)
             or exists (select 1 from stavka s where s.partner_id = r.partner_id and s.veza = r.veza and s.datum between $od and $do)))
       order by r.datum, r.kada`,
    ).all({ $od: r.od, $do: r.do }).map((x) => ({ ...x, poNaplati: x.poNaplati === 1, porezi: JSON.parse(x.porezi as string) })) as unknown as (RacunZaPdv & { konto: string })[];
    const upit = this.#db.prepare(
      `select s.datum, s.potrazuje - s.duguje as iznos from stavka s
       where s.partner_id = $partner and s.veza = $veza and s.konto = $konto and s.datum <= $do
         and not (s.rb = 1 and exists (select 1 from racun r join temeljnica t on t.id = s.temeljnica_id where r.temeljnica_id in (t.id, t.storno_od)))`);
    const nizovi = new Map(racuni.filter((x) => x.poNaplati).map((x) => [`${x.smjer}/${x.partnerId}/${x.veza}`, x]));
    const uplate = [...nizovi.values()].flatMap(({ smjer, partnerId, veza, konto }) =>
      upit.all({ $partner: partnerId, $veza: veza, $konto: konto, $do: r.do }).map((u) => ({ smjer, partnerId, veza, datum: u.datum as string, iznos: (smjer === "izlazni" ? 1 : -1) * (u.iznos as number) })));
    return { racuni: racuni.map(({ konto: _, ...x }) => x), uplate };
  }

  async racuniPotrosnje(r: Razdoblje): Promise<RacunPotrosnje[]> {
    return this.#db.prepare(
      `select r.id, r.oznaka, r.datum_pdv as datum, r.prostor, r.sadrzaj from racun r
       where r.smjer = 'izlazni' and r.datum_pdv between ? and ? and r.sadrzaj like '%"pnp":true%'
         and not exists (select 1 from temeljnica where storno_od = r.temeljnica_id)
       order by r.datum_pdv, r.kada`,
    ).all(r.od, r.do).map(({ sadrzaj, ...x }) => {
      const { stavke, iznosi, izdavatelj, pnp } = JSON.parse(sadrzaj as string) as SadrzajRacuna;
      const osnovica = stavke.reduce((a, s, i) => a + ("pnp" in s && s.pnp ? iznosi[i]! : 0), 0);
      return { ...x, opcina: izdavatelj?.opcina ?? null, postotak: izdavatelj?.porezNaPotrosnju ?? 0, osnovica, porez: pnp?.iznos ?? 0 } as RacunPotrosnje;
    });
  }

  async rucnaKnjizenja(r: Razdoblje, konta: string[]): Promise<RucnoKnjizenje[]> {
    return this.#db.prepare(
      `select t.broj || '/' || t.godina as temeljnica, t.datum, t.opis, s.konto, sum(s.duguje - s.potrazuje) as iznos
       from stavka s join temeljnica t on t.id = s.temeljnica_id
       where s.konto in (select value from json_each(?)) and s.datum between ? and ?
         and not exists (select 1 from racun where temeljnica_id in (t.id, t.storno_od))
         and not exists (select 1 from pdv_prijava where temeljnica_id = t.id)
       group by t.id, s.konto having sum(s.duguje - s.potrazuje) <> 0 order by t.datum, t.broj`,
    ).all(JSON.stringify(konta), r.od, r.do) as any;
  }

  async pdvRucno(razdoblje: string): Promise<RucnoZaRazdoblje | null> {
    const r = this.#db.prepare("select r.podaci, k.ime as izmijenio, r.kada from pdv_rucno r join korisnik k on k.id = r.izmijenio_id where r.razdoblje = ?").get(razdoblje);
    return r ? ({ ...r, podaci: JSON.parse(r.podaci as string) } as any) : null;
  }

  async spremiPdvRucno(razdoblje: string, podaci: RucniPodatak[], korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare(`insert into pdv_rucno (razdoblje, podaci, izmijenio_id) values (?, ?, ?)
        on conflict (razdoblje) do update set podaci = excluded.podaci, izmijenio_id = excluded.izmijenio_id, kada = excluded.kada`).run(razdoblje, JSON.stringify(podaci), korisnikId);
    });
  }

  async pdvPrijave(razdoblje: string): Promise<ZakljucenaPrijava[]> {
    return this.#db.prepare(
      `select p.razdoblje, p.verzija, p.podaci, t.broj || '/' || t.godina as temeljnica, k.ime as odobrio, p.kada
       from pdv_prijava p join korisnik k on k.id = p.odobrio_id left join temeljnica t on t.id = p.temeljnica_id where p.razdoblje = ? order by p.verzija desc`,
    ).all(razdoblje).map((x) => ({ ...x, podaci: JSON.parse(x.podaci as string) })) as any;
  }

  async zakljuciPdvPrijavu(p: NovaPrijava): Promise<void> {
    uTransakciji(this.#db, () => {
      const t = p.stavke.length
        ? this.#upisi({ datum: p.datumKnjizenja, opis: p.opis, isprava: `PDV ${p.oznaka}${p.verzija > 1 ? `/${p.verzija}` : ""}`, vrstaIsprave: "pdv", stavke: p.stavke, predlozioId: p.odobrioId, odobrioId: p.odobrioId })
        : null;
      this.#db.prepare("insert into pdv_prijava (id, razdoblje, verzija, od, do, podaci, temeljnica_id, odobrio_id) values (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(randomUUID(), p.oznaka, p.verzija, p.od, p.do, JSON.stringify(p.podaci), t?.id ?? null, p.odobrioId);
    });
  }

  async spremiIzvod(i: Omit<NoviIzvod, "stavke"> & { konto: string; dokumentId?: string; stavke: StavkaIzvoda[] }, korisnikId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      if (this.#db.prepare("select 1 from izvod where iban = ? and broj = ? and godina = ?").get(i.iban, i.broj, Number(i.do.slice(0, 4)))) throw new Prekrsaj("KN008", `Izvod ${i.broj} već je dodan`);
      const id = randomUUID();
      this.#db.prepare("insert into izvod (id, konto, iban, broj, od, do, pocetno, zavrsno, dokument_id, dodao_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, i.konto, i.iban, i.broj, i.od, i.do, i.pocetno, i.zavrsno, i.dokumentId ?? null, korisnikId);
      const u = this.#db.prepare("insert into izvod_stavka (izvod_id, rb, iznos, podaci, raspored) values (?, ?, ?, ?, ?)");
      for (const { rb, iznos, raspored, ...podaci } of i.stavke) u.run(id, rb, iznos, JSON.stringify(podaci), raspored && JSON.stringify(raspored));
      return id;
    });
  }

  async izvodi(): Promise<RedIzvoda[]> {
    return this.#db.prepare(`${IZVOD} order by i.do desc, i.kada desc`).all().map((i) => ({ ...i, gotov: i.gotov === 1 })) as any;
  }

  async izvod(id: string): Promise<Izvod | null> {
    const i = this.#db.prepare(`${IZVOD} where i.id = ?`).get(id);
    if (!i) return null;
    const temeljnice = this.#db.prepare(`select t.id, t.broj || '/' || t.godina as oznaka, t.datum from izvod_temeljnica x join temeljnica t on t.id = x.temeljnica_id
      where x.izvod_id = ? and not exists (select 1 from temeljnica where storno_od = t.id) order by t.datum, t.broj`).all(id);
    return { ...i, gotov: i.gotov === 1, stavke: this.#stavkeIzvoda(id), temeljnice } as any;
  }

  #stavkeIzvoda(id: string): StavkaIzvoda[] {
    return this.#db.prepare("select rb, iznos, podaci, raspored from izvod_stavka where izvod_id = ? order by rb").all(id)
      .map((s) => ({ ...JSON.parse(s.podaci as string), rb: s.rb, iznos: s.iznos, raspored: s.raspored ? JSON.parse(s.raspored as string) : null }));
  }

  async obrisiIzvod(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from izvod where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Izvod ne postoji");
    });
  }

  async spremiRaspored(id: string, r: Map<number, Raspored | null>): Promise<void> {
    uTransakciji(this.#db, () => {
      const u = this.#db.prepare("update izvod_stavka set raspored = ? where izvod_id = ? and rb = ?");
      for (const [rb, x] of r) if (!u.run(x && JSON.stringify(x), id, rb).changes) throw new Prekrsaj("KN007", `Na izvodu nema stavke ${rb}`);
    });
  }

  async neproknjizeniDijelovi(): Promise<Dio[]> {
    return this.#db.prepare("select s.raspored from izvod_stavka s join izvod i on i.id = s.izvod_id where i.proknjizeno is null and s.raspored is not null").all()
      .flatMap((s) => (JSON.parse(s.raspored as string) as Raspored).dijelovi);
  }

  async ranijiRaspored(): Promise<Map<string, Dio>> {
    const m = new Map<string, Dio>();
    for (const s of this.#db.prepare(`select s.iznos, s.podaci, s.raspored from izvod_stavka s join izvod i on i.id = s.izvod_id
      where i.proknjizeno is not null and s.raspored is not null order by i.do desc, s.rb desc limit 5000`).iterate()) {
      const { dijelovi } = JSON.parse(s.raspored as string) as Raspored, k = kljucStavke({ ...JSON.parse(s.podaci as string), iznos: s.iznos });
      if (!m.has(k) && dijelovi.length === 1 && !dijelovi[0]!.veza) m.set(k, dijelovi[0]!);
    }
    return m;
  }

  async knjizenjaRacuna(konto: string, r: Razdoblje): Promise<KnjizenjeRacuna[]> {
    return this.#db.prepare(`select t.id, t.broj || '/' || t.godina as oznaka, t.datum, json_group_array(s.duguje - s.potrazuje) as iznosi
      from stavka s join temeljnica t on t.id = s.temeljnica_id
      where s.konto = ? and s.datum between ? and ? and t.storno_od is null and not exists (select 1 from temeljnica where storno_od = t.id)
      group by t.id order by t.datum, t.godina, t.broj`).all(konto, r.od, r.do).map((t) => ({ ...t, iznosi: JSON.parse(t.iznosi as string) })) as any;
  }

  async rijeseneStavke(konto: string, r: Razdoblje, osimIzvoda = ""): Promise<RijesenaStavka[]> {
    return this.#db.prepare(`select i.id, i.od, i.do, i.pocetno, i.zavrsno, s.iznos, s.podaci, t.id as temeljnicaId, t.broj || '/' || t.godina as oznaka
      from izvod i join izvod_stavka s on s.izvod_id = i.id
      join temeljnica t on t.id = coalesce(json_extract(s.raspored, '$.temeljnica.id'), (select x.temeljnica_id from izvod_temeljnica x join temeljnica y on y.id = x.temeljnica_id
        where i.proknjizeno is not null and x.izvod_id = i.id and y.datum = json_extract(s.podaci, '$.datum') and not exists (select 1 from temeljnica where storno_od = y.id)))
      where i.konto = ? and i.do >= ? and i.od <= ? and i.id <> ? and not exists (select 1 from temeljnica where storno_od = t.id)
      order by i.do, i.kada, s.rb`).all(konto, r.od, r.do, osimIzvoda)
      .map(({ iznos, podaci, temeljnicaId, oznaka, ...izvod }) => ({ ...JSON.parse(podaci as string), iznos, izvod, temeljnica: { id: temeljnicaId, oznaka } }));
  }

  async proknjiziIzvod(id: string, osobaId: string, t: NovaTemeljnica[]): Promise<void> {
    uTransakciji(this.#db, () => {
      if (this.#db.prepare("select proknjizeno from izvod where id = ?").get(id)?.proknjizeno !== null) throw new Prekrsaj("KN009", "Izvod je već proknjižen ili ne postoji. Osvježite prikaz");
      const u = this.#db.prepare("insert into izvod_temeljnica (temeljnica_id, izvod_id) values (?, ?)");
      for (const x of t) u.run(this.#upisi(x).id, id);
      this.#db.prepare("update izvod set proknjizio_id = ?, proknjizeno = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = ?").run(osobaId, id);
    });
  }

  async ponistiIzvod(id: string, osobaId: string, razlog: string, datum?: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("update izvod set proknjizio_id = null, proknjizeno = null where id = ? and proknjizeno is not null").run(id).changes) throw new Prekrsaj("KN009", "Izvod nije proknjižen. Osvježite prikaz");
      for (const t of this.#db.prepare(`select t.id, t.datum from izvod_temeljnica x join temeljnica t on t.id = x.temeljnica_id
        where x.izvod_id = ? and not exists (select 1 from temeljnica where storno_od = t.id) order by t.broj`).all(id))
        this.#storno({ temeljnicaId: t.id as string, datum: datum ?? (t.datum as string), razlog, odobrioId: osobaId });
      this.#db.prepare("update izvod_stavka set raspored = null where izvod_id = ? and json_extract(raspored, '$.temeljnica.id') in (select storno_od from temeljnica where storno_od is not null)").run(id);
    });
  }

  async upisiNalog(n: Omit<NoviNalog, "dijelovi"> & { konto: string; iznos: Centi }, osobaId: string, temeljnica: (broj: number) => NovaTemeljnica): Promise<{ id: string; broj: number }> {
    return uTransakciji(this.#db, () => {
      const broj = this.#db.prepare("select coalesce(max(broj), 0) + 1 as b from nalog where konto = ? and vrsta = ? and godina = ?").get(n.konto, n.vrsta, Number(n.datum.slice(0, 4)))!.b as number, id = randomUUID();
      const t = this.#upisi({ ...temeljnica(broj), odobrioId: osobaId });
      this.#db.prepare("insert into nalog (id, vrsta, konto, broj, datum, osoba, svrha, iznos, temeljnica_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, n.vrsta, n.konto, broj, n.datum, n.osoba, n.svrha, n.iznos, t.id);
      return { id, broj };
    });
  }

  async nalog(id: string): Promise<(Nalog & { temeljnicaId: string }) | null> {
    const n = this.#db.prepare(`${NALOG} where n.id = ?`).get(id);
    return n ? ({ ...n, storniran: n.storniran === 1 } as any) : null;
  }

  async blagajna(r: Razdoblje, konto: string): Promise<Omit<RedBlagajne, "saldo">[]> {
    const nalozi = new Map(this.#db.prepare(`${NALOG} where n.konto = ? and n.datum between ? and ?`).all(konto, r.od, r.do).map(({ temeljnicaId, ...n }) => [temeljnicaId, { ...n, storniran: n.storniran === 1 }]));
    return this.#db.prepare(
      `select t.id, t.datum, t.broj || '/' || t.godina as temeljnica, t.opis, sum(s.duguje) as uplata, sum(s.potrazuje) as isplata
       from stavka s join temeljnica t on t.id = s.temeljnica_id where s.konto = ? and s.datum between ? and ? group by t.id order by t.datum, t.broj`,
    ).all(konto, r.od, r.do).map(({ id, ...x }) => ({ ...x, nalog: nalozi.get(id!) ?? null })) as any;
  }

  async sredstva(): Promise<Sredstvo[]> {
    const knjizenja = new Map<string, object[]>();
    for (const { sredstvo_id, podaci, ...k } of this.#db.prepare(`select v.sredstvo_id, v.podaci, v.vrsta, t.datum, t.broj || '/' || t.godina as temeljnica, v.od, v.do, v.iznos, v.nepriznato
      from imovina_vrijedi v join temeljnica t on t.id = v.temeljnica_id order by v.do, v.vrsta`).iterate()) {
      const id = sredstvo_id as string;
      knjizenja.set(id, [...(knjizenja.get(id) ?? []), { ...k, ...JSON.parse(podaci as string) }]);
    }
    return this.#db.prepare("select s.id, s.inventarni_broj, s.podaci, s.potvrdio_id is not null as potvrdeno, k.ime as predlozio from sredstvo s join korisnik k on k.id = s.predlozio_id order by s.inventarni_broj").all()
      .map((s) => ({ ...JSON.parse(s.podaci as string), id: s.id, inventarniBroj: s.inventarni_broj, potvrdeno: s.potvrdeno === 1, predlozio: s.predlozio, knjizenja: knjizenja.get(s.id as string) ?? [] }));
  }

  async spremiSredstva(sredstva: (PodaciSredstva & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]> {
    return uTransakciji(this.#db, () => sredstva.map(({ id, inventarniBroj, ...podaci }) => {
      if (this.#db.prepare("select 1 from sredstvo where inventarni_broj = ? and id is not ?").get(inventarniBroj, id ?? null)) throw new Prekrsaj("KN008", `Inventarni broj ${inventarniBroj} već postoji`);
      if (!id) {
        const novi = randomUUID();
        this.#db.prepare("insert into sredstvo (id, inventarni_broj, podaci, predlozio_id, potvrdio_id) values (?, ?, ?, ?, ?)").run(novi, inventarniBroj, JSON.stringify(podaci), predlozioId, potvrdioId ?? null);
        return novi;
      }
      const s = this.#db.prepare("select potvrdio_id from sredstvo where id = ?").get(id);
      if (!s) throw new Prekrsaj("KN007", "Sredstvo ne postoji");
      if (s.potvrdio_id && !potvrdioId) throw new Prekrsaj("KN003", `Sredstvo ${inventarniBroj} već je potvrđeno, pa ga mijenja osoba`);
      this.#db.prepare("update sredstvo set inventarni_broj = ?, podaci = ?, potvrdio_id = coalesce(potvrdio_id, ?) where id = ?").run(inventarniBroj, JSON.stringify(podaci), potvrdioId ?? null, id);
      return id;
    }));
  }

  async potvrdiSredstva(id: string[], osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const u = this.#db.prepare("update sredstvo set potvrdio_id = ? where id = ? and potvrdio_id is null");
      for (const x of id) if (!u.run(osobaId, x).changes) throw new Prekrsaj("KN009", "Sredstvo je već potvrđeno ili ne postoji. Osvježite prikaz");
    });
  }

  async obrisiSredstvo(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (this.#db.prepare("select 1 from imovina_stavka where sredstvo_id = ?").get(id)) throw new Prekrsaj("KN003", "Sredstvo ima knjiženja, pa se ne može obrisati");
      if (!this.#db.prepare("delete from sredstvo where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Sredstvo ne postoji");
    });
  }

  async proknjiziImovinu(k: NovoKnjizenjeImovine): Promise<void> {
    uTransakciji(this.#db, () => {
      const t = this.#upisi(k.temeljnica), id = randomUUID();
      this.#db.prepare("insert into imovina_knjizenje (id, vrsta, mjesec, podaci, temeljnica_id) values (?, ?, ?, ?, ?)").run(id, k.vrsta, k.mjesec, JSON.stringify({ razlog: k.razlog, napomena: k.napomena }), t.id);
      const u = this.#db.prepare("insert into imovina_stavka (knjizenje_id, sredstvo_id, od, do, iznos, nepriznato) values (?, ?, ?, ?, ?, ?)");
      for (const s of k.stavke) u.run(id, s.sredstvoId, s.od, s.do, s.iznos, s.nepriznato);
    });
  }

  async knjizenjaImovine(): Promise<RedObracuna[]> {
    return this.#db.prepare(`select k.vrsta, k.mjesec, t.datum, t.broj || '/' || t.godina as temeljnica, count(*) as sredstava, sum(s.iznos) as iznos, sum(s.nepriznato) as nepriznato,
        exists (select 1 from temeljnica where storno_od = t.id) as storniran
      from imovina_knjizenje k join imovina_stavka s on s.knjizenje_id = k.id join temeljnica t on t.id = k.temeljnica_id group by k.id, t.id order by k.mjesec desc, t.broj desc`).all()
      .map((r) => ({ ...r, storniran: r.storniran === 1 })) as any;
  }

  async stavkeNabave(): Promise<StavkaNabave[]> {
    return this.#db.prepare(`select r.id as racunId, r.oznaka, r.datum, p.naziv as partner, cast(s.key as integer) + 1 as rb, s.value as stavka
      from racun r join partner p on p.id = r.partner_id, json_each(r.sadrzaj, '$.stavke') s
      where r.smjer = 'ulazni' and r.ispravlja is null and json_extract(s.value, '$.konto') like '0%' and not exists (select 1 from temeljnica where storno_od = r.temeljnica_id)
      order by r.datum desc, r.oznaka, cast(s.key as integer)`).all().map((r) => ({ ...r, stavka: JSON.parse(r.stavka as string) })) as any;
  }

  async osobe(): Promise<Osoba[]> {
    return this.#db.prepare("select r.id, r.sifra, r.podaci, r.potvrdio_id is not null as potvrden, k.ime as predlozio from radnik r join korisnik k on k.id = r.predlozio_id order by r.sifra").all()
      .map(({ podaci, potvrden, ...r }) => ({ ...r, ...JSON.parse(podaci as string), potvrden: potvrden === 1 })) as any;
  }

  async radnici(): Promise<Radnik[]> {
    return (await this.osobe()).filter(jeRadnik) as Radnik[];
  }

  async spremiRadnike(radnici: (PodaciOsobe & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]> {
    return uTransakciji(this.#db, () => radnici.map(({ id, sifra, ...podaci }) => {
      if (this.#db.prepare("select 1 from radnik where sifra = ? and id is not ?").get(sifra, id ?? null)) throw new Prekrsaj("KN008", `Radnik ${sifra} već postoji`);
      if (!id) {
        const novi = randomUUID();
        this.#db.prepare("insert into radnik (id, sifra, podaci, predlozio_id, potvrdio_id) values (?, ?, ?, ?, ?)").run(novi, sifra, JSON.stringify(podaci), predlozioId, potvrdioId ?? null);
        return novi;
      }
      const r = this.#db.prepare("select potvrdio_id from radnik where id = ?").get(id);
      if (!r) throw new Prekrsaj("KN007", "Radnik ne postoji");
      if (r.potvrdio_id && !potvrdioId) throw new Prekrsaj("KN003", `Radnik ${sifra} već je potvrđen, pa ga mijenja osoba`);
      if (!podaci.zaposlenOd && (this.#uObracunu(id) || this.#uEvidenciji(id) || this.#imaPutne(id))) throw new Prekrsaj("KN003", "Osoba ima plaće, evidencije ili putne naloge, pa ostaje zaposlena. Upišite joj dan prestanka rada");
      this.#db.prepare("update radnik set sifra = ?, podaci = ?, potvrdio_id = coalesce(potvrdio_id, ?) where id = ?").run(sifra, JSON.stringify(podaci), potvrdioId ?? null, id);
      return id;
    }));
  }

  async potvrdiRadnike(id: string[], osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const u = this.#db.prepare("update radnik set potvrdio_id = ? where id = ? and potvrdio_id is null");
      for (const x of id) if (!u.run(osobaId, x).changes) throw new Prekrsaj("KN009", "Radnik je već potvrđen ili ne postoji. Osvježite prikaz");
    });
  }

  #uObracunu = (id: string) => !!this.#db.prepare("select 1 from placa p, json_each(p.ulaz) u where json_extract(u.value, '$.radnikId') = ?").get(id);
  #uEvidenciji = (id: string) => !!this.#db.prepare("select 1 from odsutnost where radnik_id = ?1 union all select 1 from radni_dan where radnik_id = ?1 union all select 1 from radni_mjesec where radnik_id = ?1").get(id);
  #uIsplati = (id: string) => !!this.#db.prepare("select 1 from isplata i, json_each(i.podaci, '$.redovi') r where json_extract(r.value, '$.radnikId') = ?").get(id);
  #imaPutne = (id: string) => !!this.#db.prepare("select 1 from putni_nalog where radnik_id = ?").get(id);

  async obrisiRadnika(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (this.#uObracunu(id)) throw new Prekrsaj("KN003", "Radnik je u obračunu plaće, pa se ne može obrisati. Upišite mu dan prestanka rada");
      if (this.#uIsplati(id)) throw new Prekrsaj("KN003", "Osoba je primatelj isplate, pa se ne može obrisati");
      if (this.#uEvidenciji(id)) throw new Prekrsaj("KN003", "Radnik ima odsutnosti ili radno vrijeme u evidenciji, pa se ne može obrisati. Upišite mu dan prestanka rada");
      if (this.#imaPutne(id)) throw new Prekrsaj("KN003", "Radnik ima putne naloge, pa se ne može obrisati. Upišite mu dan prestanka rada");
      if (!this.#db.prepare("delete from radnik where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Osoba ne postoji");
    });
  }

  async kadrovski(): Promise<{ radnikId: string; podaci: KadrovskiPodaci }[]> {
    return this.#db.prepare("select radnik_id as radnikId, podaci from kadrovski_podaci").all().map((r) => ({ ...r, podaci: JSON.parse(r.podaci as string) })) as any;
  }

  async spremiKadrovske(radnikId: string, p: KadrovskiPodaci): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into kadrovski_podaci values (?, ?) on conflict (radnik_id) do update set podaci = excluded.podaci").run(radnikId, JSON.stringify(p));
    });
  }

  async odsutnosti(): Promise<Odsutnost[]> {
    return this.#db.prepare(`select o.id, o.radnik_id as radnikId, o.vrsta, o.od, o.do, o.napomena, o.potvrdio_id is not null as potvrdena, k.ime as predlozio
      from odsutnost o join korisnik k on k.id = o.predlozio_id order by o.od desc, o.id`).all().map((r) => ({ ...r, napomena: r.napomena ?? undefined, potvrdena: r.potvrdena === 1 })) as any;
  }

  async dodajOdsutnosti(o: NovaOdsutnost[], predlozioId: string, potvrdioId?: string): Promise<string[]> {
    return uTransakciji(this.#db, () => {
      const u = this.#db.prepare("insert into odsutnost (id, radnik_id, vrsta, od, do, napomena, predlozio_id, potvrdio_id) values (?, ?, ?, ?, ?, ?, ?, ?)");
      return o.map((x) => {
        const id = randomUUID();
        u.run(id, x.radnikId, x.vrsta, x.od, x.do, x.napomena ?? null, predlozioId, potvrdioId ?? null);
        return id;
      });
    });
  }

  async potvrdiOdsutnosti(id: string[], osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const u = this.#db.prepare("update odsutnost set potvrdio_id = ? where id = ? and potvrdio_id is null");
      for (const x of id) if (!u.run(osobaId, x).changes) throw new Prekrsaj("KN009", "Odsutnost je već potvrđena ili ne postoji. Osvježite prikaz");
    });
  }

  async obrisiOdsutnost(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from odsutnost where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Odsutnost ne postoji");
    });
  }

  async upisaniDani(mjesec: string): Promise<(SatiDana & { radnikId: string })[]> {
    return this.#db.prepare("select radnik_id as radnikId, dan, podaci from radni_dan where dan between ? and ? order by dan").all(`${mjesec}-01`, `${mjesec}-31`)
      .map(({ podaci, ...r }) => ({ ...r, ...JSON.parse(podaci as string) })) as any;
  }

  async upisiDane(d: (SatiDana & { radnikId: string })[], korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const brisi = this.#db.prepare("delete from radni_dan where radnik_id = ? and dan = ?"), upisi = this.#db.prepare("insert into radni_dan values (?, ?, ?, ?)");
      for (const { radnikId, dan, ...podaci } of d) {
        brisi.run(radnikId, dan);
        upisi.run(radnikId, dan, JSON.stringify(podaci), korisnikId);
      }
    });
  }

  async obrisiDan(radnikId: string, dan: string): Promise<void> {
    uTransakciji(this.#db, () => void this.#db.prepare("delete from radni_dan where radnik_id = ? and dan = ?").run(radnikId, dan));
  }

  async prekovremeniPrije(mjesec: string): Promise<Record<string, number>> {
    return Object.fromEntries(this.#db.prepare("select radnik_id as r, sum(cast(json_extract(podaci, '$.prekovremeni') as real)) as s from radni_dan where dan >= ? and dan < ? group by radnik_id").all(`${mjesec.slice(0, 4)}-01-01`, `${mjesec}-01`).map((x) => [x.r, x.s])) as any;
  }

  async radniMjeseci(mjesec: string): Promise<PotvrdeniMjesec[]> {
    return this.#db.prepare("select m.radnik_id as radnikId, m.dani, m.kada, k.ime as potvrdio from radni_mjesec m join korisnik k on k.id = m.potvrdio_id where m.mjesec = ?").all(mjesec).map((r) => ({ ...r, dani: JSON.parse(r.dani as string) })) as any;
  }

  async potvrdiRadniMjesec(mjesec: string, r: Pick<PotvrdeniMjesec, "radnikId" | "dani">[], osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const u = this.#db.prepare("insert into radni_mjesec (radnik_id, mjesec, dani, potvrdio_id) values (?, ?, ?, ?)");
      for (const x of r) u.run(x.radnikId, mjesec, JSON.stringify(x.dani), osobaId);
    });
  }

  async otvoriRadniMjesec(radnikId: string, mjesec: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from radni_mjesec where radnik_id = ? and mjesec = ?").run(radnikId, mjesec).changes) throw new Prekrsaj("KN007", "Evidencija za taj mjesec nije potvrđena");
    });
  }

  async postavkePlaca(): Promise<PostavkePlaca | null> {
    const r = this.#db.prepare("select podaci from place_postavke").get();
    return r ? JSON.parse(r.podaci as string) : null;
  }

  async spremiPostavkePlaca(p: PostavkePlaca): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into place_postavke values (1, ?) on conflict (id) do update set podaci = excluded.podaci").run(JSON.stringify(p));
    });
  }

  async place(): Promise<Placa[]> {
    return this.#db.prepare(`select p.id, p.mjesec, p.datum_isplate as datumIsplate, p.ulaz, k.ime as predlozio, k.vrsta = 'agent' as odAgenta, p.redovi, t.broj || '/' || t.godina as temeljnica,
        exists (select 1 from temeljnica where storno_od = t.id) as storniran
      from placa p join korisnik k on k.id = p.predlozio_id left join temeljnica t on t.id = p.temeljnica_id order by p.mjesec desc, p.temeljnica_id is not null, t.godina desc, t.broj desc`).all()
      .map((r) => ({ ...r, ulaz: JSON.parse(r.ulaz as string), redovi: r.redovi && JSON.parse(r.redovi as string), odAgenta: r.odAgenta === 1, storniran: r.storniran === 1 })) as any;
  }

  async spremiPlacu(n: NacrtPlace, korisnikId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      const p = this.#db.prepare("select p.id, k.vrsta from placa p join korisnik k on k.id = p.predlozio_id where p.mjesec = ? and p.temeljnica_id is null").get(n.mjesec);
      const vrsta = this.#db.prepare("select vrsta from korisnik where id = ?").get(korisnikId)?.vrsta;
      if (p?.vrsta === "osoba" && vrsta === "agent") throw new Prekrsaj("KN003", "Obračun za taj mjesec uređuje osoba, pa ga agent ne može zamijeniti");
      if (p) {
        this.#db.prepare("update placa set datum_isplate = ?, ulaz = ?, predlozio_id = ? where id = ?").run(n.datumIsplate, JSON.stringify(n.radnici), korisnikId, p.id!);
        return p.id as string;
      }
      const id = randomUUID();
      this.#db.prepare("insert into placa (id, mjesec, datum_isplate, ulaz, predlozio_id) values (?, ?, ?, ?, ?)").run(id, n.mjesec, n.datumIsplate, JSON.stringify(n.radnici), korisnikId);
      return id;
    });
  }

  async obrisiPlacu(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from placa where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Obračun ne postoji");
    });
  }

  async proknjiziPlacu(id: string, ulaz: string, redovi: RedPlace[], t: NovaTemeljnica): Promise<void> {
    uTransakciji(this.#db, () => {
      const upisana = this.#upisi(t);
      if (!this.#db.prepare("update placa set redovi = ?, temeljnica_id = ? where id = ? and ulaz = ?").run(JSON.stringify(redovi), upisana.id, id, ulaz).changes)
        throw new Prekrsaj("KN009", "Obračun se u međuvremenu promijenio. Osvježite prikaz");
    });
  }

  async vanjskePlace(): Promise<VanjskaPlaca[]> {
    return this.#db.prepare(`select p.id, p.izvor, p.mjesec, p.vrsta, p.obracun, t.id as temeljnicaId, t.broj || '/' || t.godina as temeljnica, exists (select 1 from temeljnica where storno_od = t.id) as storniran
      from vanjska_placa p join temeljnica t on t.id = p.temeljnica_id order by p.mjesec desc, t.godina desc, t.broj desc`).all()
      .map((r) => ({ ...r, obracun: JSON.parse(r.obracun as string), storniran: r.storniran === 1 })) as any;
  }

  async postavkeVanjskePlace(izvor: string): Promise<PostavkeVanjske | null> {
    const r = this.#db.prepare("select podaci from vanjska_placa_postavke where izvor = ?").get(izvor);
    return r ? JSON.parse(r.podaci as string) : null;
  }

  async proknjiziVanjskuPlacu(p: Pick<VanjskaPlaca, "izvor" | "mjesec" | "vrsta"> & { obracun: VanjskiObracun }, postavke: PostavkeVanjske, t: NovaTemeljnica): Promise<{ id: string; temeljnicaId: string }> {
    return uTransakciji(this.#db, () => {
      const id = randomUUID(), { id: temeljnicaId } = this.#upisi(t);
      this.#db.prepare("insert into vanjska_placa (id, izvor, mjesec, vrsta, obracun, temeljnica_id) values (?, ?, ?, ?, ?, ?)").run(id, p.izvor, p.mjesec, p.vrsta, JSON.stringify(p.obracun), temeljnicaId);
      const prije = this.#db.prepare("select podaci from vanjska_placa_postavke where izvor = ?").get(p.izvor), elementi = { ...(prije ? JSON.parse(prije.podaci as string).elementi : {}), ...postavke.elementi };
      this.#db.prepare("insert into vanjska_placa_postavke values (?, ?) on conflict (izvor) do update set podaci = excluded.podaci").run(p.izvor, JSON.stringify({ konta: postavke.konta, elementi }));
      return { id, temeljnicaId };
    });
  }

  async postavkePutnih(): Promise<PostavkePutnih | null> {
    const r = this.#db.prepare("select podaci from putni_postavke").get();
    return r ? JSON.parse(r.podaci as string) : null;
  }

  async spremiPostavkePutnih(p: PostavkePutnih): Promise<void> {
    uTransakciji(this.#db, () => void this.#db.prepare("insert into putni_postavke values (1, ?) on conflict (id) do update set podaci = excluded.podaci").run(JSON.stringify(p)));
  }

  async putni(): Promise<PutniNalog[]> {
    return this.#db.prepare(`select n.id, n.broj || '/' || n.godina as oznaka, n.verzija, n.radnik_id as radnikId, n.nalog, n.obracun, k.ime as predlozio, k.vrsta = 'agent' as odAgenta, o.id is not null and o.vrsta = 'agent' as obracunOdAgenta,
        i.ime as izdao, iif(s.id is null, n.proknjizeno, null) as proknjizeno, iif(s.id is null, t.broj || '/' || t.godina, null) as temeljnica, n.ponisten
      from putni_nalog n join korisnik k on k.id = n.predlozio_id left join korisnik o on o.id = n.obracunao_id left join korisnik i on i.id = n.izdao_id
        left join temeljnica t on t.id = n.temeljnica_id left join temeljnica s on s.storno_od = n.temeljnica_id
      order by n.broj is not null, n.godina desc, n.broj desc, n.rowid desc`).all()
      .map((r) => ({ ...r, nalog: JSON.parse(r.nalog as string), obracun: r.obracun && JSON.parse(r.obracun as string), proknjizeno: r.proknjizeno && JSON.parse(r.proknjizeno as string), odAgenta: r.odAgenta === 1, obracunOdAgenta: r.obracunOdAgenta === 1 })) as any;
  }

  #smijeMijenjati(id: string, stupac: "predlozio_id" | "obracunao_id", korisnikId: string): void {
    const r = this.#db.prepare(`select o.vrsta, (select vrsta from korisnik where id = ?) as moja from putni_nalog n left join korisnik o on o.id = n.${stupac} where n.id = ?`).get(korisnikId, id);
    if (!r) throw new Prekrsaj("KN007", "Putni nalog ne postoji");
    if (r.vrsta === "osoba" && r.moja === "agent") throw new Prekrsaj("KN003", "Taj putni nalog uređuje osoba, pa ga agent ne može zamijeniti");
  }

  async spremiPutni({ id, radnikId, nalog }: { id?: string; radnikId: string; nalog: PodaciNaloga }, korisnikId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      if (id) {
        this.#smijeMijenjati(id, "predlozio_id", korisnikId);
        this.#db.prepare("update putni_nalog set radnik_id = ?, nalog = ?, predlozio_id = ?, verzija = verzija + 1 where id = ?").run(radnikId, JSON.stringify(nalog), korisnikId, id);
        return id;
      }
      const novi = randomUUID();
      this.#db.prepare("insert into putni_nalog (id, radnik_id, nalog, predlozio_id) values (?, ?, ?, ?)").run(novi, radnikId, JSON.stringify(nalog), korisnikId);
      return novi;
    });
  }

  async spremiObracunPuta(id: string, o: ObracunPuta, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#smijeMijenjati(id, "obracunao_id", korisnikId);
      this.#db.prepare("update putni_nalog set obracun = ?, obracunao_id = ?, proknjizeno = null, temeljnica_id = null, verzija = verzija + 1 where id = ?").run(JSON.stringify(o), korisnikId, id);
    });
  }

  async izdajPutni(id: string, verzija: number, osobaId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      const n = this.#db.prepare("select cast(substr(json_extract(nalog, '$.datum'), 1, 4) as integer) as godina from putni_nalog where id = ? and verzija = ? and broj is null").get(id, verzija);
      if (!n) throw new Prekrsaj("KN009", "Putni nalog se u međuvremenu promijenio. Osvježite prikaz");
      const broj = this.#db.prepare("select coalesce(max(broj), 0) + 1 as b from putni_nalog where godina = ?").get(n.godina!)!.b as number;
      this.#db.prepare("update putni_nalog set godina = ?, broj = ?, izdao_id = ?, verzija = verzija + 1 where id = ?").run(n.godina!, broj, osobaId, id);
      return `${broj}/${n.godina}`;
    });
  }

  async ponistiPutni(id: string, razlog: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("update putni_nalog set ponisten = ?, verzija = verzija + 1 where id = ?").run(razlog, id).changes) throw new Prekrsaj("KN007", "Putni nalog ne postoji");
    });
  }

  async obrisiPutni(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from putni_nalog where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Putni nalog ne postoji");
    });
  }

  async proknjiziPutni(id: string, verzija: number, p: NonNullable<PutniNalog["proknjizeno"]>, t: NovaTemeljnica): Promise<void> {
    uTransakciji(this.#db, () => {
      const upisana = this.#upisi(t);
      if (!this.#db.prepare("update putni_nalog set proknjizeno = ?, temeljnica_id = ?, verzija = verzija + 1 where id = ? and verzija = ?").run(JSON.stringify(p), upisana.id, id, verzija).changes)
        throw new Prekrsaj("KN009", "Obračun se u međuvremenu promijenio. Osvježite prikaz");
    });
  }

  async postavkeIsplata(): Promise<KontaIsplata | null> {
    const r = this.#db.prepare("select podaci from isplate_postavke").get();
    return r ? JSON.parse(r.podaci as string) : null;
  }

  async spremiPostavkeIsplata(k: KontaIsplata): Promise<void> {
    uTransakciji(this.#db, () => void this.#db.prepare("insert into isplate_postavke values (1, ?) on conflict (id) do update set podaci = excluded.podaci").run(JSON.stringify(k)));
  }

  async isplate(): Promise<Isplata[]> {
    return this.#db.prepare(`select i.id, i.verzija, i.podaci, k.ime as predlozio, k.vrsta = 'agent' as odAgenta, i.proknjizeno, t.broj || '/' || t.godina as temeljnica, exists (select 1 from temeljnica where storno_od = i.temeljnica_id) as storniran
      from isplata i join korisnik k on k.id = i.predlozio_id left join temeljnica t on t.id = i.temeljnica_id order by i.temeljnica_id is not null, json_extract(i.podaci, '$.datumIsplate') desc, i.rowid desc`).all()
      .map((r) => ({ ...r, podaci: JSON.parse(r.podaci as string), proknjizeno: r.proknjizeno && JSON.parse(r.proknjizeno as string), odAgenta: r.odAgenta === 1, storniran: r.storniran === 1 })) as any;
  }

  async spremiIsplatu({ id, podaci }: { id?: string; podaci: PodaciIsplate }, korisnikId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      if (!id) {
        const nova = randomUUID();
        this.#db.prepare("insert into isplata (id, podaci, predlozio_id) values (?, ?, ?)").run(nova, JSON.stringify(podaci), korisnikId);
        return nova;
      }
      const i = this.#db.prepare("select k.vrsta, (select vrsta from korisnik where id = ?) as moja from isplata i join korisnik k on k.id = i.predlozio_id where i.id = ?").get(korisnikId, id);
      if (!i) throw new Prekrsaj("KN007", "Isplata ne postoji");
      if (i.vrsta === "osoba" && i.moja === "agent") throw new Prekrsaj("KN003", "Tu isplatu uređuje osoba, pa je agent ne može zamijeniti");
      this.#db.prepare("update isplata set podaci = ?, predlozio_id = ?, verzija = verzija + 1 where id = ?").run(JSON.stringify(podaci), korisnikId, id);
      return id;
    });
  }

  async obrisiIsplatu(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from isplata where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Isplata ne postoji");
    });
  }

  async proknjiziIsplatu(id: string, verzija: number, redovi: RedProknjizeneIsplate[], t: NovaTemeljnica): Promise<void> {
    uTransakciji(this.#db, () => {
      const upisana = this.#upisi(t);
      if (!this.#db.prepare("update isplata set proknjizeno = ?, temeljnica_id = ?, verzija = verzija + 1 where id = ? and verzija = ?").run(JSON.stringify(redovi), upisana.id, id, verzija).changes)
        throw new Prekrsaj("KN009", "Isplata se u međuvremenu promijenila. Osvježite prikaz");
    });
  }

  async skladista(): Promise<Skladiste[]> {
    return this.#db.prepare(`select id, naziv, konto, konto_nabave as kontoNabave, konto_troska as kontoTroska, konto_manjka as kontoManjka, konto_viska as kontoViska from skladiste order by naziv`).all() as any;
  }

  async spremiSkladiste(s: NovoSkladiste, id: string = randomUUID()): Promise<string> {
    uTransakciji(this.#db, () => {
      this.#db.prepare(`insert into skladiste (id, naziv, konto, konto_nabave, konto_troska, konto_manjka, konto_viska) values (?, ?, ?, ?, ?, ?, ?)
        on conflict (id) do update set naziv = excluded.naziv, konto = excluded.konto, konto_nabave = excluded.konto_nabave, konto_troska = excluded.konto_troska, konto_manjka = excluded.konto_manjka, konto_viska = excluded.konto_viska`)
        .run(id, s.naziv, s.konto, s.kontoNabave, s.kontoTroska, s.kontoManjka, s.kontoViska);
    });
    return id;
  }

  async zalihe(naDan: string): Promise<StanjeRobe[]> {
    return this.#db.prepare(`select v.skladiste_id as skladisteId, v.artikl_id as artiklId, sum(v.kolicina) as kolicina, sum(v.vrijednost) as vrijednost, max(v.datum) as zadnji
      from roba_vrijedi v join artikl a on a.id = v.artikl_id where v.datum <= ? group by v.skladiste_id, v.artikl_id, a.id having sum(v.kolicina) <> 0 order by a.naziv, a.id`).all(naDan) as any;
  }

  async karticaRobe(artiklId: string, skladisteId?: string): Promise<RedKarticeRobe[]> {
    const redovi = this.#db.prepare(`select dokument_id as dokumentId, vrsta, broj || '/' || godina as oznaka, datum, skladiste_id as skladisteId, artikl_id as artiklId, kolicina, vrijednost
      from roba_vrijedi where artikl_id = ? and (cast(? as text) is null or skladiste_id = ?) order by redni, rb`).all(artiklId, skladisteId ?? null, skladisteId ?? null) as unknown as Omit<RedKarticeRobe, "stanjeKolicine" | "vrijednostStanja">[];
    let stanjeKolicine = 0, vrijednostStanja = 0;
    return redovi.map((r) => ({ ...r, stanjeKolicine: (stanjeKolicine += r.kolicina), vrijednostStanja: (vrijednostStanja += r.vrijednost) }));
  }

  async zadnjiRobni(): Promise<number> {
    return this.#zadnjiRobni();
  }
  #zadnjiRobni = () => this.#db.prepare("select coalesce((select max(redni) from roba_dokument), 0) + (select count(*) from roba_ponisteno) as n").get()!.n as number;

  async upisiRobni(d: PripremljeniRobni, osobaId: string): Promise<{ id: string; oznaka: string }> {
    return uTransakciji(this.#db, () => {
      if (this.#zadnjiRobni() !== d.zadnji) throw new Prekrsaj("KN009", "Stanje skladišta se u međuvremenu promijenilo. Pokušajte ponovno");
      const godina = Number(d.datum.slice(0, 4)), id = randomUUID();
      const broj = (this.#db.prepare("select coalesce(max(broj), 0) + 1 as b from roba_dokument where vrsta = ? and godina = ?").get(d.vrsta, godina)!.b as number), oznaka = `${broj}/${godina}`;
      const t = d.temeljnica && this.#upisi({ ...d.temeljnica(oznaka), predlozioId: osobaId, odobrioId: osobaId });
      const podaci = { zavisni: d.zavisni, zavisniRacunId: d.zavisniRacunId, konto: d.konto, opis: d.opis, brojano: d.vrsta === "inventura" ? d.stavke.map((s) => ({ artiklId: s.artiklId, kolicina: s.kolicina })) : undefined };
      this.#db.prepare("insert into roba_dokument (id, vrsta, datum, broj, skladiste_id, u_skladiste_id, racun_id, podaci, temeljnica_id, operater_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, d.vrsta, d.datum, broj, d.skladisteId, d.uSkladisteId ?? null, d.racunId ?? null, JSON.stringify(podaci), t?.id ?? null, osobaId);
      const s = this.#db.prepare("insert into roba_stavka (dokument_id, rb, skladiste_id, artikl_id, kolicina, vrijednost) values (?, ?, ?, ?, ?, ?)");
      d.kretanja.forEach((k, i) => s.run(id, i + 1, k.skladisteId, k.artiklId, k.kolicina, k.vrijednost));
      return { id, oznaka };
    });
  }

  async ponistiRobni(id: string, osobaId: string, datum: string, razlog: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const d = this.#db.prepare("select temeljnica_id, datum from roba_dokument where id = ?").get(id);
      if (!d) throw new Prekrsaj("KN007", "Dokument ne postoji");
      if (d.temeljnica_id) this.#storno({ temeljnicaId: d.temeljnica_id as string, datum, razlog, odobrioId: osobaId });
      else if (this.#db.prepare("select 1 from zakljucenje where do_datuma >= ?").get(d.datum!)) throw new Prekrsaj("KN001", "Razdoblje je zaključeno");
      else this.#db.prepare("insert into roba_ponisteno (dokument_id) values (?)").run(id);
    });
  }

  async robniDokumenti(r: Razdoblje): Promise<RedRobnog[]> {
    return this.#db.prepare(`${ROBNI} where d.datum between ? and ? order by d.datum desc, d.redni desc`).all(r.od, r.do).map((d) => ({ ...d, ponisten: d.ponisten === 1 })) as any;
  }

  async robni(id: string): Promise<Robni | null> {
    const d = this.#db.prepare(`${ROBNI} where d.id = ?`).get(id);
    if (!d) return null;
    const o = this.#db.prepare("select d.podaci, d.kada, k.ime as operater from roba_dokument d join korisnik k on k.id = d.operater_id where d.id = ?").get(id)!;
    const stavke = this.#db.prepare("select skladiste_id as skladisteId, artikl_id as artiklId, kolicina, vrijednost from roba_stavka where dokument_id = ? order by rb").all(id) as unknown as Kretanje[];
    return { ...d, ponisten: d.ponisten === 1, ...o, podaci: JSON.parse(o.podaci as string), stavke } as any;
  }

  async stavkeZaRobu(kontaNabave: string[]): Promise<any[]> {
    return this.#db.prepare(`with tudi_trosak as (
        select racun_id, json_extract(podaci, '$.zavisniRacunId') as zavisni_racun, cast(json_extract(podaci, '$.zavisni') as integer) as zavisni from roba_dokument
        where json_extract(podaci, '$.zavisniRacunId') is not null and not exists (select 1 from roba_ponisteno where dokument_id = id))
      select r.id as racunId, r.smjer, r.oznaka, r.datum, p.naziv as partner, s.value as stavka,
        coalesce((select sum(v.vrijednost) from roba_vrijedi v where v.racun_id = r.id), 0)
          + coalesce((select sum(iif(zavisni_racun = r.id, zavisni, 0) - iif(racun_id = r.id, zavisni, 0)) from tudi_trosak where r.id in (zavisni_racun, racun_id)), 0) as zaprimljeno,
        exists (select 1 from roba_dokument d where d.racun_id = r.id and not exists (select 1 from roba_ponisteno where dokument_id = d.id)) as imaDokument
      from racun r join partner p on p.id = r.partner_id, json_each(r.sadrzaj, '$.stavke') s
      where not exists (select 1 from temeljnica where storno_od = r.temeljnica_id)
        and case r.smjer when 'ulazni' then json_extract(s.value, '$.konto') in (select value from json_each(?)) else json_extract(s.value, '$.artiklId') is not null end
      order by r.datum, r.kada, cast(s.key as integer)`).all(JSON.stringify(kontaNabave)).map((r) => ({ ...r, stavka: JSON.parse(r.stavka as string), imaDokument: r.imaDokument === 1 }));
  }

  async spremiRobniNacrt(n: NacrtRobe, korisnikId: string): Promise<string> {
    const id = randomUUID();
    uTransakciji(this.#db, () => { this.#db.prepare("insert into roba_nacrt (id, podaci, predlozio_id) values (?, ?, ?)").run(id, JSON.stringify(n), korisnikId); });
    return id;
  }

  async robniNacrti(): Promise<SpremljeniNacrt[]> {
    return this.#db.prepare("select n.id, n.podaci, k.ime as predlozio from roba_nacrt n join korisnik k on k.id = n.predlozio_id order by n.kada, n.rowid").all().map(({ podaci, ...n }) => ({ ...JSON.parse(podaci as string), ...n })) as any;
  }

  async obrisiRobniNacrt(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from roba_nacrt where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Prijedlog ne postoji");
    });
  }

  async ulaganja(): Promise<Ulaganje[]> {
    return this.#db.prepare(`select u.id, u.datum, u.vrsta, u.podaci, u.referenca, k.ime as predlozio, u.potvrdio_id is not null as potvrdeno
      from ulaganje u join korisnik k on k.id = u.predlozio_id order by u.datum, u.rowid`).all()
      .map(({ podaci, potvrdeno, referenca, ...u }) => ({ ...JSON.parse(podaci as string), ...u, referenca: referenca ?? undefined, potvrdeno: potvrdeno === 1 })) as any;
  }

  async spremiUlaganja(u: (NovoUlaganje & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]> {
    return uTransakciji(this.#db, () => u.map(({ id, datum, vrsta, referenca, ...podaci }) => {
      if (referenca && this.#db.prepare("select 1 from ulaganje where referenca = ? and id is not ?").get(referenca, id ?? null)) throw new Prekrsaj("KN008", `Posao ${referenca} već je upisan`);
      if (id) {
        const r = this.#db.prepare("update ulaganje set datum = ?, vrsta = ?, podaci = ?, referenca = ?, potvrdio_id = ? where id = ?").run(datum, vrsta, JSON.stringify(podaci), referenca ?? null, potvrdioId ?? null, id);
        if (!r.changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
        return id;
      }
      const nov = randomUUID();
      this.#db.prepare("insert into ulaganje (id, datum, vrsta, podaci, referenca, predlozio_id, potvrdio_id) values (?, ?, ?, ?, ?, ?, ?)").run(nov, datum, vrsta, JSON.stringify(podaci), referenca ?? null, predlozioId, potvrdioId ?? null);
      return nov;
    }));
  }

  async potvrdiUlaganja(id: string[], osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const s = this.#db.prepare("update ulaganje set potvrdio_id = ? where id = ? and potvrdio_id is null");
      for (const i of id) s.run(osobaId, i);
    });
  }

  async obrisiUlaganje(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from ulaganje where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
    });
  }

  async primiciKapitala(): Promise<Primitak[]> {
    return this.#db.prepare(`select p.id, p.datum, p.vrsta, p.podaci, p.referenca, p.prijavljeno, k.ime as predlozio, p.potvrdio_id is not null as potvrdeno
      from primitak_kapitala p join korisnik k on k.id = p.predlozio_id order by p.datum, p.rowid`).all()
      .map(({ podaci, potvrdeno, referenca, ...p }) => ({ ...JSON.parse(podaci as string), ...p, referenca: referenca ?? undefined, potvrdeno: potvrdeno === 1 })) as any;
  }

  async spremiPrimitkeKapitala(p: (NoviPrimitak & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]> {
    return uTransakciji(this.#db, () => p.map(({ id, datum, vrsta, referenca, ...podaci }) => {
      if (referenca && this.#db.prepare("select 1 from primitak_kapitala where referenca = ? and id is not ?").get(referenca, id ?? null)) throw new Prekrsaj("KN008", `Primitak ${referenca} već je upisan`);
      if (id) {
        if (!this.#db.prepare("update primitak_kapitala set datum = ?, vrsta = ?, podaci = ?, referenca = ?, potvrdio_id = ? where id = ?").run(datum, vrsta, JSON.stringify(podaci), referenca ?? null, potvrdioId ?? null, id).changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
        return id;
      }
      const nov = randomUUID();
      this.#db.prepare("insert into primitak_kapitala (id, datum, vrsta, podaci, referenca, predlozio_id, potvrdio_id) values (?, ?, ?, ?, ?, ?, ?)").run(nov, datum, vrsta, JSON.stringify(podaci), referenca ?? null, predlozioId, potvrdioId ?? null);
      return nov;
    }));
  }

  async potvrdiPrimitkeKapitala(id: string[], osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const s = this.#db.prepare("update primitak_kapitala set potvrdio_id = ? where id = ? and potvrdio_id is null");
      for (const i of id) s.run(osobaId, i);
    });
  }

  async obrisiPrimitakKapitala(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from primitak_kapitala where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
    });
  }

  async oznaciPrijavljeno(id: string[], dan: string | null): Promise<void> {
    uTransakciji(this.#db, () => {
      const s = this.#db.prepare("update primitak_kapitala set prijavljeno = ? where id = ? and prijavljeno is not ?");
      for (const i of id) s.run(dan, i, dan);
    });
  }

  async najam(): Promise<Najam> {
    const svi = this.#db.prepare("select n.id, n.vrsta, n.podaci, k.ime as predlozio, n.potvrdio_id is not null as potvrdeno from najam n join korisnik k on k.id = n.predlozio_id order by n.rowid").all();
    const uzmi = (vrsta: ZapisNajma["vrsta"]) => svi.filter((x) => x.vrsta === vrsta).map((x) => ({ ...JSON.parse(x.podaci as string), id: x.id, predlozio: x.predlozio, potvrdeno: x.potvrdeno === 1 })) as any[];
    const po = (polje: string) => (a: any, b: any) => a[polje].localeCompare(b[polje], "hr");
    return { nekretnine: uzmi("nekretnina").sort(po("naziv")), ugovori: uzmi("ugovor").sort(po("od")), primici: uzmi("primitak").sort(po("datum")) };
  }

  async spremiNajam(z: ZapisNajma[], predlozioId: string, potvrdioId?: string): Promise<string[]> {
    return uTransakciji(this.#db, () => z.map(({ id, vrsta, podaci }) => {
      const za = vrsta === "nekretnina" ? null : vrsta === "ugovor" ? podaci.nekretninaId : podaci.zaId, referenca = (vrsta === "primitak" && podaci.referenca) || null;
      if (referenca && this.#db.prepare("select 1 from najam where referenca = ? and id is not ?").get(referenca, id ?? null)) throw new Prekrsaj("KN008", `Uplata ${referenca} već je upisana`);
      if (id) {
        if (!this.#db.prepare("update najam set za_id = ?, podaci = ?, referenca = ?, potvrdio_id = ? where id = ? and vrsta = ?").run(za, JSON.stringify(podaci), referenca, potvrdioId ?? null, id, vrsta).changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
        return id;
      }
      const nov = randomUUID();
      this.#db.prepare("insert into najam (id, vrsta, za_id, podaci, referenca, predlozio_id, potvrdio_id) values (?, ?, ?, ?, ?, ?, ?)").run(nov, vrsta, za, JSON.stringify(podaci), referenca, predlozioId, potvrdioId ?? null);
      return nov;
    }));
  }

  async potvrdiNajam(id: string[], osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const s = this.#db.prepare("update najam set potvrdio_id = ? where id = ? and vrsta = ? and potvrdio_id is null");
      for (const vrsta of ["nekretnina", "ugovor", "primitak"]) for (const i of id) s.run(osobaId, i, vrsta);
    });
  }

  async obrisiNajam(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from najam where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
    });
  }

  async osobniPodaci(): Promise<OsobniPodaci | null> {
    const r = this.#db.prepare("select podaci from osobni_podaci").get();
    return r ? JSON.parse(r.podaci as string) : null;
  }

  async spremiOsobnePodatke(o: OsobniPodaci): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into osobni_podaci values (1, ?) on conflict (jedna) do update set podaci = excluded.podaci").run(JSON.stringify(o));
    });
  }

  async racuniBudzeta(): Promise<RacunBudzeta[]> {
    return this.#db.prepare("select id, naziv, iban from budzet_racun order by rowid").all().map((r) => ({ ...r })) as any;
  }

  async spremiRacunBudzeta({ id, naziv, iban }: Omit<RacunBudzeta, "id"> & { id?: string }): Promise<string> {
    return uTransakciji(this.#db, () => {
      if (iban && this.#db.prepare("select 1 from budzet_racun where iban = ? and id is not ?").get(iban, id ?? null)) throw new Prekrsaj("KN008", `Račun ${iban} već postoji`);
      if (id) {
        if (!this.#db.prepare("update budzet_racun set naziv = ?, iban = ? where id = ?").run(naziv, iban, id).changes) throw new Prekrsaj("KN007", "Račun ne postoji");
        return id;
      }
      const nov = randomUUID();
      this.#db.prepare("insert into budzet_racun values (?, ?, ?)").run(nov, naziv, iban);
      return nov;
    });
  }

  async izvodiBudzeta(): Promise<IzvodBudzeta[]> {
    return this.#db.prepare(`select id, racun_id as racunId, od, do, pocetno, zavrsno, dokument_id as dokumentId, (select count(*) from budzet_stavka s where s.izvod_id = i.id) as stavaka
      from budzet_izvod i order by do desc, rowid desc`).all().map((i) => ({ ...i })) as any;
  }

  async spremiIzvodBudzeta(i: Omit<IzvodBudzeta, "id" | "stavaka" | "dokumentId"> & { dokumentId?: string }, stavke: Omit<StavkaBudzeta, "id" | "racunId" | "izvodId">[], korisnikId: string): Promise<string> {
    const id = randomUUID();
    return uTransakciji(this.#db, () => {
      this.#db.prepare("insert into budzet_izvod (id, racun_id, od, do, pocetno, zavrsno, dokument_id, dodao_id) values (?, ?, ?, ?, ?, ?, ?, ?)").run(id, i.racunId, i.od, i.do, i.pocetno, i.zavrsno, i.dokumentId ?? null, korisnikId);
      for (const s of stavke) this.#stavkaBudzeta({ ...s, racunId: i.racunId }, id);
      return id;
    });
  }

  #stavkaBudzeta({ racunId, datum, iznos, kategorija, izvor, partner, iban, poziv, opis, referenca }: Omit<StavkaBudzeta, "id" | "izvodId">, izvodId: string | null): string {
    const id = randomUUID();
    this.#db.prepare("insert into budzet_stavka (id, racun_id, izvod_id, datum, iznos, podaci, kategorija, izvor) values (?, ?, ?, ?, ?, ?, ?, ?)").run(id, racunId, izvodId, datum, iznos, JSON.stringify({ partner, iban, poziv, opis, referenca }), kategorija, izvor);
    return id;
  }

  async obrisiIzvodBudzeta(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from budzet_izvod where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Izvod ne postoji");
      this.#obrisiPrazneRacune();
    });
  }

  #obrisiPrazneRacune(): void {
    this.#db.prepare("delete from budzet_racun where id not in (select racun_id from budzet_izvod union select racun_id from budzet_stavka)").run();
  }

  async stavkeBudzeta(): Promise<StavkaBudzeta[]> {
    return this.#db.prepare("select id, racun_id as racunId, izvod_id as izvodId, datum, iznos, podaci, kategorija, izvor from budzet_stavka order by datum desc, rowid desc").all().map(({ podaci, ...s }) => ({ ...s, ...JSON.parse(podaci as string) })) as any;
  }

  async dodajStavkuBudzeta(s: Omit<StavkaBudzeta, "id" | "izvodId">): Promise<string> {
    return uTransakciji(this.#db, () => this.#stavkaBudzeta(s, null));
  }

  async obrisiStavkuBudzeta(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const s = this.#db.prepare("select izvod_id from budzet_stavka where id = ?").get(id);
      if (!s) throw new Prekrsaj("KN007", "Stavka ne postoji");
      if (s.izvod_id) throw new Prekrsaj("KN009", "Stavka je s izvoda. Ako ne ulazi u troškove, stavite je u prijenose");
      this.#db.prepare("delete from budzet_stavka where id = ?").run(id);
      this.#obrisiPrazneRacune();
    });
  }

  async rasporediBudzet(r: Pick<StavkaBudzeta, "id" | "kategorija" | "izvor">[]): Promise<void> {
    uTransakciji(this.#db, () => {
      const s = this.#db.prepare("update budzet_stavka set kategorija = ?, izvor = ? where id = ?");
      for (const x of r) s.run(x.kategorija, x.izvor, x.id);
    });
  }

  async postavkeBudzeta(): Promise<PostavkeBudzeta | null> {
    const r = this.#db.prepare("select podaci from budzet_postavke").get();
    return r ? JSON.parse(r.podaci as string) : null;
  }

  async spremiPostavkeBudzeta(p: PostavkeBudzeta): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into budzet_postavke values (1, ?) on conflict (jedna) do update set podaci = excluded.podaci").run(JSON.stringify(p));
      this.#db.prepare("update budzet_stavka set kategorija = null, izvor = null where kategorija not in (select value from json_each(?))").run(JSON.stringify(p.kategorije.map((k) => k.id)));
    });
  }

  async arhiv(): Promise<ZapisArhiva[]> {
    const dokumenti = this.#db.prepare("select d.id, d.naziv from arhiv_dokument a join dokument d on d.id = a.dokument_id where a.zapis_id = ? order by a.rb");
    return this.#db.prepare("select z.id, z.podaci, z.kada, k.ime as spremio from arhiv_zapis z join korisnik k on k.id = z.spremio_id order by z.kada desc, z.rowid desc").all()
      .map(({ podaci, ...z }) => ({ ...JSON.parse(podaci as string), ...z, dokumenti: dokumenti.all(z.id as string).map((d) => ({ ...d })) })) as any;
  }

  async spremiUArhiv({ id, dokumenti, ...podaci }: NoviZapisArhiva & { id?: string; dokumenti: string[] }, korisnikId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      const oznaka = this.#spremiZapis("arhiv_zapis", id, podaci, korisnikId);
      this.#db.prepare("delete from arhiv_dokument where zapis_id = ?").run(oznaka);
      for (const [rb, d] of [...new Set(dokumenti)].entries()) {
        if (!this.#db.prepare("select 1 from dokument where id = ?").get(d)) throw new Prekrsaj("KN007", "Dokument ne postoji");
        this.#db.prepare("insert into arhiv_dokument values (?, ?, ?)").run(oznaka, rb, d);
        this.#db.prepare("update dokument set stanje = 'spremljen', biljeska = null, trazi_konto = 0 where id = ? and stanje <> 'spremljen'").run(d);
      }
      return oznaka;
    });
  }

  #spremiZapis(tablica: "arhiv_zapis" | "imovina_osobe", id: string | undefined, podaci: object, korisnikId: string): string {
    if (id) {
      if (!this.#db.prepare(`update ${tablica} set podaci = ?, spremio_id = ? where id = ?`).run(JSON.stringify(podaci), korisnikId, id).changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
      return id;
    }
    const nov = randomUUID();
    this.#db.prepare(`insert into ${tablica} (id, podaci, spremio_id) values (?, ?, ?)`).run(nov, JSON.stringify(podaci), korisnikId);
    return nov;
  }

  #obrisiZapis(tablica: "arhiv_zapis" | "imovina_osobe", id: string): void {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare(`delete from ${tablica} where id = ?`).run(id).changes) throw new Prekrsaj("KN007", "Zapis ne postoji");
    });
  }

  async obrisiIzArhiva(id: string): Promise<void> { this.#obrisiZapis("arhiv_zapis", id); }

  async imovinaOsobe(): Promise<UpisanaImovina[]> {
    return this.#db.prepare("select i.id, i.podaci, k.ime as spremio from imovina_osobe i join korisnik k on k.id = i.spremio_id order by i.rowid").all().map(({ podaci, ...i }) => ({ ...JSON.parse(podaci as string), ...i })) as any;
  }

  async spremiImovinuOsobe({ id, ...podaci }: NovaImovina & { id?: string }, korisnikId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      const isti = podaci.oznaka && this.#db.prepare("select 1 from imovina_osobe where json_extract(podaci, '$.oznaka') = ? and id is not ?").get(podaci.oznaka, id ?? null);
      if (isti) throw new Prekrsaj("KN008", `Tržišna vrijednost za ${podaci.oznaka} već je upisana`);
      return this.#spremiZapis("imovina_osobe", id, podaci, korisnikId);
    });
  }

  async obrisiImovinuOsobe(id: string): Promise<void> { this.#obrisiZapis("imovina_osobe", id); }

  async godisnjiDohodak(godina: number): Promise<UnosDohotka | null> {
    const r = this.#db.prepare("select podaci from godisnji_dohodak where godina = ?").get(godina);
    return r ? JSON.parse(r.podaci as string) : null;
  }
  async spremiGodisnjiDohodak(godina: number, u: UnosDohotka, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into godisnji_dohodak (godina, podaci, spremio_id) values (?, ?, ?) on conflict (godina) do update set podaci = excluded.podaci, spremio_id = excluded.spremio_id, kada = excluded.kada").run(godina, JSON.stringify(u), korisnikId);
    });
  }

  async postavkeProracuna(): Promise<PostavkeProracuna> {
    const oznake = (vrsta: string) => this.#db.prepare("select sifra, naziv from proracunska_oznaka where vrsta = ? order by sifra").all(vrsta) as any;
    return { izvori: oznake("izvor"), aktivnosti: oznake("aktivnost"), pravila: this.#db.prepare("select konto, izvor, aktivnost from raspored_pravilo order by konto").all() as any };
  }

  async spremiPostavkeProracuna(p: PostavkeProracuna): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.exec("delete from proracunska_oznaka; delete from raspored_pravilo");
      const o = this.#db.prepare("insert into proracunska_oznaka (vrsta, sifra, naziv) values (?, ?, ?)"), r = this.#db.prepare("insert into raspored_pravilo (konto, izvor, aktivnost) values (?, ?, ?)");
      for (const x of p.izvori) o.run("izvor", x.sifra, x.naziv);
      for (const x of p.aktivnosti) o.run("aktivnost", x.sifra, x.naziv);
      for (const x of p.pravila) r.run(x.konto, x.izvor, x.aktivnost);
    });
  }

  async stavkeProracuna(godina: number): Promise<StavkaProracuna[]> {
    return this.#db.prepare(`select s.temeljnica_id as temeljnicaId, s.rb, t.broj || '/' || t.godina as temeljnica, s.datum, t.opis, p.naziv as partner, s.konto, k.naziv, s.duguje - s.potrazuje as iznos,
        t.storno_od is not null as storno, r.dijelovi, u.ime as predlozio, r.potvrdio_id is not null as potvrdeno
      from stavka s join temeljnica t on t.id = s.temeljnica_id join konto k on k.broj = s.konto left join partner p on p.id = s.partner_id
        left join raspored r on r.temeljnica_id = coalesce(t.storno_od, t.id) and r.rb = s.rb left join korisnik u on u.id = r.predlozio_id
      where s.datum between ? and ? and s.konto glob '[3-8]*' and s.konto not glob '?9*' and t.isprava <> ?
        and not exists (select 1 from temeljnica o where (o.id = t.storno_od or o.storno_od = t.id) and o.godina = t.godina)
      order by s.datum, t.broj, s.rb`).all(`${godina}-01-01`, `${godina}-12-31`, ISPRAVA_ZAKLJUCKA).map(({ dijelovi, storno, potvrdeno, ...s }) => ({
      ...s, storno: storno === 1, potvrdeno: potvrdeno === 1,
      dijelovi: dijelovi ? (JSON.parse(dijelovi as string) as DioRasporeda[]).map((d) => (storno ? { ...d, iznos: -d.iznos } : d)) : null,
    })) as any;
  }

  async rasporedi(r: NoviRaspored[], predlozioId: string, potvrdioId?: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const brisi = this.#db.prepare(`delete from raspored where temeljnica_id = ? and rb = ?${potvrdioId ? "" : " and potvrdio_id is null"}`), s = this.#db.prepare("insert into raspored (temeljnica_id, rb, dijelovi, predlozio_id, potvrdio_id) values (?, ?, ?, ?, ?)");
      for (const x of r) brisi.run(x.temeljnicaId, x.rb);
      for (const x of r) s.run(x.temeljnicaId, x.rb, JSON.stringify(x.dijelovi.map((d) => ({ izvor: d.izvor, aktivnost: d.aktivnost, iznos: d.iznos }))), predlozioId, potvrdioId ?? null);
    });
  }

  async planovi(godina: number): Promise<FinancijskiPlan[]> {
    return this.#db.prepare(`select f.id, f.godina, f.verzija, f.naziv, f.redovi, f.kada, p.ime as predlozio, o.ime as odobrio from financijski_plan f join korisnik p on p.id = f.predlozio_id left join korisnik o on o.id = f.odobrio_id
      where f.godina = ? order by f.verzija is null desc, f.verzija desc, f.kada desc`).all(godina).map((f) => ({ ...f, redovi: JSON.parse(f.redovi as string) })) as any;
  }

  async spremiPlan(p: NoviPlan, korisnikId: string): Promise<string> {
    const id = randomUUID();
    uTransakciji(this.#db, () => { this.#db.prepare("insert into financijski_plan (id, godina, naziv, redovi, predlozio_id) values (?, ?, ?, ?, ?)").run(id, p.godina, p.naziv, JSON.stringify(p.redovi), korisnikId); });
    return id;
  }

  async donesiPlan(id: string, osobaId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const r = this.#db.prepare(`update financijski_plan set odobrio_id = ?, verzija = (select coalesce(max(verzija), 0) + 1 from financijski_plan x where x.godina = financijski_plan.godina) where id = ?`).run(osobaId, id);
      if (!r.changes) throw new Prekrsaj("KN007", "Plan ne postoji");
    });
  }

  async obrisiPlan(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from financijski_plan where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Plan ne postoji");
    });
  }

  async rasporedIzvjestaja(): Promise<PozicijaKonta[]> {
    return JSON.parse((this.#db.prepare("select podaci from izvjestaj_raspored").get()?.podaci as string | undefined) ?? "[]");
  }
  async spremiRasporedIzvjestaja(r: PozicijaKonta[]): Promise<void> {
    uTransakciji(this.#db, () => this.#upisiRaspored(r));
  }
  #upisiRaspored(r: PozicijaKonta[]): void {
    this.#db.prepare("insert into izvjestaj_raspored values (1, ?) on conflict (id) do update set podaci = excluded.podaci").run(JSON.stringify(r));
  }

  async unosPd(godina: number): Promise<UnosPd | null> {
    const r = this.#db.prepare("select podaci from pd_unos where godina = ?").get(godina);
    return r ? JSON.parse(r.podaci as string) : null;
  }
  async spremiUnosPd(godina: number, u: UnosPd, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into pd_unos (godina, podaci, spremio_id) values (?, ?, ?) on conflict (godina) do update set podaci = excluded.podaci, spremio_id = excluded.spremio_id, kada = excluded.kada").run(godina, JSON.stringify(u), korisnikId);
    });
  }

  async unosRgfi(godina: number): Promise<UnosRgfi | null> {
    const r = this.#db.prepare("select podaci from rgfi where godina = ?").get(godina);
    return r ? JSON.parse(r.podaci as string) : null;
  }
  async spremiUnosRgfi(godina: number, u: UnosRgfi, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into rgfi (godina, podaci, spremio_id) values (?, ?, ?) on conflict (godina) do update set podaci = excluded.podaci, spremio_id = excluded.spremio_id, kada = excluded.kada").run(godina, JSON.stringify(u), korisnikId);
    });
  }
  async izvoriKnjiga(): Promise<IzvorKnjiga[]> {
    return this.#db.prepare("select uvoz as program, min(datum) as od, max(datum) as do, count(*) as temeljnica from temeljnica where uvoz is not null group by uvoz order by 2").all() as any;
  }
  async preneseno(): Promise<Preneseno[]> {
    return this.#db.prepare("select vrsta, godina, program, podaci from preneseno order by id").all().map((r) => ({ ...r, podaci: JSON.parse(r.podaci as string) })) as any;
  }
  async spremiPreneseno(program: string, zapisi: NovoPreneseno[]): Promise<void> {
    uTransakciji(this.#db, () => {
      const u = this.#db.prepare("insert into preneseno (vrsta, godina, program, podaci) values (?, ?, ?, ?)");
      for (const z of zapisi) u.run(z.vrsta, z.godina, program, JSON.stringify(z.podaci));
    });
  }
  async unosPod(godina: number): Promise<UnosPod | null> {
    const r = this.#db.prepare("select podaci from rgfi_pod where godina = ?").get(godina);
    return r ? JSON.parse(r.podaci as string) : null;
  }
  async spremiUnosPod(godina: number, u: UnosPod, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into rgfi_pod (godina, podaci, spremio_id) values (?, ?, ?) on conflict (godina) do update set podaci = excluded.podaci, spremio_id = excluded.spremio_id, kada = excluded.kada").run(godina, JSON.stringify(u), korisnikId);
    });
  }
  async godineRgfi(): Promise<number[]> {
    return this.#db.prepare("select godina from rgfi order by godina").all().map((r) => r.godina as number);
  }
  async dokumentiRgfi(): Promise<DokumentRgfi[]> {
    return this.#db.prepare(`select r.id, r.godina, r.vrsta, r.dokument_id as dokumentId, d.naziv, r.otisak, (select vlasnik from potpis where dokument_id = r.dokument_id) as potpisao, k.ime as dodao, r.kada
      from rgfi_dokument r join dokument d on d.id = r.dokument_id join korisnik k on k.id = r.dodao_id order by r.kada, r.rowid`).all() as any;
  }
  async dodajDokumentRgfi(d: Pick<DokumentRgfi, "godina" | "vrsta" | "dokumentId"> & { otisak?: string; umjesto: boolean }, korisnikId: string): Promise<string> {
    const id = randomUUID();
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("select 1 from dokument where id = ?").get(d.dokumentId)) throw new Prekrsaj("KN007", "Dokument ne postoji");
      if (d.umjesto) this.#db.prepare("delete from rgfi_dokument where godina = ? and vrsta = ?").run(d.godina, d.vrsta);
      else if (this.#db.prepare("select 1 from rgfi_dokument where godina = ? and vrsta = ? and dokument_id = ?").get(d.godina, d.vrsta, d.dokumentId)) throw new Prekrsaj("KN008", "Dokument je već uz tu godinu");
      this.#db.prepare("insert into rgfi_dokument (id, godina, vrsta, dokument_id, otisak, dodao_id) values (?, ?, ?, ?, ?, ?)").run(id, d.godina, d.vrsta, d.dokumentId, d.otisak ?? null, korisnikId);
      this.#db.prepare("update dokument set stanje = 'spremljen', biljeska = null, trazi_konto = 0 where id = ? and stanje <> 'spremljen'").run(d.dokumentId);
    });
    return id;
  }
  async makniDokumentRgfi(id: string): Promise<void> {
    uTransakciji(this.#db, () => { if (!this.#db.prepare("delete from rgfi_dokument where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Dokument ne postoji"); });
  }
  async predajeRgfi(): Promise<PredajaRgfi[]> {
    return this.#db.prepare("select p.id, p.godina, p.svrha, p.datum, p.oznaka, p.stanje, k.ime as upisao, p.kada from rgfi_predaja p join korisnik k on k.id = p.upisao_id order by p.datum, p.kada, p.rowid").all()
      .map((p) => ({ ...p, stanje: JSON.parse(p.stanje as string) })) as any;
  }
  async upisiPredajuRgfi(p: NovaPredaja, korisnikId: string): Promise<string> {
    const id = randomUUID();
    uTransakciji(this.#db, () => { this.#db.prepare("insert into rgfi_predaja (id, godina, svrha, datum, oznaka, stanje, upisao_id) values (?, ?, ?, ?, ?, ?, ?)").run(id, p.godina, p.svrha, p.datum, p.oznaka ?? null, JSON.stringify(p.stanje), korisnikId); });
    return id;
  }
  async ukloniPredajuRgfi(id: string): Promise<void> {
    uTransakciji(this.#db, () => { if (!this.#db.prepare("delete from rgfi_predaja where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Predaja ne postoji"); });
  }

  async postavkeKalendara(): Promise<PostavkeKalendara | null> {
    const r = this.#db.prepare("select podaci from kalendar_postavke").get();
    return r ? JSON.parse(r.podaci as string) : null;
  }
  async spremiPostavkeKalendara(p: PostavkeKalendara): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into kalendar_postavke values (1, ?) on conflict (id) do update set podaci = excluded.podaci").run(JSON.stringify(p));
    });
  }
  async podsjetnici(r: Razdoblje): Promise<Podsjetnik[]> {
    return this.#db.prepare("select p.id, p.datum, p.tekst, k.ime as upisao from podsjetnik p join korisnik k on k.id = p.upisao_id where p.datum between ? and ? order by p.datum, p.kada, p.id").all(r.od, r.do) as any;
  }
  async dodajPodsjetnik(p: Pick<Podsjetnik, "datum" | "tekst">, korisnikId: string): Promise<string> {
    const id = randomUUID();
    uTransakciji(this.#db, () => { this.#db.prepare("insert into podsjetnik (id, datum, tekst, upisao_id) values (?, ?, ?, ?)").run(id, p.datum, p.tekst, korisnikId); });
    return id;
  }
  async obrisiPodsjetnik(id: string): Promise<boolean> {
    return uTransakciji(this.#db, () => {
      this.#db.prepare("delete from rok_obavljen where kljuc = 'podsjetnik:' || ?").run(id);
      return this.#db.prepare("delete from podsjetnik where id = ?").run(id).changes > 0;
    });
  }
  async obavljeniRokovi(): Promise<Obavljeno[]> {
    return this.#db.prepare("select r.kljuc, k.ime, r.kada from rok_obavljen r join korisnik k on k.id = r.obavio_id order by r.kljuc").all() as any;
  }
  async oznaciRok(kljuc: string, korisnikId: string | null): Promise<void> {
    uTransakciji(this.#db, () => {
      if (korisnikId) this.#db.prepare("insert into rok_obavljen (kljuc, obavio_id) values (?, ?) on conflict do nothing").run(kljuc, korisnikId);
      else this.#db.prepare("delete from rok_obavljen where kljuc = ?").run(kljuc);
    });
  }

  async karticaPartnera(r: Razdoblje, partnerId: string): Promise<{ pocetni: Centi; redovi: RedKarticePartnera[] }> {
    const pocetni = this.#db.prepare("select coalesce(sum(duguje - potrazuje), 0) as s from stavka where partner_id = ? and datum < ?").get(partnerId, r.od)!.s as Centi;
    const redovi = this.#db.prepare(
      `select t.datum, t.broj, t.opis, s.konto, s.veza, s.duguje, s.potrazuje
       from stavka s join temeljnica t on t.id = s.temeljnica_id
       where s.partner_id = ? and s.datum between ? and ?
       order by s.datum, t.broj, s.rb`,
    ).all(partnerId, r.od, r.do) as unknown as Omit<RedKarticePartnera, "saldo">[];
    let saldo = pocetni;
    return { pocetni, redovi: redovi.map((x) => ({ ...x, saldo: (saldo += x.duguje - x.potrazuje) })) };
  }

  async proknjizi(t: NovaTemeljnica): Promise<Proknjizeno> {
    return uTransakciji(this.#db, () => this.#upisi(t));
  }

  #upisi(t: NovaTemeljnica): Proknjizeno {
    const id = randomUUID();
    const s = this.#db.prepare(
      `insert into stavka (temeljnica_id, rb, datum, konto, duguje, potrazuje, partner_id, veza, datum_racuna, dospijece, razlog)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    t.stavke.forEach((x, i) =>
      s.run(id, i + 1, t.datum, x.konto, x.duguje ?? 0, x.potrazuje ?? 0, x.partnerId ?? null, x.veza ?? null,
        x.datumRacuna ?? null, x.dospijece ?? null, x.razlog ?? null));
    const upisana = zaglavlje(this.#db, { ...t, id });
    for (const d of new Set(t.prilozi)) if (d !== t.dokumentId) this.#prilozi(id, d, t.odobrioId);
    return upisana;
  }

  #prilozi(temeljnicaId: string, dokumentId: string, korisnikId: string): void {
    if (!this.#db.prepare("select 1 from dokument where id = ?").get(dokumentId)) throw new Prekrsaj("KN007", "Dokument ne postoji");
    this.#db.prepare("insert into prilog (temeljnica_id, dokument_id, dodao_id) values (?, ?, ?)").run(temeljnicaId, dokumentId, korisnikId);
    this.#db.prepare("update dokument set stanje = 'spremljen', biljeska = null, trazi_konto = 0 where id = ? and stanje <> 'spremljen'").run(dokumentId);
  }

  async dodajPrilog(temeljnicaId: string, dokumentId: string, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("select 1 from temeljnica where id = ?").get(temeljnicaId)) throw new Prekrsaj("KN007", "Temeljnica ne postoji");
      this.#prilozi(temeljnicaId, dokumentId, korisnikId);
    });
  }

  async makniPrilog(temeljnicaId: string, dokumentId: string, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("update prilog set maknuo_id = ?, maknuto = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where temeljnica_id = ? and dokument_id = ? and maknuto is null").run(korisnikId, temeljnicaId, dokumentId).changes)
        throw new Prekrsaj("KN007", "Taj dokument nije priložen uz temeljnicu");
    });
  }

  async dodajDokument(naziv: string, sadrzaj: Uint8Array, korisnikId: string, vrsta: VrstaDokumenta = "ostalo"): Promise<{ id: string; vecPostoji: boolean }> {
    return uTransakciji(this.#db, () => this.#dokument(naziv, sadrzaj, korisnikId, vrsta));
  }

  #dokument(naziv: string, sadrzaj: Uint8Array, korisnikId: string, vrsta: VrstaDokumenta): { id: string; vecPostoji: boolean } {
    const sazetak = createHash("sha256").update(sadrzaj).digest("hex"), ima = this.#db.prepare("select id from dokument where sazetak = ?").get(sazetak);
    if (ima) return { id: ima.id as string, vecPostoji: true };
    const id = randomUUID(), datoteka = `${sazetak.slice(0, 12)}-${naDisku(naziv)}`;
    writeFileSync(join(this.#dokumenti, datoteka), sadrzaj);
    this.#db.prepare("insert into dokument (id, naziv, sazetak, datoteka, velicina, dodao_id, vrsta) values (?, ?, ?, ?, ?, ?, ?)")
      .run(id, naziv, sazetak, datoteka, sadrzaj.length, korisnikId, vrsta);
    return { id, vecPostoji: false };
  }

  async dodajPotpisani(d: PotpisaniDokument, korisnikId: string): Promise<string> {
    return uTransakciji(this.#db, () => {
      const { id } = this.#dokument(d.naziv, d.sadrzaj, korisnikId, "pdf");
      this.#db.prepare("update dokument set stanje = 'spremljen' where id = ?").run(id);
      if (d.izvornikId) this.#db.prepare(`update rgfi_dokument set dokument_id = ?1 where dokument_id = ?2
        and not exists (select 1 from rgfi_dokument r where r.dokument_id = ?1 and r.godina = rgfi_dokument.godina and r.vrsta = rgfi_dokument.vrsta)`).run(id, d.izvornikId);
      this.#db.prepare("insert into potpis (dokument_id, izvornik_id, korisnik_id, vlasnik, izdao) values (?, ?, ?, ?, ?)").run(id, d.izvornikId ?? null, korisnikId, d.vlasnik, d.izdao);
      return id;
    });
  }

  async dokumenti(): Promise<Dokument[]> {
    return this.#db.prepare(DOKUMENT).all().map((d) => ({ ...d, traziKonto: d.traziKonto === 1 })) as any;
  }

  async oznaciDokument(id: string, o: { stanje: StanjeObrade; biljeska?: string; traziKonto?: boolean; odgovor?: string }): Promise<void> {
    const r = this.#db.prepare("update dokument set stanje = ?, biljeska = ?, trazi_konto = ?, odgovor = coalesce(?, odgovor) where id = ?")
      .run(o.stanje, o.biljeska ?? null, o.traziKonto ? 1 : 0, o.odgovor ?? null, id);
    if (!r.changes) throw new Prekrsaj("KN007", "Dokument ne postoji");
  }

  async dokument(id: string): Promise<{ naziv: string; sadrzaj: Uint8Array } | null> {
    const d = this.#db.prepare("select naziv, datoteka from dokument where id = ?").get(id);
    if (!d) return null;
    if (!uMapi(d.datoteka as string)) throw new Prekrsaj("KN004", "Dokument ima neispravan naziv datoteke");
    return { naziv: d.naziv as string, sadrzaj: await readFile(join(this.#dokumenti, d.datoteka as string)) };
  }

  async otvoriPaket(p: NoviPaket, korisnikId: string): Promise<string> {
    const id = randomUUID();
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into paket (id, naziv, program, napomena, predlozio_id) values (?, ?, ?, ?, ?)").run(id, p.naziv, p.program ?? null, p.napomena ?? null, korisnikId);
    });
    return id;
  }

  async paketi(): Promise<RedPaketa[]> {
    return this.#db.prepare(`${PAKET} order by p.kada desc`).all() as any;
  }

  async dopune(): Promise<Dopuna[]> {
    return this.#db.prepare(`select p.id, p.vrsta, p.podaci, p.nedostaje, p.pitanje, p.dokument_id as dokumentId, d.naziv as dokument, k.ime as predlozio, p.kada
      from dopuna p join korisnik k on k.id = p.predlozio_id left join dokument d on d.id = p.dokument_id order by p.kada desc, p.rowid desc`).all()
      .map((p) => ({ ...p, podaci: JSON.parse(p.podaci as string), nedostaje: JSON.parse(p.nedostaje as string) })) as any;
  }

  async spremiDopunu(d: NovaDopuna & { id?: string }, korisnikId: string): Promise<string> {
    const id = d.id ?? randomUUID(), v = [d.vrsta, JSON.stringify(d.podaci), JSON.stringify(d.nedostaje), d.pitanje ?? null, d.dokumentId ?? null];
    return uTransakciji(this.#db, () => {
      if (!d.id) this.#db.prepare("insert into dopuna (vrsta, podaci, nedostaje, pitanje, dokument_id, id, predlozio_id) values (?, ?, ?, ?, ?, ?, ?)").run(...v, id, korisnikId);
      else if (!this.#db.prepare("update dopuna set vrsta = ?, podaci = ?, nedostaje = ?, pitanje = ?, dokument_id = ? where id = ?").run(...v, id).changes) throw new Prekrsaj("KN007", "Prijedlog ne postoji");
      return id;
    });
  }

  async obrisiDopunu(id: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare("delete from dopuna where id = ?").run(id).changes) throw new Prekrsaj("KN007", "Prijedlog ne postoji");
    });
  }

  async izmjene(dana = 0): Promise<Izmjena[]> {
    return this.#db.prepare(`select i.id, i.radnja, i.ulaz, i.razlog, i.predlozio_id as predlozioId, p.ime as predlozio, i.kada, i.stanje, i.komentar, o.ime as odlucio, i.odluceno
      from izmjena i join korisnik p on p.id = i.predlozio_id left join korisnik o on o.id = i.odlucio_id
      where i.stanje = 'ceka' or i.odluceno > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ? || ' days') order by i.kada desc, i.rowid desc`).all(dana)
      .map((i) => ({ ...i, ulaz: JSON.parse(i.ulaz as string) })) as any;
  }

  async spremiIzmjenu(i: { id?: string; radnja: string; ulaz: Record<string, unknown>; razlog?: string }, korisnikId: string): Promise<string> {
    const id = i.id ?? randomUUID(), v = [i.radnja, JSON.stringify(i.ulaz), i.razlog ?? null];
    return uTransakciji(this.#db, () => {
      if (!i.id) this.#db.prepare("insert into izmjena (radnja, ulaz, razlog, id, predlozio_id) values (?, ?, ?, ?, ?)").run(...v, id, korisnikId);
      else if (!this.#db.prepare("update izmjena set radnja = ?, ulaz = ?, razlog = ? where id = ? and stanje = 'ceka'").run(...v, id).changes) throw new Prekrsaj("KN007", "Prijedlog ne postoji");
      return id;
    });
  }

  async odluciIzmjenu(id: string, o: { stanje: "odobreno" | "odbijeno"; osobaId: string; komentar?: string; bezUlaza: boolean }): Promise<void> {
    uTransakciji(this.#db, () => {
      if (!this.#db.prepare(`update izmjena set stanje = ?, odlucio_id = ?, komentar = ?, odluceno = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')${o.bezUlaza ? ", ulaz = '{}'" : ""} where id = ? and stanje = 'ceka'`)
        .run(o.stanje, o.osobaId, o.komentar ?? null, id).changes) throw new Prekrsaj("KN007", "Prijedlog ne postoji");
    });
  }

  async prijedloziModula(): Promise<PrijedlogModula[]> {
    return this.#db.prepare(PRIJEDLOZI_MODULA).all() as any;
  }

  async odbaciPrijedlogModula(p: Pick<PrijedlogModula, "ekran" | "dio" | "oznaka" | "predlozioId" | "koliko">): Promise<string[]> {
    return uTransakciji(this.#db, () => {
      const zapisi = this.#db.prepare(`${IZ_MODULA} select zapis from prijedlog_modula join korisnik k on k.id = agent_id and k.vrsta = 'agent' where ekran = ? and dio is ? and oznaka is ? and agent_id = ?`)
        .all(p.ekran, p.dio, p.oznaka, p.predlozioId).map((x) => x.zapis as string);
      if (zapisi.length !== p.koliko) throw new Prekrsaj("KN008", "Prijedlog se u međuvremenu promijenio. Osvježite Provjeru i pogledajte ga ponovno");
      if (p.ekran === "osobe" && zapisi.some((id) => this.#uObracunu(id) || this.#uEvidenciji(id) || this.#imaPutne(id)))
        throw new Prekrsaj("KN003", "Predložena osoba već je u obračunu plaće, evidenciji ili putnom nalogu. Prvo odbacite te prijedloge");
      for (const upit of ODBACI_ZAPIS[p.ekran]) {
        const s = this.#db.prepare(upit);
        for (const id of zapisi) s.run(id);
      }
      if (p.ekran === "vrijeme" || p.ekran === "pdv") return [`${p.ekran}:${p.dio}`];
      return p.ekran === "raspored" ? zapisi.map((id) => `raspored:${id}`) : zapisi;
    });
  }

  async paket(id: string): Promise<Paket | null> {
    const p = this.#db.prepare(`${PAKET} where p.id = ?`).get(id);
    if (!p) return null;
    const prijedlozi = this.#db.prepare("select rb, vrsta, coalesce(izmjena, podaci) as podaci, dokument_id as dokumentId, izvor, pitanje, izostavljen, iif(izmjena is null, null, 1) as izmijenjen from prijedlog where paket_id = ? order by rb").all(id)
      .map((x) => bezPraznih({ ...x, podaci: JSON.parse(x.podaci as string), izostavljen: x.izostavljen === 1, izmijenjen: x.izmijenjen && true }));
    return { ...p, prijedlozi } as any;
  }

  async dodajUPaket(id: string, p: NoviPrijedlog[]): Promise<void> {
    uTransakciji(this.#db, () => {
      let rb = this.#db.prepare("select coalesce(max(rb), 0) as rb from prijedlog where paket_id = ?").get(id)!.rb as number;
      const s = this.#db.prepare("insert into prijedlog (paket_id, rb, vrsta, podaci, dokument_id, izvor, pitanje) values (?, ?, ?, ?, ?, ?, ?)");
      for (const x of p) s.run(id, ++rb, x.vrsta, JSON.stringify(x.podaci), x.dokumentId ?? null, x.izvor ?? null, x.pitanje ?? null);
    });
  }

  async ukloniIzPaketa(id: string, rb?: number[]): Promise<number> {
    return uTransakciji(this.#db, () => Number(rb
      ? this.#db.prepare("delete from prijedlog where paket_id = ? and rb in (select cast(value as integer) from json_each(?))").run(id, JSON.stringify(rb)).changes
      : this.#db.prepare("delete from prijedlog where paket_id = ?").run(id).changes));
  }

  async predajPaket(id: string): Promise<void> {
    uTransakciji(this.#db, () => this.#prijelaz("update paket set stanje = 'predan', komentar = null where id = ? and stanje = 'priprema'", id));
  }

  async izostaviPrijedlog(id: string, rb: number, izostavi: boolean): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#prijelaz("update prijedlog set izostavljen = ? where paket_id = ? and rb = ? and (select stanje from paket where id = paket_id) = 'predan'", izostavi ? 1 : 0, id, rb);
    });
  }

  async izmijeniPrijedlog(id: string, rb: number, podaci: PrijedlogTemeljnice): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#prijelaz("update prijedlog set izmjena = ? where paket_id = ? and rb = ? and vrsta = 'temeljnica' and (select stanje from paket where id = paket_id) = 'predan'", JSON.stringify(podaci), id, rb);
    });
  }

  async vratiPaket(id: string, komentar: string): Promise<void> {
    uTransakciji(this.#db, () => this.#prijelaz("update paket set stanje = 'priprema', komentar = ? where id = ? and stanje = 'predan'", komentar, id));
  }

  async odbaciPaket(id: string, korisnikId: string, komentar?: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#prijelaz(
        `update paket set stanje = 'odbacen', komentar = ?, odlucio_id = ?, odluceno = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = ? and stanje in ('priprema', 'predan')`,
        komentar ?? null, korisnikId, id);
      this.#db.prepare("update dokument set stanje = 'spremljen', biljeska = 'Prijedlog je odbačen', trazi_konto = 0 where id in (select dokument_id from prijedlog where paket_id = ?)").run(id);
    });
  }

  async odobriPaket(id: string, korisnikId: string, p: OdobreniPaket): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#prijelaz(`update paket set stanje = 'odobren', odlucio_id = ?, odluceno = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = ? and stanje = 'predan'`, korisnikId, id);
      const { predlozioId } = this.#db.prepare("select predlozio_id as predlozioId from paket where id = ?").get(id) as { predlozioId: string };
      const konto = this.#db.prepare("insert into konto (broj, naziv) values (?, ?)");
      for (const k of p.konta) konto.run(k.broj, k.naziv);
      for (const x of p.partneri) this.#partner(x);
      for (const t of p.temeljnice) this.#upisi({ ...t, predlozioId, odobrioId: korisnikId, paketId: id });
      for (const r of p.racuni) this.#racun({ ...r, predlozioId, odobrioId: korisnikId, paketId: id });
    });
  }

  #prijelaz(upit: string, ...p: (string | number | null)[]): void {
    if (!this.#db.prepare(upit).run(...p).changes) throw new Prekrsaj("KN009", "To se s paketom više ne može napraviti. Osvježite prikaz.");
  }

  async otisciTemeljnica(): Promise<Set<string>> {
    const s = new Set<string>();
    for (const r of this.#db.prepare("select t.datum, t.isprava, sum(s.duguje) as d from temeljnica t join stavka s on s.temeljnica_id = t.id group by t.id").iterate())
      s.add(otisak(r.datum as string, r.isprava as string, r.d as number));
    return s;
  }

  async storniraj(s: NoviStorno): Promise<Proknjizeno> {
    return uTransakciji(this.#db, () => this.#storno(s));
  }

  async ispravi({ temeljnicaId, datumStorna, razlog, ispravna }: Ispravak): Promise<Proknjizeno> {
    return uTransakciji(this.#db, () => {
      const vrsta = this.#db.prepare("select vrsta_isprave as v from temeljnica where id = ?").get(temeljnicaId)?.v as string | null, nova = this.#upisi({ ...ispravna, vrstaIsprave: vrsta ?? undefined });
      this.#storno({ temeljnicaId, datum: datumStorna, razlog: `${razlog}, ispravna je ${nova.broj}/${nova.godina}`, odobrioId: ispravna.odobrioId });
      return nova;
    });
  }

  async ispraviIznose(i: IspravakIznosa): Promise<Proknjizeno> {
    return uTransakciji(this.#db, () => {
      const id = randomUUID(), s = this.#db.prepare("insert into ispravak_iznosa_stavka (ispravak_id, rb, prije_duguje, prije_potrazuje, duguje, potrazuje) values (?, ?, ?, ?, ?, ?)");
      for (const x of this.#db.prepare("select rb, duguje, potrazuje from stavka where temeljnica_id = ? order by rb").all(i.temeljnicaId) as { rb: number; duguje: Centi; potrazuje: Centi }[]) {
        const n = i.iznosi[x.rb - 1];
        if (n && (n.duguje !== x.duguje || n.potrazuje !== x.potrazuje)) s.run(id, x.rb, x.duguje, x.potrazuje, n.duguje, n.potrazuje);
      }
      this.#db.prepare("insert into ispravak_iznosa (id, temeljnica_id, redni, razlog, ispravio_id) values (?, ?, ?, ?, ?)").run(id, i.temeljnicaId, i.verzija + 1, i.razlog, i.ispravioId);
      for (const d of new Set(i.prilozi)) this.#prilozi(i.temeljnicaId, d, i.ispravioId);
      return { ...this.#db.prepare("select id, godina, broj from temeljnica where id = ?").get(i.temeljnicaId) } as unknown as Proknjizeno;
    });
  }

  async ovisiOIznosima(temeljnicaId: string, kontaPdv: string[]): Promise<{ prijava: string | null; izvod: string | null }> {
    return { ...this.#db.prepare(
      `select coalesce((select p.razdoblje from pdv_prijava p join stavka s on s.temeljnica_id = $id
               where p.do >= s.datum and (p.od <= s.datum and s.konto in (select value from json_each($konta))
                 or exists (select 1 from racun r where r.partner_id = s.partner_id and r.veza = s.veza and r.po_naplati = 1))
               order by p.od limit 1),
              (select substr(p.podaci ->> 'od', 1, 7) from preneseno p join stavka s on s.temeljnica_id = $id
               where p.vrsta = 'pdv' and s.datum between p.podaci ->> 'od' and p.podaci ->> 'do' and s.konto in (select value from json_each($konta)) limit 1)) as prijava,
              (select i.broj || '/' || i.godina from izvod_stavka s join izvod i on i.id = s.izvod_id
               where i.proknjizeno is not null and json_extract(s.raspored, '$.temeljnica.id') = $id limit 1) as izvod`,
    ).get({ $id: temeljnicaId, $konta: JSON.stringify(kontaPdv) }) } as any;
  }

  #storno(s: NoviStorno): Proknjizeno {
    const t = this.#db.prepare(`select t.broj, t.godina, t.isprava, t.vrsta_isprave, ${DATUM_DOKUMENTA} as dokumenta from temeljnica t where t.id = ?`).get(s.temeljnicaId);
    if (!t) throw new Prekrsaj("KN007", "Temeljnica ne postoji");
    const id = randomUUID();
    this.#db.prepare(
      `insert into stavka (temeljnica_id, rb, datum, konto, duguje, potrazuje, partner_id, veza, datum_racuna, dospijece, razlog)
       select ?, rb, ?, konto, -duguje, -potrazuje, partner_id, veza, datum_racuna, dospijece, 'Storno' from stavka where temeljnica_id = ?`,
    ).run(id, s.datum, s.temeljnicaId);
    return zaglavlje(this.#db, {
      id, datum: s.datum, datumDokumenta: t.dokumenta as string | null, opis: `Storno ${t.broj}/${t.godina}: ${s.razlog}`, isprava: t.isprava as string,
      vrstaIsprave: (t.vrsta_isprave as string | null) ?? undefined,
      predlozioId: s.odobrioId, odobrioId: s.odobrioId, stornoOd: s.temeljnicaId,
    });
  }

  async zakljuci(doDatuma: string, zakljucioId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into zakljucenje (do_datuma, zakljucio_id) values (?, ?)").run(doDatuma, zakljucioId);
    });
  }

  async stanje(): Promise<Stanje> {
    const r = this.#db.prepare("select (select min(datum) from stavka) as prviDatum, (select max(do_datuma) from zakljucenje) as zakljucenoDo, exists (select 1 from temeljnica where uvoz is not null) as preneseno, exists (select 1 from postavke where json_extract(podaci, '$.porezNaPotrosnju') is not null) as potrosnja").get() as any;
    return { ...r, preneseno: !!r.preneseno, potrosnja: !!r.potrosnja };
  }

  async temeljnice(r: Razdoblje, u: { preskoci: number; koliko: number; konto?: string; redoslijed?: "uzlazno" | "silazno" }): Promise<{ brojTemeljnica: number; duguje: Centi; potrazuje: Centi; temeljnice: Temeljnica[] }> {
    const konto = `${u.konto ?? ""}*`, smjer = u.redoslijed === "uzlazno" ? "asc" : "desc";
    const zbroj = this.#db.prepare("select count(distinct temeljnica_id) as brojTemeljnica, coalesce(sum(duguje), 0) as duguje, coalesce(sum(potrazuje), 0) as potrazuje from stavka where datum between ? and ? and konto glob ?").get(r.od, r.do, konto) as any;
    return { ...zbroj, temeljnice: this.#temeljnice(`t.datum between ? and ? and exists (select 1 from stavka x where x.temeljnica_id = t.id and x.konto glob ?) order by t.datum ${smjer}, t.broj ${smjer} limit ? offset ?`, r.od, r.do, konto, u.koliko, u.preskoci) };
  }

  async temeljnica(id: string): Promise<Temeljnica | null> {
    return this.#temeljnice("t.id = ?", id)[0] ?? null;
  }

  #temeljnice(uvjet: string, ...v: (string | number)[]): Temeljnica[] {
    const stavke = this.#db.prepare("select s.konto, s.duguje, s.potrazuje, s.razlog, s.partner_id as partnerId, p.naziv as partner, s.veza, s.datum_racuna as datumRacuna, s.dospijece from stavka s left join partner p on p.id = s.partner_id where s.temeljnica_id = ? order by s.rb");
    const prilozi = this.#db.prepare("select d.id, d.naziv from prilog p join dokument d on d.id = p.dokument_id where p.temeljnica_id = ? and p.maknuto is null order by p.id");
    const ispravci = this.#db.prepare("select i.id, i.kada, k.ime as ispravio, i.razlog from ispravak_iznosa i join korisnik k on k.id = i.ispravio_id where i.temeljnica_id = ? order by i.redni");
    const ispravljene = this.#db.prepare("select s.konto, i.prije_duguje as prijeDuguje, i.prije_potrazuje as prijePotrazuje, i.duguje, i.potrazuje from ispravak_iznosa_stavka i join stavka s on s.temeljnica_id = ? and s.rb = i.rb where i.ispravak_id = ? order by i.rb");
    const redovi = this.#db.prepare(
      `select t.id, t.godina, t.broj, t.datum, ${DATUM_DOKUMENTA} as datumDokumenta, t.opis, t.isprava, t.kada, p.ime as predlozio, o.ime as odobrio,
              t.storno_od is not null as storno, s.broj || '/' || s.godina as storniranaS,
              t.dokument_id as dokumentId, d.naziv as dokument, t.izvor, ${NASTALA} as nastala
       from temeljnica t
       join korisnik p on p.id = t.predlozio_id
       join korisnik o on o.id = t.odobrio_id
       left join temeljnica s on s.storno_od = t.id
       left join dokument d on d.id = t.dokument_id
       where ${uvjet}`,
    ).all(...v) as any[];
    return redovi.map((t) => {
      const [ekran, id] = (t.nastala ?? "").split(":");
      return { ...t, storno: t.storno === 1, nastala: ekran ? { ekran, id: id || null } : null, prilozi: prilozi.all(t.id).map((d) => ({ ...d })), ispravci: ispravci.all(t.id).map(({ id, ...i }) => ({ ...i, stavke: ispravljene.all(t.id, id as string).map((s) => ({ ...s })) })), stavke: stavke.all(t.id).map(({ partnerId, partner, veza, datumRacuna, dospijece, ...s }) => ({ ...s, ...(partnerId !== null && { partnerId, partner }), ...(veza !== null && { veza }), ...(datumRacuna !== null && { datumRacuna }), ...(dospijece !== null && { dospijece }) })) };
    }) as any;
  }

  async dnevnik(r: Razdoblje): Promise<RedDnevnika[]> {
    return this.#db.prepare(
      `select t.id, t.godina, t.broj, t.datum, t.opis, t.isprava, p.ime as predlozio, o.ime as odobrio,
              s.rb, s.konto, s.duguje, s.potrazuje, ${DATUM_DOKUMENTA} as datumDokumenta, a.naziv as partner, coalesce(a.oib, a.strani_porezni_broj) as partnerOib, s.veza, s.dospijece
       from temeljnica t
       join stavka s on s.temeljnica_id = t.id
       left join partner a on a.id = s.partner_id
       join korisnik p on p.id = t.predlozio_id
       join korisnik o on o.id = t.odobrio_id
       where t.datum between ? and ?
       order by t.datum, t.broj, s.rb`,
    ).all(r.od, r.do) as any;
  }

  async kartica(r: Razdoblje, konto: string): Promise<{ pocetni: Centi; redovi: RedKartice[] }> {
    const pocetni = this.#db.prepare("select coalesce(sum(duguje - potrazuje), 0) as s from stavka where konto = ? and datum < ?")
      .get(konto, r.od)!.s as Centi;
    const redovi = this.#db.prepare(
      `select t.id as temeljnicaId, t.datum, t.broj, t.opis, t.isprava, s.duguje, s.potrazuje
       from stavka s join temeljnica t on t.id = s.temeljnica_id
       where s.konto = ? and s.datum between ? and ?
       order by s.datum, t.broj, s.rb`,
    ).all(konto, r.od, r.do) as unknown as Omit<RedKartice, "saldo">[];
    let saldo = pocetni;
    return { pocetni, redovi: redovi.map((x) => ({ ...x, saldo: (saldo += x.duguje - x.potrazuje) })) };
  }

  async glavnaKnjiga(r: Razdoblje, u: { konto?: string; odKonta?: string; koliko: number }): Promise<GlavnaKnjiga> {
    const svi = (await this.brutoBilanca(r)).filter((k) => (!u.konto || k.konto.startsWith(u.konto)) && (!u.odKonta || k.konto >= u.odKonta));
    const broj = new Map(this.#db.prepare("select konto, count(*) as n from stavka where datum between ? and ? group by konto").all(r.od, r.do).map((x) => [x.konto as string, x.n as number]));
    let redova = 0;
    const kraj = svi.findIndex((k, i) => (redova += broj.get(k.konto) ?? 0) > u.koliko && i > 0), konta: KontoGlavneKnjige[] = [];
    for (const k of kraj < 0 ? svi : svi.slice(0, kraj)) konta.push({ ...k, redovi: broj.has(k.konto) ? (await this.kartica(r, k.konto)).redovi : [] });
    return { konta, sljedeci: kraj < 0 ? null : svi[kraj]!.konto };
  }

  async brutoBilanca(r: Razdoblje, bezZakljucka = false): Promise<RedBilance[]> {
    return this.#db.prepare(
      `select s.konto, k.naziv,
              coalesce(sum(s.duguje - s.potrazuje) filter (where s.datum < $od), 0) as pocetni,
              coalesce(sum(s.duguje) filter (where s.datum >= $od), 0) as duguje,
              coalesce(sum(s.potrazuje) filter (where s.datum >= $od), 0) as potrazuje,
              sum(s.duguje - s.potrazuje) as saldo
       from stavka s join konto k on k.broj = s.konto
       where s.datum <= $do ${bezZakljucka ? "and s.temeljnica_id not in (select z.id from temeljnica z left join temeljnica o on o.id = z.storno_od where coalesce(o.isprava, z.isprava) = $zakljucak)" : ""}
       group by s.konto, k.naziv
       having count(*) filter (where s.datum >= $od) > 0 or sum(s.duguje - s.potrazuje) <> 0
       order by s.konto`,
    ).all({ $od: r.od, $do: r.do, ...(bezZakljucka && { $zakljucak: ISPRAVA_ZAKLJUCKA }) }) as any;
  }

  async otvoreneStavke(naDan: string): Promise<OtvorenaStavka[]> {
    return this.#db.prepare(
      `select s.konto, s.partner_id as partnerId, p.naziv as partner, s.veza,
              min(s.datum_racuna) as datumRacuna, min(s.dospijece) as dospijece, sum(s.duguje - s.potrazuje) as saldo
       from stavka s join partner p on p.id = s.partner_id
       where s.datum <= ? and s.veza is not null
       group by s.konto, s.partner_id, p.naziv, s.veza
       having sum(s.duguje - s.potrazuje) <> 0
       order by min(s.datum), s.veza`,
    ).all(naDan) as any;
  }

  async bezRacuna(naDan: string, skupine: string[], konta: string[]): Promise<{ salda: { konto: string; saldo: Centi }[]; stavke: StavkaBezRacuna[] }> {
    const salda = this.#db.prepare(
      `select konto, sum(duguje - potrazuje) as saldo from stavka
       where datum <= $dan and konto in (select value from json_each($konta) union select konto from stavka where veza is not null and substr(konto, 1, 2) in (select value from json_each($skupine)))
       group by konto order by konto`,
    ).all({ $dan: naDan, $konta: JSON.stringify(konta), $skupine: JSON.stringify(skupine) }) as any[];
    const stavke = this.#db.prepare(
      `select t.id as temeljnicaId, t.godina, t.broj, s.rb, t.datum, t.opis, s.konto, s.duguje, s.potrazuje, p.naziv as partner
       from stavka s join temeljnica t on t.id = s.temeljnica_id left join partner p on p.id = s.partner_id
       where s.konto in (select value from json_each(?)) and s.datum <= ? and (s.partner_id is null or s.veza is null)
         and not exists (select 1 from temeljnica x where x.datum <= ? and (x.storno_od = t.id or x.id = t.storno_od))
       order by t.datum, t.broj, s.rb`,
    ).all(JSON.stringify(salda.map((x) => x.konto)), naDan, naDan) as any[];
    return { salda, stavke };
  }

  async razgovori(osobaId: string): Promise<{ id: string; naslov: string; promijenjen: string }[]> {
    return this.#db.prepare("select id, naslov, promijenjen from razgovor where korisnik_id = ? order by promijenjen desc").all(osobaId) as any;
  }

  async razgovor(id: string, osobaId: string): Promise<PorukaRazgovora[]> {
    this.#svojRazgovor(id, osobaId);
    return this.#db.prepare("select tko, tekst, dokumenti, podrucja, kada from razgovor_poruka where razgovor_id = ? order by redni").all(id)
      .map((p) => ({ ...p, dokumenti: JSON.parse(p.dokumenti as string), podrucja: JSON.parse(p.podrucja as string) })) as any;
  }

  async dodajPoruku(id: string | undefined, osobaId: string, p: Omit<PorukaRazgovora, "kada">): Promise<string> {
    const razgovorId = id ?? randomUUID(), kada = new Date().toISOString();
    uTransakciji(this.#db, () => {
      if (id) this.#svojRazgovor(id, osobaId);
      else this.#db.prepare("insert into razgovor values (?, ?, ?, ?)").run(razgovorId, osobaId, (p.tekst || p.dokumenti[0]?.naziv || "?").replace(/\s+/g, " ").trim().slice(0, 80), kada);
      this.#db.prepare("insert into razgovor_poruka select ?, coalesce(max(redni), 0) + 1, ?, ?, ?, ?, ? from razgovor_poruka where razgovor_id = ?")
        .run(razgovorId, p.tko, p.tekst, JSON.stringify(p.dokumenti), JSON.stringify(p.podrucja), kada, razgovorId);
      this.#db.prepare("update razgovor set promijenjen = ? where id = ?").run(kada, razgovorId);
    });
    return razgovorId;
  }

  async obrisiRazgovor(id: string, osobaId: string): Promise<void> {
    this.#svojRazgovor(id, osobaId);
    this.#db.prepare("delete from razgovor where id = ?").run(id);
  }

  #svojRazgovor(id: string, osobaId: string) {
    if (!this.#db.prepare("select 1 from razgovor where id = ? and korisnik_id = ?").get(id, osobaId)) throw new Prekrsaj("KN007", "Razgovor ne postoji");
  }

  async *tablice() {
    for (const { name } of this.#db.prepare("select name from sqlite_schema where type = 'table' and name not like 'sqlite_%' and name not in ('razgovor', 'razgovor_poruka') order by name").all())
      yield { naziv: name as string, redovi: this.#db.prepare(`select * from "${name}"`).all()
        .sort((a, b) => ((a.rowid as number) ?? 0) - ((b.rowid as number) ?? 0)).map(({ rowid: _, ...r }) => r) };
  }

  async provjeri(): Promise<string[]> {
    const n: string[] = [];
    for (const r of this.#db.prepare("pragma integrity_check").all()) if (r.integrity_check !== "ok") n.push(`Oštećena datoteka: ${r.integrity_check}`);
    if (this.#db.prepare("pragma foreign_key_check").all().length) n.push("Postoje stavke bez temeljnice, konta ili partnera");
    for (const r of this.#db.prepare(
      `select t.broj, t.godina from temeljnica t left join stavka s on s.temeljnica_id = t.id
       group by t.id having count(s.rb) < 2 or sum(s.duguje) <> sum(s.potrazuje) or count(*) filter (where s.datum <> t.datum) > 0`).all())
      n.push(`Temeljnica ${r.broj}/${r.godina} nije ispravna`);
    for (const r of this.#db.prepare("select godina from temeljnica group by godina having count(*) <> max(broj) or min(broj) <> 1").all())
      n.push(`U ${r.godina}. nedostaje broj temeljnice`);
    return n;
  }
}

const poljaPartnera = (p: NoviPartner) => [
  p.naziv, p.oib ?? null, p.straniPorezniBroj ?? null, p.adresa ?? null, p.postanskiBroj ?? null, p.mjesto ?? null, p.drzava ?? "HR", p.email ?? null, p.iban ?? null, p.rokPlacanja ?? null, p.potrosac ? 1 : 0,
];

const ROBNI = `select d.id, d.vrsta, d.broj || '/' || d.godina as oznaka, d.datum, d.skladiste_id as skladisteId, d.u_skladiste_id as uSkladisteId, d.racun_id as racunId, r.oznaka as racun, p.naziv as partner,
    t.broj || '/' || t.godina as temeljnica, exists (select 1 from roba_ponisteno where dokument_id = d.id) as ponisten,
    (select coalesce(sum(vrijednost), 0) from roba_stavka where dokument_id = d.id and skladiste_id = coalesce(d.u_skladiste_id, d.skladiste_id)) as vrijednost
  from roba_dokument d left join racun r on r.id = d.racun_id left join partner p on p.id = r.partner_id left join temeljnica t on t.id = d.temeljnica_id`;

const RACUN = `select r.id, r.smjer, r.oznaka, r.veza, r.datum, r.datum_knjizenja as datumKnjizenja, r.datum_pdv as datumPdv, r.po_naplati as poNaplati, r.dospijece, r.partner_id as partnerId, p.naziv as partner,
    r.osnovica, r.pdv, r.ukupno as iznos, r.ispravlja, r.predujam, t.broj || '/' || t.godina as temeljnica,
    exists (select 1 from temeljnica where storno_od = r.temeljnica_id) as storniran,
    (select sum(duguje - potrazuje) from stavka where partner_id = r.partner_id and veza = r.veza
       and konto = (select konto from stavka where temeljnica_id = r.temeljnica_id and rb = 1)) as saldo,
    (select iif(jir is not null, 'jir', iif(trajna, 'greska', 'ceka')) from racun_fiskalni where racun_id = r.id) as fiskalno,
    (select stanje from racun_eracun where racun_id = r.id) as slanje
  from racun r join partner p on p.id = r.partner_id join temeljnica t on t.id = r.temeljnica_id`;
const uRed = ({ saldo, storniran, poNaplati, predujam, ...r }: any) =>
  ({ ...r, predujam: predujam === 1, poNaplati: poNaplati === 1, storniran: storniran === 1, otvoreno: r.ispravlja || storniran ? 0 : r.smjer === "izlazni" ? saldo : -saldo });

const bezPraznih = (r: object) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null));

export const uMapi = (naziv: string) => /^[^/\\:\0]+$/.test(naziv) && !/^\.{1,2}$/.test(naziv);
const naDisku = (t: string) => t.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/^\.+|[. ]+$/g, "").slice(-120) || "dokument";

const GOTOV = `(i.proknjizeno is not null or (exists (select 1 from izvod_stavka where izvod_id = i.id)
    and not exists (select 1 from izvod_stavka where izvod_id = i.id and (json_extract(raspored, '$.temeljnica.id') is null or cast(json_extract(raspored, '$.provjeri') as integer) = 1))))`;
const IZVOD = `select i.id, i.konto, i.iban, i.broj, i.od, i.do, i.pocetno, i.zavrsno, i.dokument_id as dokumentId, k.ime as proknjizio, i.proknjizeno,
    (select count(*) from izvod_stavka where izvod_id = i.id) as stavaka,
    (select count(*) from izvod_stavka where izvod_id = i.id and raspored is null) as bezKonta,
    (select count(*) from izvod_stavka where izvod_id = i.id and cast(json_extract(raspored, '$.provjeri') as integer) = 1) as zaProvjeru,
    (select count(*) from izvod_stavka where izvod_id = i.id and json_extract(raspored, '$.temeljnica.id') is not null) as vecProknjizeno, ${GOTOV} as gotov
  from izvod i left join korisnik k on k.id = i.proknjizio_id`;
const NALOG = `select n.id, n.vrsta, n.broj, n.datum, n.osoba, n.svrha, n.iznos, n.temeljnica_id as temeljnicaId, t.broj || '/' || t.godina as temeljnica,
    exists (select 1 from temeljnica where storno_od = n.temeljnica_id) as storniran
  from nalog n join temeljnica t on t.id = n.temeljnica_id`;

const IME = (id: string) => `(select json_extract(podaci, '$.ime') || ' ' || json_extract(podaci, '$.prezime') from radnik where id = ${id})`;
const IZ_MODULA = `with prijedlog_modula (ekran, zapis, dio, oznaka, agent_id, opis, kada, rok) as (
    select 'place', id, id, mjesec, predlozio_id, null, null, datum_isplate from placa where temeljnica_id is null
    union all select 'isplate', id, id, json_extract(podaci, '$.datumIsplate'), predlozio_id, json_extract(podaci, '$.osnova'), null, json_extract(podaci, '$.datumIsplate') from isplata where temeljnica_id is null
    union all select 'izvodi', id, id, broj || '/' || godina, dodao_id, null, kada, null from izvod i where not ${GOTOV}
    union all select 'putni', n.id, n.id, n.broj || '/' || n.godina, iif(n.broj is null, n.predlozio_id, n.obracunao_id), json_extract(n.nalog, '$.odrediste'), null, null from putni_nalog n
      where n.ponisten is null and (n.temeljnica_id is null or exists (select 1 from temeljnica where storno_od = n.temeljnica_id))
    union all select 'imovina', id, null, null, predlozio_id, json_extract(podaci, '$.naziv'), kada, null from sredstvo where potvrdio_id is null
    union all select 'osobe', id, null, null, predlozio_id, json_extract(podaci, '$.ime') || ' ' || json_extract(podaci, '$.prezime'), kada, null from radnik where potvrdio_id is null
    union all select 'odsutnosti', id, null, null, predlozio_id, ${IME("radnik_id")}, null, null from odsutnost where potvrdio_id is null
    union all select 'vrijeme', d.radnik_id || ':' || d.dan, substr(d.dan, 1, 7), substr(d.dan, 1, 7), d.upisao_id, ${IME("d.radnik_id")}, null, null from radni_dan d
      where not exists (select 1 from radni_mjesec m where m.radnik_id = d.radnik_id and m.mjesec = substr(d.dan, 1, 7))
    union all select 'pdv', razdoblje, razdoblje, razdoblje, izmijenio_id, null, kada, null from pdv_rucno r where not exists (select 1 from pdv_prijava p where p.razdoblje = r.razdoblje)
    union all select 'raspored', temeljnica_id || ':' || rb, null, null, predlozio_id, null, null, null from raspored where potvrdio_id is null
    union all select 'plan', id, null, godina || '', predlozio_id, naziv, kada, null from financijski_plan where odobrio_id is null
    union all select 'poslovi', id, null, null, predlozio_id, json_extract(podaci, '$.oznaka'), kada, null from ulaganje where potvrdio_id is null
    union all select 'dividende', id, null, null, predlozio_id, coalesce(json_extract(podaci, '$.naziv'), json_extract(podaci, '$.oznaka')), kada, null from primitak_kapitala where potvrdio_id is null
    union all select case when vrsta = 'nekretnina' then 'nekretnine' when vrsta = 'ugovor' or json_extract(podaci, '$.vrsta') = 'najamnina' then 'najmovi' else 'turizam' end, id, null, null, predlozio_id,
      coalesce(json_extract(podaci, '$.naziv'), json_extract(podaci, '$.najmoprimac'), json_extract(podaci, '$.oznaka')), kada, null from najam where potvrdio_id is null
    union all select 'skladiste', id, null, null, predlozio_id, null, kada, null from roba_nacrt
  )`;
const PRIJEDLOZI_MODULA = `${IZ_MODULA}
  select p.ekran, p.dio, p.oznaka, k.id as predlozioId, k.ime as predlozio, count(*) as koliko, iif(count(*) = 1, min(p.zapis), null) as zapis,
    replace(group_concat(distinct p.opis), ',', ', ') as opis, min(p.kada) as kada, min(p.rok) as rok,
    iif(p.ekran = 'izvodi', (select count(*) from izvod_stavka where izvod_id = p.dio and raspored is null), 0) as bezKonta
  from prijedlog_modula p join korisnik k on k.id = p.agent_id and k.vrsta = 'agent'
  group by p.ekran, p.dio, p.oznaka, k.id order by p.ekran, p.oznaka desc`;

const ODBACI_ZAPIS: Record<PrijedlogModula["ekran"], string[]> = {
  place: ["delete from placa where id = ?"],
  isplate: ["delete from isplata where id = ?"],
  izvodi: ["update dokument set stanje = 'spremljen', biljeska = 'Prijedlog je odbačen', trazi_konto = 0 where id = (select dokument_id from izvod where id = ?)", "delete from izvod where id = ?"],
  putni: [
    "update putni_nalog set obracun = null, obracunao_id = null, proknjizeno = null, temeljnica_id = null, verzija = verzija + 1 where id = ? and broj is not null",
    "delete from putni_nalog where id = ? and broj is null"],
  imovina: ["delete from sredstvo where id = ?"],
  osobe: ["delete from radnik where id = ?"],
  odsutnosti: ["delete from odsutnost where id = ?"],
  vrijeme: ["delete from radni_dan where radnik_id || ':' || dan = ?"],
  pdv: ["delete from pdv_rucno where razdoblje = ?"],
  raspored: ["delete from raspored where temeljnica_id || ':' || rb = ?"],
  plan: ["delete from financijski_plan where id = ?"],
  poslovi: ["delete from ulaganje where id = ?"],
  dividende: ["delete from primitak_kapitala where id = ?"],
  nekretnine: ["delete from najam where za_id in (select id from najam where za_id = ?)", "delete from najam where za_id = ?", "delete from najam where id = ?"],
  najmovi: ["delete from najam where za_id = ?", "delete from najam where id = ?"],
  turizam: ["delete from najam where id = ?"],
  skladiste: ["delete from roba_nacrt where id = ?"],
};

const NASTALA = `coalesce(
    (select smjer || ':' || id from racun where temeljnica_id = t.id), (select 'izlazni:' || racun_id from racun_napojnica where temeljnica_id = t.id), (select 'pdv:' || razdoblje from pdv_prijava where temeljnica_id = t.id),
    (select 'izvodi:' || izvod_id from izvod_temeljnica where temeljnica_id = t.id), (select 'blagajna:' || id from nalog where temeljnica_id = t.id),
    (select 'imovina:' from imovina_knjizenje where temeljnica_id = t.id), (select 'place:' || id from placa where temeljnica_id = t.id), (select 'place:' from vanjska_placa where temeljnica_id = t.id),
    (select 'skladiste:' || id from roba_dokument where temeljnica_id = t.id), (select 'putni:' || id from putni_nalog where temeljnica_id = t.id), (select 'isplate:' || id from isplata where temeljnica_id = t.id))`;

const PAKET = `select p.id, p.naziv, p.program, p.napomena, p.stanje, p.komentar, p.predlozio_id as predlozioId, k.ime as predlozio, p.kada, o.ime as odlucio, p.odluceno,
    (select count(*) from prijedlog where paket_id = p.id) as prijedloga,
    (select count(*) from prijedlog where paket_id = p.id and vrsta = 'temeljnica' and izostavljen = 0) as temeljnica,
    (select count(*) from prijedlog where paket_id = p.id and vrsta = 'racun' and izostavljen = 0) as racuna,
    (select count(*) from prijedlog where paket_id = p.id and pitanje is not null and izostavljen = 0) as pitanja
  from paket p join korisnik k on k.id = p.predlozio_id left join korisnik o on o.id = p.odlucio_id`;

const DOKUMENT = `
  with veza as (
    select d.*,
      (select p.paket_id from prijedlog p join paket k on k.id = p.paket_id where p.dokument_id = d.id and k.stanje <> 'odbacen' order by k.stanje = 'odobren', k.kada desc limit 1) as paket_id,
      (select i.id from izvod i where i.dokument_id = d.id order by ${GOTOV}, i.do desc limit 1) as izvod_id,
      (select id from dopuna where dokument_id = d.id limit 1) as dopuna_id,
      (select t.id from temeljnica t where t.dokument_id = d.id or t.id in (select temeljnica_id from prilog where dokument_id = d.id and maknuto is null) order by t.kada desc limit 1) as temeljnica_id
    from dokument d)
  select v.id, v.naziv, v.velicina, k.ime as dodao, v.kada, v.vrsta, v.trazi_konto as traziKonto, v.odgovor, v.paket_id as paketId, v.izvod_id as izvodId, v.dopuna_id as dopunaId, v.temeljnica_id as temeljnicaId, v.biljeska, s.vlasnik as potpisao,
    case
      when v.dopuna_id is not null or p.stanje = 'predan' or (i.id is not null and not ${GOTOV}) then 'provjera'
      when p.stanje = 'priprema' then 'ceka'
      when p.stanje = 'odobren' or i.id is not null or v.temeljnica_id is not null then 'proknjizen'
      else v.stanje
    end as stanje
  from veza v join korisnik k on k.id = v.dodao_id left join paket p on p.id = v.paket_id left join izvod i on i.id = v.izvod_id left join potpis s on s.dokument_id = v.id
  order by v.kada desc, v.id`;

const DATUM_DOKUMENTA = "coalesce(t.datum_dokumenta, (select datum from racun where temeljnica_id = coalesce(t.storno_od, t.id)))";

function zaglavlje(db: Baza, t: Omit<NovaTemeljnica, "stavke" | "datumDokumenta"> & { id: string; stornoOd?: string; datumDokumenta?: string | null }): Proknjizeno {
  return db.prepare(
    `insert into temeljnica (id, broj, datum, datum_dokumenta, opis, vrsta_isprave, isprava, predlozio_id, odobrio_id, storno_od, uvoz, izvorni_broj, paket_id, dokument_id, izvor)
     select $id, coalesce(max(broj), 0) + 1, $datum, $dokumenta, $opis, $vrsta, $isprava, $predlozio, $odobrio, $storno, $uvoz, $izvorni, $paket, $dokument, $izvor
     from temeljnica where godina = cast(substr($datum, 1, 4) as integer)
     returning id, godina, broj`,
  ).get({
    $id: t.id, $datum: t.datum, $dokumenta: t.datumDokumenta === undefined && !t.uvoz ? t.datum : t.datumDokumenta ?? null, $opis: t.opis, $vrsta: t.vrstaIsprave ?? null, $isprava: t.isprava,
    $predlozio: t.predlozioId, $odobrio: t.odobrioId, $storno: t.stornoOd ?? null,
    $uvoz: t.uvoz?.program ?? null, $izvorni: t.uvoz?.broj ?? null,
    $paket: t.paketId ?? null, $dokument: t.dokumentId ?? null, $izvor: t.izvor ?? null,
  }) as unknown as Proknjizeno;
}
