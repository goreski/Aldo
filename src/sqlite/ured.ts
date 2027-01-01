import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { cp } from "node:fs/promises";
import { basename, join } from "node:path";
import { NASTAVAK, zakljucajDatoteku } from "../lozinkaKopije.ts";
import { mapaKopija, slobodanPut, vrijemeKopije } from "../kopije.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import type { Potrosnja, PostavkeModela } from "../razgovor.ts";
import { type Modul, uskladiModule } from "../moduli.ts";
import { type Certifikat, type Crtez, type IshodPrijave, type Kopija, type Korisnik, type NovaPrijava, type NovaTvrtka, type ObrisaniKlijent, type ObrisaniKorisnik, type Odakle, type OdabranaPosta, type OdabraniPosrednik, Odbijeno, type OtvorenaPrijava, type PotpisniCertifikat, RAZINE, type Prikaz, type Razina, ROK_VRACANJA, type SadrzajKlijenta, type StanjeBaze, type StanjeKopija, type Tvrtka, type Ured, type ZapisBrisanja, type UpitTraga, type ZapisPrijave, type ZapisTraga } from "../ured.ts";
import { jeZakljucano, Kljuc, KLJUC_KOPIJE, otkljucaj, procitajKljuc, zakljucaj, zapisKljuca } from "../tajne.ts";
import { napraviZip, type Zip } from "../zip.ts";
import { type Baza, neispravna, otvoriBazu, uTransakciji } from "./baza.ts";
import { type Pohrana, zadana } from "./pohrana.ts";
import { SqliteKnjige } from "./knjige.ts";

export class SqliteUred implements Ured {
  readonly #db: Baza;
  readonly #mapa: string;
  readonly #otvorene = new Map<string, Baza>();
  readonly #pohrana: Pohrana;
  readonly #kljuc: Kljuc;
  #kopira = false;

  constructor(mapa: string, pohrana: Pohrana = zadana.pohrana(mapa)) {
    this.#mapa = mapa;
    this.#pohrana = pohrana;
    this.#kljuc = new Kljuc(mapa);
    mkdirSync(join(mapa, "tvrtke"), { recursive: true });
    try { this.#db = pohrana.otvori(join(mapa, "ured.sqlite"), "ured"); } catch (e) { pohrana.zatvori(); throw e; }
    try { this.#uskladiTajne(); } catch (e) { this.#db.close(); pohrana.zatvori(); throw e; }
    for (const { id } of this.#db.prepare("select id from tvrtka where obrisana is not null").all())
      try { this.#knjige(id as string); } catch (e) { console.error("Knjige obrisanog klijenta ne mogu se otvoriti:", (e as Error).message); }
  }

  #uskladiTajne(): void {
    const izKopije = join(this.#mapa, KLJUC_KOPIJE), prijasnji = procitajKljuc(izKopije);
    let promijenjeno = 0, necitljivo = 0;
    if (this.#pohrana.datoteke) this.#db.exec("pragma secure_delete = on");
    uTransakciji(this.#db, () => {
      for (const t of TAJNE) {
        const upis = this.#db.prepare(`update ${t.tablica} set ${t.stupac} = ? where ${t.kljuc} = ?`);
        for (const r of this.#db.prepare(`select ${t.kljuc} as id, ${t.mjesto} as mjesto, ${t.stupac} as v from ${t.tablica} where ${t.stupac} is not null`).all()) {
          const zapis = r.v as string, mjesto = `${t.tablica}:${r.mjesto}`, v = t.izvadi(zapis);
          if (v === undefined) continue;
          let izvorno: string | null = v;
          if (jeZakljucano(v)) {
            const nas = this.#kljuc.postojeci();
            if (nas && otkljucaj(nas, v, mjesto) !== null) continue;
            izvorno = prijasnji && otkljucaj(prijasnji, v, mjesto);
          }
          if (izvorno === null) { necitljivo++; continue; }
          upis.run(t.umetni(zapis, zakljucaj(this.#kljuc.zaPisanje(), izvorno, mjesto)), r.id!);
          promijenjeno++;
        }
      }
    });
    if (promijenjeno && this.#pohrana.datoteke) this.#db.exec("pragma wal_checkpoint(truncate)");
    if (prijasnji) rmSync(izKopije, { force: true });
    if (necitljivo) console.warn(`Spremljenih ključeva i lozinki koji se ne mogu pročitati: ${necitljivo}. Nedostaje datoteka s ključem za šifriranje, ${this.#kljuc.put}, ili ne pripada ovim podacima.`);
  }
  #zakljucaj(tekst: string, mjesto: string): string { return zakljucaj(this.#kljuc.zaPisanje(), tekst, mjesto); }
  #akoSeMoze(zakljucano: string, mjesto: string): string | null {
    try { return this.#kljuc.otkljucaj(zakljucano, mjesto); } catch (e) { console.error(`${mjesto}:`, (e as Error).message); return null; }
  }

  async dodajKorisnika(ime: string, vrsta: "osoba" | "agent", p?: NovaPrijava): Promise<string> {
    const id = randomUUID();
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into korisnik (id, ime, vrsta, korisnicko_ime, lozinka, administrator) values (?, ?, ?, ?, ?, ?)")
        .run(id, ime, vrsta, p?.korisnickoIme ?? null, p?.lozinka ?? null, p?.administrator ? 1 : 0);
    });
    return id;
  }

  async korisnici(): Promise<Korisnik[]> {
    return this.#db.prepare(`select ${KORISNIK} from korisnik k where za_osobu is null and obrisan is null order by ime`).all().map(uKorisnika);
  }

  async zaPrijavu(korisnickoIme: string): Promise<{ id: string; lozinka: string; dvokorak: { tajna: string | null } | null } | null> {
    const r = this.#db.prepare("select id, lozinka, dvokorak from korisnik where korisnicko_ime = ? and lozinka is not null").get(korisnickoIme) as { id: string; lozinka: string; dvokorak: string | null } | undefined;
    return r ? { ...r, dvokorak: r.dvokorak === null ? null : { tajna: this.#akoSeMoze(r.dvokorak, `korisnik:${r.id}`) } } : null;
  }

  async izmijeniKorisnika(id: string, p: { ime: string; korisnickoIme: string; administrator: boolean; oib?: string }): Promise<void> {
    uTransakciji(this.#db, () => {
      const { changes } = this.#db.prepare("update korisnik set ime = ?, korisnicko_ime = ?, administrator = ?, oib = ? where id = ? and vrsta = 'osoba' and obrisan is null")
        .run(p.ime, p.korisnickoIme, p.administrator ? 1 : 0, p.oib ?? null, id);
      if (!changes) throw new Prekrsaj("KN007", "Korisnik ne postoji");
      if (!this.#db.prepare("select 1 from korisnik where administrator = 1").get()) throw new Prekrsaj("KN004", "Ured mora imati barem jednog administratora");
      this.#db.prepare("update korisnik set ime = ? where za_osobu = ?").run(imePomocnika(p.ime), id);
    });
    const pomocnik = this.#db.prepare("select id from korisnik where za_osobu = ?").get(id)?.id as string | undefined;
    for (const t of this.#db.prepare("select id from tvrtka").all()) {
      const upis = this.#knjige(t.id as string).prepare("update korisnik set ime = ? where id = ? and ime <> ?");
      upis.run(p.ime, id, p.ime);
      if (pomocnik) upis.run(imePomocnika(p.ime), pomocnik, imePomocnika(p.ime));
    }
  }

  async obrisiKorisnika(id: string, obrisaoId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      if (id === obrisaoId) throw new Prekrsaj("KN004", "Vlastiti račun ne možete obrisati. To može drugi administrator.");
      const { changes } = this.#db.prepare("update korisnik set obrisan = ?, obrisao_id = ? where id = ? and za_osobu is null and obrisan is null").run(new Date().toISOString(), obrisaoId, id);
      if (!changes) throw new Prekrsaj("KN007", "Korisnik ne postoji");
      const svi = "(select id from korisnik where id = ?1 or za_osobu = ?1)";
      for (const t of ["sjednica", "prijava", "rezervni_kod", "pristup", "potpisni_certifikat"]) this.#db.prepare(`delete from ${t} where korisnik_id in ${svi}`).run(id);
      this.#db.prepare(`update kljuc set opozvan = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where opozvan is null and korisnik_id in ${svi}`).run(id);
      this.#db.prepare("update korisnik set korisnicko_ime = null, lozinka = null, dvokorak = null, administrator = 0, oib = null, eposta = null, eposta_promijenjena = null, slika = null, prikaz = '{}' where id = ?").run(id);
      if (!this.#db.prepare("select 1 from korisnik where administrator = 1").get()) throw new Prekrsaj("KN004", "Ured mora imati barem jednog administratora");
    });
  }

  async obrisaniKorisnici(): Promise<ObrisaniKorisnik[]> {
    return this.#db.prepare("select k.id, k.ime, k.vrsta, k.obrisan, o.ime as obrisao from korisnik k join korisnik o on o.id = k.obrisao_id where k.obrisan is not null order by k.obrisan desc").all() as any;
  }

  async spremiPrikaz(korisnikId: string, p: Prikaz): Promise<void> {
    this.#db.prepare("update korisnik set prikaz = json_patch(prikaz, ?) where id = ?").run(JSON.stringify(p), korisnikId);
  }

  async spremiSliku(korisnikId: string, s: Crtez | Uint8Array | null): Promise<void> {
    const oznaka = s instanceof Uint8Array ? `vlastita-${createHash("sha256").update(s).digest("hex").slice(0, 12)}` : s;
    this.#db.prepare("update korisnik set slika = ?, prikaz = json_patch(prikaz, ?) where id = ?").run(s instanceof Uint8Array ? s : null, JSON.stringify({ slika: oznaka }), korisnikId);
  }

  async slika(korisnikId: string): Promise<Uint8Array | null> {
    return (this.#db.prepare("select slika from korisnik where id = ?").get(korisnikId)?.slika as Uint8Array | null | undefined) ?? null;
  }

  async iskljuciModule(korisnikId: string, moduli: Modul[]): Promise<void> {
    if (!this.#db.prepare("update korisnik set iskljuceni = ? where id = ? and obrisan is null").run(JSON.stringify(moduli), korisnikId).changes) throw new Prekrsaj("KN007", "Korisnik ne postoji");
  }

  async promijeniLozinku(korisnikId: string, lozinka: string, osim = ""): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("update korisnik set lozinka = ? where id = ? and obrisan is null").run(lozinka, korisnikId);
      this.#db.prepare("delete from sjednica where korisnik_id = ? and otisak <> ?").run(korisnikId, osim);
    });
  }

  async spremiDvokorak(korisnikId: string, d: { tajna: string; korak: number; rezervni: string[] } | null): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#db.prepare("update korisnik set dvokorak = ?, dvokorak_zadnji = ? where id = ? and vrsta = 'osoba' and obrisan is null").run(d ? this.#zakljucaj(d.tajna, `korisnik:${korisnikId}`) : null, d?.korak ?? 0, korisnikId);
      this.#db.prepare("delete from rezervni_kod where korisnik_id = ?").run(korisnikId);
      const upis = this.#db.prepare("insert into rezervni_kod (korisnik_id, otisak) values (?, ?)");
      for (const o of d?.rezervni ?? []) upis.run(korisnikId, o);
    });
  }

  async iskoristiKorak(korisnikId: string, korak: number): Promise<boolean> {
    return this.#db.prepare("update korisnik set dvokorak_zadnji = ?1 where id = ?2 and dvokorak_zadnji < ?1").run(korak, korisnikId).changes > 0;
  }

  async iskoristiRezervni(korisnikId: string, otisak: string): Promise<boolean> {
    return this.#db.prepare("delete from rezervni_kod where korisnik_id = ? and otisak = ?").run(korisnikId, otisak).changes > 0;
  }

  async rezervnih(korisnikId: string): Promise<number> {
    return this.#db.prepare("select count(*) as n from rezervni_kod where korisnik_id = ?").get(korisnikId)!.n as number;
  }

  async otvoriSjednicu(otisak: string, korisnikId: string, istjece: number, odakle: Odakle = { uredjaj: "", adresa: null }): Promise<void> {
    const sada = Date.now();
    this.#db.prepare("delete from sjednica where istjece <= ?").run(sada);
    this.#db.prepare("insert into sjednica (otisak, korisnik_id, istjece, stvorena, koristena, uredjaj, adresa) values (?, ?, ?, ?, ?, ?, ?)").run(otisak, korisnikId, istjece, sada, sada, odakle.uredjaj, odakle.adresa);
  }

  async produljiSjednicu(otisak: string, sada: number, istjece: number): Promise<void> {
    this.#db.prepare("update sjednica set koristena = ?, istjece = ? where otisak = ?").run(sada, istjece, otisak);
  }

  async sjednice(korisnikId: string, sada: number): Promise<OtvorenaPrijava[]> {
    return this.#db.prepare("select otisak, stvorena, koristena, uredjaj, adresa from sjednica where korisnik_id = ? and istjece > ? order by koristena desc, stvorena desc").all(korisnikId, sada) as any;
  }

  async prekiniSjednice(korisnikId: string, koje: { otisak: string } | { osim: string }): Promise<void> {
    if ("otisak" in koje) this.#db.prepare("delete from sjednica where korisnik_id = ? and otisak = ?").run(korisnikId, koje.otisak);
    else this.#db.prepare("delete from sjednica where korisnik_id = ? and otisak <> ?").run(korisnikId, koje.osim);
  }

  async zabiljeziPrijavu(korisnikId: string | null, ishod: IshodPrijave, odakle: Odakle): Promise<void> {
    const obnova = ishod === "obnova";
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into prijava (korisnik_id, ishod, obnova, uredjaj, adresa) values (?, ?, ?, ?, ?)").run(korisnikId, obnova ? "lozinka" : ishod, obnova ? 1 : 0, odakle.uredjaj, odakle.adresa);
      this.#db.prepare("delete from prijava where kada < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 year')").run();
      if (!korisnikId) this.#db.prepare("delete from prijava where korisnik_id is null and id <= (select id from prijava where korisnik_id is null order by id desc limit 1 offset 1000)").run();
    });
  }

  async prijave(korisnikId: string | null, koliko: number): Promise<ZapisPrijave[]> {
    return this.#db.prepare("select p.id, p.kada, k.ime, case when p.obnova = 1 then 'obnova' else p.ishod end as ishod, p.uredjaj, p.adresa from prijava p left join korisnik k on k.id = p.korisnik_id where cast(?1 as text) is null or p.korisnik_id = ?1 order by p.id desc limit ?2").all(korisnikId, koliko) as any;
  }

  async sjednica(otisak: string, sada: number): Promise<{ korisnik: Korisnik; istjece: number; stvorena: number; koristena: number } | null> {
    const r = this.#db.prepare(`select ${KORISNIK}, s.istjece, s.stvorena, s.koristena from sjednica s join korisnik k on k.id = s.korisnik_id where s.otisak = ? and s.istjece > ? and k.obrisan is null`).get(otisak, sada);
    return r ? { korisnik: uKorisnika(r), istjece: r.istjece as number, stvorena: r.stvorena as number, koristena: r.koristena as number } : null;
  }

  async obrisiSjednicu(otisak: string): Promise<void> {
    this.#db.prepare("delete from sjednica where otisak = ?").run(otisak);
  }

  async poKljucu(otisak: string): Promise<Korisnik | null> {
    const r = this.#db.prepare(`select ${KORISNIK} from kljuc x join korisnik k on k.id = x.korisnik_id where x.otisak = ? and x.opozvan is null and k.obrisan is null`).get(otisak);
    if (!r) return null;
    this.#db.prepare("update kljuc set koristen = date('now') where otisak = ? and koristen is not date('now')").run(otisak);
    return uKorisnika(r);
  }

  async dodajKljuc(otisak: string, korisnikId: string): Promise<string> {
    const id = randomUUID();
    this.#db.prepare("insert into kljuc (id, otisak, korisnik_id) values (?, ?, ?)").run(id, otisak, korisnikId);
    return id;
  }

  async kljucevi() {
    return this.#db.prepare(`select x.id, x.korisnik_id as korisnikId, k.ime, k.osobni, x.stvoren, x.koristen from kljuc x join korisnik k on k.id = x.korisnik_id
      where x.opozvan is null order by x.stvoren desc`).all().map((r) => ({ ...r, osobni: r.osobni === 1 })) as any;
  }

  async dopustiOsobne(kljucId: string, dopusteno: boolean): Promise<void> {
    if (!this.#db.prepare("update korisnik set osobni = ? where vrsta = 'agent' and id = (select korisnik_id from kljuc where id = ? and opozvan is null)").run(dopusteno ? 1 : 0, kljucId).changes) throw new Prekrsaj("KN007", "Veza ne postoji");
  }

  async opozoviKljuc(id: string): Promise<void> {
    this.#db.prepare("update kljuc set opozvan = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = ? and opozvan is null").run(id);
  }

  async zabiljezi(t: { korisnikId: string; tvrtkaId: string | null; radnja: string; ulaz: string; greska: string | null; predmeti?: string[] }): Promise<void> {
    uTransakciji(this.#db, () => {
      const { id } = this.#db.prepare("insert into trag (korisnik_id, tvrtka_id, radnja, ulaz, greska) values (?, ?, ?, ?, ?) returning id").get(t.korisnikId, t.tvrtkaId, t.radnja, t.ulaz, t.greska)!;
      const p = this.#db.prepare("insert into trag_predmet values (?, ?)");
      for (const x of t.predmeti ?? []) p.run(id!, x);
    });
  }

  async zabiljeziOdluku(t: { korisnikId: string; tvrtkaId: string; radnja: string; ulaz: string; predmeti: string[] }): Promise<void> {
    const radio = this.#db.prepare("select 1 from trag_predmet p join trag g on g.id = p.trag_id join korisnik k on k.id = g.korisnik_id where p.predmet = ? and g.tvrtka_id = ? and k.vrsta = 'agent' limit 1");
    const predmeti = t.predmeti.filter((x) => radio.get(x, t.tvrtkaId));
    if (predmeti.length) await this.zabiljezi({ ...t, predmeti, greska: null });
  }

  async trag(u: UpitTraga): Promise<ZapisTraga[]> {
    const uvjeti: string[] = [], v: (string | number)[] = [], uz = (uvjet: string, x: string | number | string[] | undefined) => { if (x !== undefined) { uvjeti.push(uvjet); v.push(Array.isArray(x) ? JSON.stringify(x) : x); } };
    uz("g.tvrtka_id in (select value from json_each(?))", u.tvrtke ?? undefined);
    uz("(g.tvrtka_id is null or g.tvrtka_id not in (select value from json_each(?)))", u.osim);
    uz("g.kada >= ?", u.od);
    uz("g.kada < ?", u.do);
    uz("g.id < ?", u.prije);
    uz("k.vrsta = ?", u.tko);
    uz("(g.greska is null) = ?", u.uspjelo === undefined ? undefined : Number(u.uspjelo));
    uz("g.radnja in (select value from json_each(?))", u.samo);
    uz("g.radnja not in (select value from json_each(?))", u.bez);
    const redovi = this.#db.prepare(`select g.id, g.kada, k.ime, k.vrsta, g.tvrtka_id as tvrtkaId, t.naziv as tvrtka, g.radnja, g.ulaz, g.greska from trag g join korisnik k on k.id = g.korisnik_id
      left join tvrtka t on t.id = g.tvrtka_id ${uvjeti.length ? `where ${uvjeti.join(" and ")}` : ""} order by g.id desc limit ?`).all(...v, u.koliko) as any[];
    const predmeti = this.#db.prepare("select predmet from trag_predmet where trag_id = ?");
    const odluke = this.#db.prepare(`select d.radnja, k.ime, d.kada, count(*) as koliko from (
        select max(d.id) as id from trag_predmet p join trag_predmet q on q.predmet = p.predmet and q.trag_id > p.trag_id join trag d on d.id = q.trag_id join korisnik k on k.id = d.korisnik_id
        where p.trag_id = ? and d.tvrtka_id = ? and k.vrsta = 'osoba' group by p.predmet
      ) z join trag d on d.id = z.id join korisnik k on k.id = d.korisnik_id group by d.id, k.ime order by d.id desc`);
    return redovi.map((r) => ({ ...r, predmeti: predmeti.all(r.id).map((x) => x.predmet), odluke: r.vrsta === "agent" && r.tvrtkaId ? odluke.all(r.id, r.tvrtkaId) : [] }));
  }

  async model(): Promise<PostavkeModela | null> {
    const r = this.#db.prepare("select postavke from model").get();
    if (!r) return null;
    const p = JSON.parse(r.postavke as string) as PostavkeModela, kljuc = this.#akoSeMoze(p.kljuc, "model:1");
    return kljuc === null ? null : { ...p, kljuc };
  }

  async spremiModel(p: PostavkeModela | null): Promise<void> {
    if (p) this.#db.prepare("insert into model values (1, ?) on conflict (jedan) do update set postavke = excluded.postavke").run(JSON.stringify({ ...p, kljuc: this.#zakljucaj(p.kljuc, "model:1") }));
    else this.#db.exec("delete from model");
  }

  async zabiljeziPotrosnju(korisnikId: string, mjesec: string, p: Potrosnja): Promise<void> {
    this.#db.prepare(`insert into potrosnja values (?, ?, ?, ?, ?) on conflict (mjesec, korisnik_id) do update set
      ulaz = potrosnja.ulaz + excluded.ulaz, predmemorija = potrosnja.predmemorija + excluded.predmemorija, izlaz = potrosnja.izlaz + excluded.izlaz`).run(mjesec, korisnikId, p.ulaz, p.predmemorija, p.izlaz);
  }

  async potrosnja(mjesec: string): Promise<Potrosnja> {
    return this.#db.prepare("select coalesce(sum(ulaz), 0) as ulaz, coalesce(sum(predmemorija), 0) as predmemorija, coalesce(sum(izlaz), 0) as izlaz from potrosnja where mjesec = ?").get(mjesec) as any;
  }

  async pomocnik(osobaId: string, tvrtkaId: string): Promise<Korisnik> {
    this.#db.prepare("insert into korisnik (id, ime, vrsta, za_osobu) select ?, ime || ', razgovor', 'agent', id from korisnik where id = ? on conflict do nothing").run(randomUUID(), osobaId);
    const k = uKorisnika(this.#db.prepare(`select ${KORISNIK} from korisnik k where za_osobu = ?`).get(osobaId));
    this.#knjige(tvrtkaId).prepare("insert into korisnik (id, ime, vrsta) values (?, ?, 'agent') on conflict do nothing").run(k.id, k.ime);
    return k;
  }

  async dodajTvrtku(t: NovaTvrtka): Promise<string> {
    const id = randomUUID();
    const mapa = `${uIme(t.naziv)}-${id.slice(0, 8)}`;
    this.#oibNijeObrisan(t.oib);
    uTransakciji(this.#db, () => {
      this.#db.prepare("insert into tvrtka (id, naziv, oib, vrsta, mapa, testna, u_prijenosu) values (?, ?, ?, ?, ?, ?, ?)").run(id, t.naziv, t.oib ?? null, t.vrsta ?? "tvrtka", mapa, t.testna ? 1 : 0, t.uPrijenosu ? 1 : 0);
      mkdirSync(join(this.#mapa, "tvrtke", mapa, "dokumenti"), { recursive: true });
      const k = this.#pohrana.otvori(join(this.#mapa, "tvrtke", mapa, "knjige.sqlite"), "tvrtka");
      this.#otvorene.set(id, k);
      k.prepare("insert into tvrtka (jedna, id, naziv, oib) values (1, ?, ?, ?)").run(id, t.naziv, t.oib ?? null);
    });
    return id;
  }

  async izmijeniTvrtku(id: string, p: { naziv: string; oib?: string; iskljuceni?: Modul[] }): Promise<void> {
    this.#oibNijeObrisan(p.oib);
    uTransakciji(this.#db, () => {
      const { changes } = this.#db.prepare("update tvrtka set naziv = ?, oib = ?, iskljuceni = coalesce(?, iskljuceni) where id = ? and obrisana is null").run(p.naziv, p.oib ?? null, p.iskljuceni ? JSON.stringify(p.iskljuceni) : null, id);
      if (!changes) throw new Prekrsaj("KN007", "Klijent ne postoji");
      this.#knjige(id).prepare("update tvrtka set naziv = ?, oib = ?").run(p.naziv, p.oib ?? null);
    });
  }

  async odbaciUvoz(tvrtkaId: string): Promise<void> {
    const t = this.#db.prepare("select mapa, u_prijenosu from tvrtka where id = ?").get(tvrtkaId);
    if (!t) throw new Prekrsaj("KN007", "Klijent ne postoji");
    const obrisi = () => uTransakciji(this.#db, () => {
      this.#db.prepare("delete from pristup where tvrtka_id = ?").run(tvrtkaId);
      this.#db.prepare("delete from tvrtka where id = ?").run(tvrtkaId);
    });
    if (t.u_prijenosu) obrisi();
    else {
      const k = this.#knjige(tvrtkaId);
      k.exec("begin immediate");
      try {
        if (k.prepare("select 1 from temeljnica where uvoz is null union all select 1 from zakljucenje limit 1").get())
          throw new Prekrsaj("KN003", "U tvrtki se već knjiži pa se ne može obrisati");
        obrisi();
      } finally {
        k.exec("rollback");
      }
    }
    this.#makniKnjige(tvrtkaId, t.mapa as string);
    rmSync(join(this.#mapa, "tvrtke", t.mapa as string), { recursive: true, force: true });
  }

  #makniKnjige(tvrtkaId: string, mapa: string): string {
    const put = join(this.#mapa, "tvrtke", mapa, "knjige.sqlite");
    this.#otvorene.get(tvrtkaId)?.close();
    this.#otvorene.delete(tvrtkaId);
    this.#pohrana.ukloni(put);
    for (const n of ["", "-wal", "-shm"]) rmSync(put + n, { force: true });
    return put;
  }

  async preuzmiKnjige(tvrtkaId: string, k: { baza: string; dokumenti: string }): Promise<void> {
    const t = this.#db.prepare("select naziv, oib, mapa from tvrtka where id = ? and u_prijenosu = 1").get(tvrtkaId);
    if (!t) throw new Prekrsaj("KN003", "Knjige se mogu zamijeniti samo dok traje prijenos");
    const b = otvoriBazu(k.baza, "tvrtka");
    try {
      b.prepare("update tvrtka set id = ?, naziv = ?, oib = ?").run(tvrtkaId, t.naziv!, t.oib!);
      b.exec("pragma journal_mode = delete");
    } finally { b.close(); }
    this.#pohrana.izDatoteke(k.baza, this.#makniKnjige(tvrtkaId, t.mapa as string));
    await cp(k.dokumenti, join(this.#mapa, "tvrtke", t.mapa as string, "dokumenti"), { recursive: true });
  }

  async zavrsiPrijenos(tvrtkaId: string): Promise<void> {
    this.#db.prepare("update tvrtka set u_prijenosu = 0 where id = ?").run(tvrtkaId);
  }

  async odbaciPrekinute(): Promise<void> {
    for (const { id } of this.#db.prepare("select id from tvrtka where u_prijenosu = 1").all())
      try { await this.odbaciUvoz(id as string); } catch (e) { console.error("Prekinuti prijenos nije obrisan:", (e as Error).message); }
  }

  async trebaTestnu(): Promise<boolean> {
    return !this.#db.prepare("select 1 from testna_tvrtka").get();
  }

  async testnaDodana(): Promise<void> {
    this.#db.prepare("insert into testna_tvrtka values (1, ?)").run(new Date().toISOString());
  }

  async izbaciTestnu(korisnikId?: string): Promise<boolean> {
    const t = this.#db.prepare("select id, mapa from tvrtka where testna = 1").get() as { id: string; mapa: string } | undefined;
    if (!t) return false;
    const izvor = join(this.#mapa, "tvrtke", t.mapa), cilj = join(this.#mapa, `izbacena-${t.id}`);
    this.#ukloni(t.id, izvor, cilj, () => { if (korisnikId) this.#zapisiBrisanje(new Date().toISOString(), "trajno", t.id, korisnikId); },
      "Mapa testne tvrtke ne može se obrisati. Zatvorite programe koji je koriste pa pokušajte ponovno.");
    try { rmSync(cilj, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { console.error(`Mapa ${cilj} nije obrisana:`, (e as Error).message); }
    return true;
  }

  async smijeVan(tvrtkaId: string): Promise<void> {
    if (this.#db.prepare("select 1 from tvrtka where id = ? and testna = 1").get(tvrtkaId)) throw new Prekrsaj("KN003", "Testna tvrtka se ne spaja s Poreznom upravom ni s posrednicima");
  }

  #oibNijeObrisan(oib: string | undefined): void {
    if (oib && this.#db.prepare("select 1 from tvrtka where oib = ? and obrisana is not null").get(oib)) throw new Prekrsaj("KN008", "Klijent s tim OIB-om je među obrisanima. Vratite ga na ekranu Svi klijenti.");
  }

  async sadrzajKlijenta(tvrtkaId: string): Promise<SadrzajKlijenta> {
    return this.#knjige(this.#aktivna(tvrtkaId)).prepare(`select (select count(*) from temeljnica) as temeljnica, (select count(*) from racun) as racuna, (select count(*) from dokument) as dokumenata,
      (select min(datum) from temeljnica) as prvoKnjizenje, (select max(datum) from temeljnica) as zadnjeKnjizenje,
      (select count(*) from racun_fiskalni where jir is null) + (select count(*) from racun_eracun where stanje = 'ceka') as neposlano`).get() as any;
  }

  async obrisiKlijenta(tvrtkaId: string, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      const kada = new Date().toISOString();
      if (!this.#db.prepare("update tvrtka set obrisana = ? where id = ? and obrisana is null").run(kada, tvrtkaId).changes) throw new Prekrsaj("KN007", "Klijent ne postoji");
      this.#zapisiBrisanje(kada, "obrisan", tvrtkaId, korisnikId);
    });
  }

  async vratiKlijenta(tvrtkaId: string, korisnikId: string): Promise<void> {
    uTransakciji(this.#db, () => {
      this.#zapisiBrisanje(new Date().toISOString(), "vracen", tvrtkaId, korisnikId);
      if (!this.#db.prepare("update tvrtka set obrisana = null where id = ? and obrisana is not null").run(tvrtkaId).changes) throw new Prekrsaj("KN007", "Klijent nije među obrisanima");
    });
  }

  async smijeTrajno(tvrtkaId: string): Promise<void> {
    const t = this.#db.prepare("select obrisana from tvrtka where id = ?").get(tvrtkaId);
    if (!t?.obrisana) throw new Prekrsaj("KN007", "Klijent nije među obrisanima");
    if (Date.parse(t.obrisana as string) + ROK_VRACANJA > Date.now()) throw new Prekrsaj("KN003", "Klijent se može trajno obrisati tek 30 dana nakon brisanja");
  }

  async trajnoObrisiKlijenta(tvrtkaId: string, korisnikId: string): Promise<string | null> {
    await this.smijeTrajno(tvrtkaId);
    const kada = new Date().toISOString(), mapa = this.#db.prepare("select mapa from tvrtka where id = ?").get(tvrtkaId)!.mapa as string;
    const izvor = join(this.#mapa, "tvrtke", mapa), naziv = `${mapa}-${kada.slice(0, 10)}`, cilj = join(this.#mapa, "arhiva", naziv), ima = existsSync(izvor);
    mkdirSync(join(this.#mapa, "arhiva"), { recursive: true });
    this.#ukloni(tvrtkaId, izvor, cilj, () => this.#zapisiBrisanje(kada, "trajno", tvrtkaId, korisnikId, ima ? `arhiva/${naziv}` : null),
      "Mapa s knjigama ne može se premjestiti u arhivu. Zatvorite programe koji je koriste pa pokušajte ponovno.");
    return ima ? `arhiva/${naziv}` : null;
  }

  #ukloni(tvrtkaId: string, izvor: string, cilj: string, zapisi: () => void, zauzeto: string): void {
    const ima = existsSync(izvor), put = join(izvor, "knjige.sqlite"), prepis = !this.#pohrana.datoteke && ima && this.#pohrana.postoji(put);
    if (prepis) { rmSync(put, { force: true }); this.#pohrana.uDatoteku(this.#knjige(tvrtkaId), put); }
    this.#otvorene.get(tvrtkaId)?.close();
    this.#otvorene.delete(tvrtkaId);
    try {
      uTransakciji(this.#db, () => {
        zapisi();
        this.#db.prepare("delete from pristup where tvrtka_id = ?").run(tvrtkaId);
        this.#db.prepare(`update model set postavke = json_set(postavke, '$.tvrtke', json((select json_group_array(value) from json_each(postavke, '$.tvrtke') where value <> ?)))`).run(tvrtkaId);
        this.#db.prepare("delete from tvrtka where id = ?").run(tvrtkaId);
        if (ima) try { renameSync(izvor, cilj); } catch (e) { throw new Prekrsaj("KN003", zauzeto, { cause: e }); }
      });
    } catch (e) {
      if (ima && !existsSync(izvor) && existsSync(cilj)) renameSync(cilj, izvor);
      if (prepis) rmSync(put, { force: true });
      throw e;
    }
    if (prepis) this.#pohrana.ukloni(put);
  }

  #zapisiBrisanje(kada: string, radnja: ZapisBrisanja["radnja"], tvrtkaId: string, korisnikId: string, arhiva: string | null = null): void {
    this.#db.prepare(`insert into brisanje (kada, radnja, tvrtka_id, naziv, oib, korisnik_id, ime, arhiva)
      select ?, ?, t.id, t.naziv, t.oib, k.id, k.ime, ? from tvrtka t, korisnik k where t.id = ? and k.id = ? and k.vrsta = 'osoba'`).run(kada, radnja, arhiva, tvrtkaId, korisnikId).changes || nema();
  }

  async obrisani(): Promise<ObrisaniKlijent[]> {
    return this.#db.prepare("select id, naziv, vrsta, oib, obrisana from tvrtka where obrisana is not null order by obrisana desc").all()
      .map((t) => ({ ...t, trajnoOd: new Date(Date.parse(t.obrisana as string) + ROK_VRACANJA).toISOString() })) as any;
  }

  async povijestBrisanja(): Promise<ZapisBrisanja[]> {
    return this.#db.prepare("select id, kada, radnja, naziv, oib, ime, arhiva from brisanje order by id desc").all() as any;
  }

  async posta() {
    const r = this.#db.prepare("select postavke, promijenjena from posta").get();
    const t = r?.postavke ? this.#akoSeMoze(JSON.parse(r.postavke as string), "posta:1") : null;
    return { postavke: t && JSON.parse(t), promijenjena: (r?.promijenjena as string | null | undefined) ?? null };
  }

  async spremiPostu(p: OdabranaPosta | null, isto = false): Promise<void> {
    this.#db.prepare("insert into posta values (1, ?, null) on conflict (jedan) do update set postavke = excluded.postavke, promijenjena = coalesce(?, posta.promijenjena)")
      .run(p && JSON.stringify(this.#zakljucaj(JSON.stringify(p), "posta:1")), isto ? null : new Date().toISOString());
  }

  async spremiEpostu(korisnikId: string, adresa: string): Promise<void> {
    this.#db.prepare(`update korisnik set eposta = ?1, eposta_promijenjena = case when eposta = ?1 then eposta_promijenjena when exists (select 1 from korisnik where eposta is not null) then ?2 end where id = ?3`)
      .run(adresa, new Date().toISOString(), korisnikId);
  }

  async dajPristup(korisnikId: string, tvrtkaId: string, razina: Razina = "knjizi"): Promise<void> {
    const u = this.#db.prepare("select id, ime, vrsta from korisnik where id = ? and obrisan is null").get(korisnikId);
    if (!u) throw new Prekrsaj("KN007", "Korisnik ne postoji");
    this.#aktivna(tvrtkaId);
    if (u.vrsta === "agent" && razina === "knjizi") razina = "predlaze";
    this.#knjige(tvrtkaId).prepare("insert into korisnik (id, ime, vrsta) values (?, ?, ?) on conflict do nothing")
      .run(korisnikId, u.ime!, u.vrsta!);
    this.#db.prepare("insert into pristup (korisnik_id, tvrtka_id, razina) values (?, ?, ?) on conflict (korisnik_id, tvrtka_id) do update set razina = excluded.razina")
      .run(korisnikId, tvrtkaId, razina);
  }

  async oduzmiPristup(korisnikId: string, tvrtkaId: string): Promise<void> {
    this.#db.prepare("delete from pristup where korisnik_id = ? and tvrtka_id = ?").run(korisnikId, tvrtkaId);
  }

  async pristupi(): Promise<{ korisnikId: string; tvrtkaId: string; razina: Razina }[]> {
    return this.#db.prepare("select korisnik_id as korisnikId, tvrtka_id as tvrtkaId, razina from pristup").all() as any;
  }

  async sveTvrtke(): Promise<Omit<Tvrtka, "razina" | "nedostupni">[]> {
    return this.#db.prepare("select id, naziv, oib, vrsta, testna, iskljuceni from tvrtka where obrisana is null and u_prijenosu = 0 order by naziv").all().map((t) => ({ ...t, testna: t.testna === 1, iskljuceni: JSON.parse(t.iskljuceni as string) })) as any;
  }

  async tvrtke(korisnikId: string): Promise<Tvrtka[]> {
    return this.#db.prepare(
      `select t.id, t.naziv, t.oib, t.vrsta, t.testna, t.iskljuceni, k.iskljuceni as osobno, p.razina from tvrtka t join pristup p on p.tvrtka_id = t.id join korisnik k on k.id = p.korisnik_id
       where p.korisnik_id = ? and t.obrisana is null and t.u_prijenosu = 0 order by t.naziv`).all(korisnikId).map(({ osobno, ...t }) => {
      const iskljuceni: Modul[] = JSON.parse(t.iskljuceni as string);
      return { ...t, testna: t.testna === 1, iskljuceni, nedostupni: uskladiModule([...iskljuceni, ...JSON.parse(osobno as string)]) };
    }) as any;
  }

  async knjige(korisnikId: string, tvrtkaId: string, razina: Razina = "cita"): Promise<Knjige> {
    const p = this.#db.prepare("select p.razina, t.mapa from pristup p join tvrtka t on t.id = p.tvrtka_id where p.korisnik_id = ? and p.tvrtka_id = ? and t.obrisana is null").get(korisnikId, tvrtkaId);
    if (!p) throw new Odbijeno("Nemate pristup ovoj tvrtki");
    if (RAZINE.indexOf(razina) > RAZINE.indexOf(p.razina as Razina))
      throw new Odbijeno(p.razina === "cita" ? "U ovoj tvrtki imate pravo samo na pregled" : "U ovoj tvrtki smijete samo predlagati, a knjiži osoba");
    return new SqliteKnjige(this.#knjige(tvrtkaId), join(this.#mapa, "tvrtke", p.mapa as string, "dokumenti"));
  }

  async knjigeZaAldo(tvrtkaId: string): Promise<Knjige> {
    const k = this.#knjige(this.#aktivna(tvrtkaId)), { mapa } = this.#db.prepare("select mapa from tvrtka where id = ?").get(tvrtkaId) as { mapa: string };
    return new SqliteKnjige(k, join(this.#mapa, "tvrtke", mapa, "dokumenti"));
  }

  async certifikat(tvrtkaId: string): Promise<Certifikat | null> {
    const r = this.#db.prepare("select okolina, kljuc, certifikat, vlasnik, izdao, vrijedi_do as vrijediDo from certifikat where tvrtka_id = ?").get(tvrtkaId);
    return r ? this.#tekKadTreba(r, "kljuc", (z) => this.#kljuc.otkljucaj(z, `certifikat:${tvrtkaId}`)) : null;
  }

  async spremiCertifikat(tvrtkaId: string, c: Certifikat | null): Promise<void> {
    if (c) await this.smijeVan(tvrtkaId);
    uTransakciji(this.#db, () => {
      this.#db.prepare("delete from certifikat where tvrtka_id = ?").run(tvrtkaId);
      if (c) this.#db.prepare("insert into certifikat (tvrtka_id, okolina, kljuc, certifikat, vlasnik, izdao, vrijedi_do) values (?, ?, ?, ?, ?, ?, ?)").run(tvrtkaId, c.okolina, this.#zakljucaj(c.kljuc, `certifikat:${tvrtkaId}`), c.certifikat, c.vlasnik, c.izdao, c.vrijediDo);
    });
  }

  async fiskaliziraju(): Promise<string[]> {
    return this.#db.prepare("select c.tvrtka_id as id from certifikat c join tvrtka t on t.id = c.tvrtka_id where t.obrisana is null").all().map((r) => r.id as string);
  }

  async potpisniCertifikati(korisnikId: string): Promise<PotpisniCertifikat[]> {
    return this.#db.prepare("select id, nacin, pristup, lanac, otisak from potpisni_certifikat where korisnik_id = ?").all(korisnikId)
      .map((c) => this.#tekKadTreba({ ...c, lanac: JSON.parse(c.lanac as string) }, "pristup", (z) => JSON.parse(this.#kljuc.otkljucaj(JSON.parse(z), `potpisni_certifikat:${korisnikId}:${c.nacin}:${c.otisak}`))));
  }

  async dodajPotpisniCertifikat(korisnikId: string, c: Omit<PotpisniCertifikat, "id">): Promise<string> {
    return uTransakciji(this.#db, () => this.#db.prepare(`insert into potpisni_certifikat (id, korisnik_id, nacin, pristup, lanac, otisak) values (?, ?, ?, ?, ?, ?)
      on conflict (korisnik_id, nacin, otisak) do update set pristup = excluded.pristup, lanac = excluded.lanac returning id`)
      .get(randomUUID(), korisnikId, c.nacin, JSON.stringify(this.#zakljucaj(JSON.stringify(c.pristup), `potpisni_certifikat:${korisnikId}:${c.nacin}:${c.otisak}`)), JSON.stringify(c.lanac), c.otisak)!.id as string);
  }

  async ukloniPotpisniCertifikat(korisnikId: string, id: string): Promise<void> {
    this.#db.prepare("delete from potpisni_certifikat where id = ? and korisnik_id = ?").run(id, korisnikId);
  }

  async posrednik(tvrtkaId: string): Promise<OdabraniPosrednik | null> {
    const p = this.#db.prepare("select vrsta, okolina, pristup from posrednik where tvrtka_id = ?").get(tvrtkaId);
    return p ? this.#tekKadTreba(p, "pristup", (z) => JSON.parse(this.#kljuc.otkljucaj(JSON.parse(z), `posrednik:${tvrtkaId}`))) : null;
  }

  async spremiPosrednika(tvrtkaId: string, p: OdabraniPosrednik | null): Promise<void> {
    if (p) await this.smijeVan(tvrtkaId);
    if (p) this.#db.prepare("insert into posrednik values (?, ?, ?, ?) on conflict (tvrtka_id) do update set vrsta = excluded.vrsta, okolina = excluded.okolina, pristup = excluded.pristup").run(tvrtkaId, p.vrsta, p.okolina, JSON.stringify(this.#zakljucaj(JSON.stringify(p.pristup), `posrednik:${tvrtkaId}`)));
    else this.#db.prepare("delete from posrednik where tvrtka_id = ?").run(tvrtkaId);
  }

  async saljuERacune(): Promise<string[]> {
    return this.#db.prepare("select p.tvrtka_id as id from posrednik p join tvrtka t on t.id = p.tvrtka_id where t.obrisana is null").all().map((r) => r.id as string);
  }

  #tekKadTreba(o: any, polje: string, procitaj: (zapis: string) => unknown): any {
    const zapis = o[polje] as string;
    return Object.defineProperty({ ...o }, polje, { get: () => procitaj(zapis), enumerable: true });
  }

  async baza(): Promise<StanjeBaze> {
    return { naziv: this.#pohrana.naziv, velicina: this.#pohrana.velicina(this.#mapa), klijenata: this.#db.prepare("select count(*) as n from tvrtka").get()!.n as number };
  }

  async provjeriBazu(): Promise<{ klijent: string; greske: string[] }[]> {
    const nalaz: { klijent: string; greske: string[] }[] = [];
    for (const { id, naziv } of this.#db.prepare("select id, naziv from tvrtka order by naziv").all() as { id: string; naziv: string }[]) {
      let greske: string[];
      try { greske = await new SqliteKnjige(this.#knjige(id), "").provjeri(); } catch (e) {
        console.error(`Knjige klijenta ${naziv} ne mogu se otvoriti:`, (e as Error).message);
        greske = ["Knjige se ne mogu otvoriti"];
      }
      if (greske.length) nalaz.push({ klijent: naziv, greske });
      await new Promise(setImmediate);
    }
    return nalaz;
  }

  async kopije(): Promise<StanjeKopija> {
    const mapa = mapaKopija(this.#mapa);
    const zadnja = (existsSync(mapa) ? readdirSync(mapa) : []).filter((f) => KOPIJA.test(f)).map((f) => statSync(join(mapa, f))).sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
    return { mapa, zadnja: zadnja ? { kada: zadnja.mtime.toISOString(), velicina: zadnja.size } : null };
  }

  async napraviKopiju(lozinka: string): Promise<Kopija> {
    if (this.#kopira) throw new Prekrsaj("KN003", "Sigurnosna kopija već se izrađuje. Pričekajte da završi.");
    this.#kopira = true;
    let privremeno: string | undefined;
    try {
      const mapa = mapaKopija(this.#mapa), upozorenja: string[] = [];
      mkdirSync(mapa, { recursive: true });
      const put = slobodnaKopija(mapa), baze = (privremeno = mkdtempSync(join(mapa, ".izrada-")));
      const zip = join(baze, "kopija.zip");
      await napraviZip(zip, async (z) => {
        await z.dodaj("KAKO-VRATITI.txt", [KAKO_VRATITI]);
        const baza = async (naziv: string, u: string, prenesi: (cilj: string) => void) => {
          const cilj = join(baze, "baza.sqlite");
          rmSync(cilj, { force: true });
          prenesi(cilj);
          if (neispravna(cilj)) upozorenja.push(`Baza je oštećena, a kopirana je takva kakva jest: ${naziv}`);
          await z.dodajDatoteku(u, cilj);
        };
        const prenesi = (db: Baza) => (cilj: string) => this.#pohrana.uDatoteku(db, cilj);
        await baza("korisnici i klijenti", "ured.sqlite", prenesi(this.#db));
        const kljuc = this.#kljuc.postojeci();
        if (kljuc) await z.dodaj(KLJUC_KOPIJE, [zapisKljuca(kljuc)]);
        for (const t of this.#db.prepare("select id, naziv, mapa from tvrtka order by naziv").all() as { id: string; naziv: string; mapa: string }[]) {
          const izvor = join(this.#mapa, "tvrtke", t.mapa), u = `tvrtke/${t.mapa}`;
          if (!this.#db.prepare("select 1 from tvrtka where id = ?").get(t.id)) continue;
          let knjige: Baza | undefined;
          try { knjige = this.#knjige(t.id); } catch (e) {
            console.error(`Knjige klijenta ${t.naziv} ne mogu se otvoriti:`, (e as Error).message);
            upozorenja.push(`Knjige klijenta ${t.naziv} ne mogu se otvoriti. Datoteke su kopirane takve kakve jesu.`);
          }
          if (knjige) await baza(t.naziv, `${u}/knjige.sqlite`, prenesi(knjige));
          await dodajMapu(z, izvor, u, (f) => !knjige || !/^knjige\.sqlite(-wal|-shm|-journal)?$/.test(f));
        }
        await dodajMapu(z, join(this.#mapa, "arhiva"), "arhiva");
      });
      return { naziv: basename(put), put, velicina: await zakljucajDatoteku(zip, put, lozinka), upozorenja };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOSPC" || (e as { errcode?: number }).errcode === PUN_DISK) throw new Prekrsaj("KN003", "Na disku nema dovoljno mjesta za sigurnosnu kopiju", { cause: e });
      throw e;
    } finally {
      this.#kopira = false;
      if (privremeno) try { rmSync(privremeno, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { console.error(`Mapa ${privremeno} nije obrisana:`, (e as Error).message); }
    }
  }

  async zatvori(): Promise<void> {
    for (const k of this.#otvorene.values()) k.close();
    this.#otvorene.clear();
    this.#db.close();
    this.#pohrana.zatvori();
  }

  #aktivna(tvrtkaId: string): string {
    if (!this.#db.prepare("select 1 from tvrtka where id = ? and obrisana is null").get(tvrtkaId)) throw new Prekrsaj("KN007", "Klijent ne postoji");
    return tvrtkaId;
  }

  #knjige(tvrtkaId: string): Baza {
    let k = this.#otvorene.get(tvrtkaId);
    if (!k) {
      const t = this.#db.prepare("select mapa from tvrtka where id = ?").get(tvrtkaId);
      if (!t) throw new Error("Tvrtka ne postoji");
      const put = join(this.#mapa, "tvrtke", t.mapa as string, "knjige.sqlite");
      if (!this.#pohrana.postoji(put)) throw new Error(`Nema datoteke s knjigama: ${put}`);
      k = this.#pohrana.otvori(put, "tvrtka");
      if (k.prepare("select id from tvrtka").get()?.id !== tvrtkaId) {
        k.close();
        throw new Error("Datoteka pripada drugoj tvrtki");
      }
      this.#otvorene.set(tvrtkaId, k);
    }
    return k;
  }
}

const PUN_DISK = 13;
const KOPIJA = /^aldo-kopija-.*\.zip(\.age)?$/;
const slobodnaKopija = (mapa: string) => `${slobodanPut(join(mapa, `aldo-kopija-${vrijemeKopije()}`), `.zip${NASTAVAK}`)}.zip${NASTAVAK}`;

const cijelo = { izvadi: (z: string): string | undefined => z, umetni: (_: string, v: string) => v };
const json = { izvadi: (z: string): string | undefined => { const v: unknown = JSON.parse(z); return typeof v === "string" ? v : z; }, umetni: (_: string, v: string) => JSON.stringify(v) };
const TAJNE = [
  { tablica: "korisnik", stupac: "dvokorak", kljuc: "id", mjesto: "id", ...cijelo },
  { tablica: "certifikat", stupac: "kljuc", kljuc: "tvrtka_id", mjesto: "tvrtka_id", ...cijelo },
  { tablica: "posrednik", stupac: "pristup", kljuc: "tvrtka_id", mjesto: "tvrtka_id", ...json },
  { tablica: "potpisni_certifikat", stupac: "pristup", kljuc: "id", mjesto: "korisnik_id || ':' || nacin || ':' || otisak", ...json },
  { tablica: "posta", stupac: "postavke", kljuc: "jedan", mjesto: "jedan", ...json },
  { tablica: "model", stupac: "postavke", kljuc: "jedan", mjesto: "jedan", izvadi: (z: string): string | undefined => JSON.parse(z).kljuc, umetni: (z: string, v: string) => JSON.stringify({ ...JSON.parse(z), kljuc: v }) },
];
const KAKO_VRATITI = `ALDO, SIGURNOSNA KOPIJA

Ovo je otključan sadržaj kopije. U njemu su svi klijenti, dokumenti i ključevi za povezane usluge, pa ga čuvajte kao lozinku.

Najlakše se vraća u samom Aldu: na prvom ekranu novog Alda odaberite "Već imam Aldo, vrati iz kopije".

Ručno:

1. Ugasite Aldo.
2. Pronađite mapu s podacima. Na ekranu "O aplikaciji" piše kao "Mapa s podacima".
   Ako ondje već ima podataka, mapu preimenujte, a nemojte je brisati.
3. Napravite novu praznu mapu istog naziva i u nju raspakirajte cijelu ovu datoteku.
   Datoteka ured.sqlite mora biti izravno u toj mapi.
4. Pokrenite Aldo, iste ili novije verzije, i prijavite se.

Sve što je upisano nakon izrade kopije ostaje samo u preimenovanoj mapi.
`.replaceAll("\n", "\r\n");

async function dodajMapu(z: Zip, izvor: string, u: string, uzmi: (put: string) => boolean = () => true): Promise<void> {
  if (!existsSync(izvor)) return;
  for (const d of readdirSync(izvor, { withFileTypes: true, recursive: true })) {
    const put = join(d.parentPath, d.name), naziv = put.slice(izvor.length + 1).replaceAll("\\", "/");
    if (d.isFile() && uzmi(naziv)) await z.dodajDatoteku(`${u}/${naziv}`, put);
  }
}

const imePomocnika = (osoba: string) => `${osoba}, razgovor`;
const KORISNIK = "k.id, k.ime, k.vrsta, k.korisnicko_ime as korisnickoIme, k.administrator, k.iskljuceni, k.prikaz, k.oib, k.eposta, k.eposta_promijenjena, k.osobni, k.dvokorak is not null as dvokorak";
const uKorisnika = (r: any): Korisnik => ({ id: r.id, ime: r.ime, vrsta: r.vrsta, korisnickoIme: r.korisnickoIme, administrator: r.administrator === 1, iskljuceni: JSON.parse(r.iskljuceni), prikaz: JSON.parse(r.prikaz), ...(r.oib ? { oib: r.oib } : {}), ...(r.eposta ? { eposta: r.eposta } : {}), ...(r.eposta_promijenjena ? { epostaPromijenjena: r.eposta_promijenjena } : {}), ...(r.dvokorak ? { dvokorak: true } : {}), ...(r.osobni ? { osobni: true } : {}) });
const nema = (): never => { throw new Prekrsaj("KN007", "Klijent ili korisnik ne postoji"); };

const uIme = (t: string) =>
  t.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "tvrtka";
