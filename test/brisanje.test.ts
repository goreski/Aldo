import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hono } from "hono";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { POSTE } from "../src/server/posta/index.ts";
import type { Poruka, Posta } from "../src/server/posta/posta.ts";
import { smtp } from "../src/server/posta/smtp.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { naPostgresu } from "./postgres.ts";

const LOZINKA = "duga lozinka za probu", DAN = 86_400_000, NAZIV = "Primjer d.o.o.", TAJNA = "lozinka-poste";
let mapa: string, ured: SqliteUred, app: Hono, sef: string, id: string, poslano: (Poruka & { posluzitelj: string })[], pada = false;

const proba: Posta = {
  naziv: "Proba", polja: [{ ime: "posluzitelj", naziv: "Poslužitelj" }, { ime: "lozinka", naziv: "Lozinka", tajno: true }],
  provjeri: async (p) => { if (p.lozinka !== TAJNA) throw new Error("535 prijava nije uspjela"); },
  posalji: async (p, x) => { if (pada) throw new Error("veza je pukla"); poslano.push({ ...x, posluzitelj: p.posluzitelj! }); },
};

const zovi = async (put: string, tijelo?: unknown, kolacic = sef) => {
  const r = await app.request(`http://aldo.test/api/v1${put}`, { method: tijelo === undefined ? "GET" : "POST", headers: { "content-type": "application/json", host: "aldo.test", cookie: kolacic }, body: tijelo === undefined ? undefined : JSON.stringify(tijelo) });
  return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
};
const prijavi = async (korisnickoIme: string) => (await zovi("/prijava", { korisnickoIme, lozinka: LOZINKA }, "")).kolacic;
const kod = () => /Kod: (\d{4} \d{4})/.exec(poslano.at(-1)!.tekst)![1]!;
const postaviPostu = (x: object = {}, kolacic = sef) => zovi("/posta", { mojaLozinka: LOZINKA, vrsta: "proba", pristup: { posluzitelj: "a", lozinka: TAJNA }, ...x }, kolacic);
const potvrdiAdresu = async (adresa: string, kolacic = sef) => {
  expect((await zovi("/ja/eposta", { adresa, mojaLozinka: LOZINKA }, kolacic)).status).toBe(200);
  expect((await zovi("/ja/eposta/potvrdi", { adresa, kod: kod() }, kolacic)).status).toBe(200);
};
const zatrazi = (x: object = {}, kolacic = sef) => zovi(`/tvrtke/${id}/brisanje`, { naziv: NAZIV, lozinka: LOZINKA, ...x }, kolacic);
const potvrdi = (k = kod(), kolacic = sef) => zovi(`/tvrtke/${id}/brisanje/potvrdi`, { kod: k }, kolacic);
const obrisi = async () => { expect((await zatrazi()).status).toBe(200); expect((await potvrdi()).status).toBe(200); };
const noviAdmin = async (ime: string) => { await zovi("/korisnici", { ime, korisnickoIme: ime, lozinka: LOZINKA, administrator: true, mojaLozinka: LOZINKA }); return prijavi(ime); };
const prodi = async (ms: number) => { vi.setSystemTime(Date.now() + ms); sef = await prijavi("sef"); };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  [poslano, pada, POSTE.proba] = [[], false, proba];
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  const a = await aplikacija(ured);
  app = a.app;
  sef = (await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA }, "")).kolacic;
  id = (await zovi("/tvrtke", { naziv: NAZIV, oib: "12345678903" })).json.id;
});
afterEach(async () => {
  vi.useRealTimers();
  delete POSTE.proba;
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("bez e-pošte i potvrđene adrese brisanje se ne može ni zatražiti", async () => {
  expect((await zovi(`/tvrtke/${id}/brisanje`)).json.zapreka).toEqual({ razlog: "posta" });
  expect((await zatrazi()).status).toBe(403);
  expect((await postaviPostu({ mojaLozinka: "kriva" })).status).toBe(403);
  expect((await postaviPostu({ pristup: { posluzitelj: "a", lozinka: "x" } })).json.poruka).toContain("535");
  expect((await postaviPostu()).status).toBe(200);
  expect((await zovi(`/tvrtke/${id}/brisanje`)).json.zapreka).toEqual({ razlog: "adresa" });
  expect((await zatrazi()).json.poruka).toContain("Prvo potvrdite svoju adresu");
  expect((await potvrdi("1234 5678")).status).toBe(403);
  expect(JSON.stringify((await zovi("/posta")).json)).not.toContain(TAJNA);
  expect((await zovi("/tvrtke")).json).toHaveLength(1);
}, 20_000);

test("briše samo administrator, uz točan naziv, lozinku i kod", async () => {
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  const { json: ana } = await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA }), kolacic = await prijavi("ana");
  await zovi(`/korisnici/${ana.id}/pristup`, { tvrtkaId: id, razina: "knjizi" });
  for (const [put, tijelo] of [[`/tvrtke/${id}/brisanje`, undefined], [`/tvrtke/${id}/brisanje`, { naziv: NAZIV, lozinka: LOZINKA }], [`/tvrtke/${id}/brisanje/potvrdi`, { kod: "1" }], ["/obrisani", undefined], [`/obrisani/${id}/vrati`, {}], ["/posta", undefined], ["/ja/eposta", { adresa: "ana@example.com", mojaLozinka: LOZINKA }]] as const)
    expect((await zovi(put, tijelo, kolacic)).status, put).toBe(403);

  const prije = poslano.length;
  expect((await zatrazi({ naziv: "primjer d.o.o." })).json.poruka).toBe("Upisani naziv nije jednak nazivu klijenta");
  expect((await zatrazi({ lozinka: "kriva" })).json.poruka).toBe("Lozinka nije ispravna");
  expect(poslano).toHaveLength(prije);
  expect((await zatrazi()).json).toEqual({ eposta: "sef@example.com", minuta: 10 });
  expect(poslano.at(-1)).toMatchObject({ prima: "sef@example.com", tekst: expect.stringContaining(NAZIV) });
  const pravi = kod(), krivi = pravi === "0000 0000" ? "1" : "0000 0000";
  expect((await potvrdi(krivi)).json.poruka).toBe("Kod nije ispravan");
  expect((await zovi("/tvrtke")).json).toHaveLength(1);
  expect((await potvrdi(pravi)).status).toBe(200);
  expect((await zovi("/tvrtke")).json).toEqual([]);
  expect((await zovi("/tvrtke", undefined, kolacic)).json).toEqual([]);
  expect((await potvrdi(pravi)).status).toBe(422);
}, 20_000);

test("agent brisanje ne vidi i ne može pozvati", async () => {
  const { json: { kljuc } } = await zovi("/veze", { ime: "Claude", tvrtke: [id], razina: "predlaze", mojaLozinka: LOZINKA });
  const alat = async (put: string, tijelo?: object) => { const r = await app.request(`http://aldo.test/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { authorization: `Bearer ${kljuc}`, "content-type": "application/json" }, body: tijelo && JSON.stringify(tijelo) }); return { status: r.status, tekst: await r.text() }; };
  expect((await alat("/alati")).tekst).not.toMatch(/brisanj|obrisani|trajno_|posta_|eposta/);
  expect((await alat("/alati/brisanje_zatrazi", { tvrtkaId: id, naziv: NAZIV, lozinka: LOZINKA })).tekst).toContain("samo administrator");
  expect((await alat(`/tvrtke/${id}/brisanje`, { naziv: NAZIV, lozinka: LOZINKA })).status).toBe(401);
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  await obrisi();
  expect(JSON.parse((await alat("/alati/tvrtke_popis", {})).tekst)).toEqual([]);
  expect((await alat("/alati/konta_popis", { tvrtkaId: id })).status).toBe(403);
}, 20_000);

test("kod vrijedi za jednu radnju i jednog klijenta, deset minuta i pet pokušaja, a slanja su ograničena", async () => {
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  const drugi = (await zovi("/tvrtke", { naziv: "Drugi" })).json.id;
  await zatrazi();
  expect((await zovi(`/tvrtke/${drugi}/brisanje/potvrdi`, { kod: kod() })).status).toBe(403);
  const prvi = kod();
  await zatrazi();
  if (prvi !== kod()) expect((await potvrdi(prvi)).status).toBe(403);
  vi.setSystemTime(Date.now() + 11 * 60_000);
  expect((await potvrdi()).json.poruka).toBe("Kod više ne vrijedi. Zatražite novi.");
  await zatrazi();
  const krivi = kod() === "0000 0000" ? "1" : "0000 0000";
  for (let i = 0; i < 5; i++) await potvrdi(krivi);
  expect((await potvrdi()).status).toBe(403);
  await zatrazi();
  expect((await zatrazi()).status).toBe(429);
  expect((await zovi("/tvrtke")).json).toHaveLength(2);
}, 30_000);

test("kad pošta padne, kod ne postoji i ništa se ne briše", async () => {
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  pada = true;
  expect((await zatrazi()).json.poruka).toContain("veza je pukla");
  expect((await potvrdi("1234 5678")).json.poruka).toBe("Kod više ne vrijedi. Zatražite novi.");
  expect((await zovi("/tvrtke")).json).toHaveLength(1);
}, 20_000);

test("nova adresa, nova pošta i novi administrator čekaju 24 sata, a ostali dobiju obavijest", async () => {
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  const uljez = await noviAdmin("uljez");
  await potvrdiAdresu("uljez@example.com", uljez);
  expect(poslano.filter((p) => p.predmet === "Aldo: nova adresa za potvrde").map((p) => p.prima)).toEqual(expect.arrayContaining(["sef@example.com"]));
  expect((await zatrazi({}, uljez)).json.poruka).toContain("nedavno su promijenjene");
  expect((await zovi(`/tvrtke/${id}/brisanje`)).json.zapreka).toBeNull();

  await postaviPostu({ pristup: { posluzitelj: "a" } });
  expect((await zovi(`/tvrtke/${id}/brisanje`)).json.zapreka).toBeNull();
  expect((await postaviPostu({ pristup: { posluzitelj: "b" } })).json.poruka).toBe("Nedostaje podatak: Lozinka");
  await postaviPostu({ pristup: { posluzitelj: "b", lozinka: TAJNA } });
  expect(poslano.at(-1)).toMatchObject({ predmet: "Aldo: promijenjeno slanje e-pošte", posluzitelj: "a" });
  expect((await zovi(`/tvrtke/${id}/brisanje`)).json.zapreka.razlog).toBe("odgoda");
  await zovi("/posta/iskljuci", { mojaLozinka: LOZINKA });
  await postaviPostu();
  expect((await zatrazi()).status).toBe(403);
  await prodi(DAN + 60_000);
  expect((await zatrazi()).status).toBe(200);
}, 30_000);

test("obrisani klijent vraća se sa svim knjigama i pravima, a sve je zapisano", async () => {
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  await zovi(`/tvrtke/${id}/konta`, { konta: [{ broj: "1000", naziv: "Račun" }, { broj: "7510", naziv: "Prihod" }] });
  expect((await zovi(`/tvrtke/${id}/temeljnice`, { datum: "2026-12-10", opis: "a", isprava: "a", stavke: [{ konto: "1000", duguje: 100 }, { konto: "7510", potrazuje: 100 }] })).status).toBe(200);
  const bilanca = `/tvrtke/${id}/bruto-bilanca?od=2026-01-01&do=2027-12-31`, prije = (await zovi(bilanca)).json;
  await ured.spremiPosrednika(id, { vrsta: "mer", okolina: "test", pristup: {} });
  await obrisi();
  expect(poslano.at(-1)!.predmet).toBe("Aldo: klijent je obrisan");
  expect((await zovi(bilanca)).status).toBe(403);
  expect((await zovi(`/tvrtke/${id}`, { naziv: "X", iskljuceni: [] })).status).toBe(422);
  await expect(ured.knjigeZaAldo(id)).rejects.toThrow("Klijent ne postoji");
  expect(await ured.saljuERacune()).toEqual([]);
  expect((await zovi("/tvrtke", { naziv: "Novi", oib: "12345678903" })).json.poruka).toContain("među obrisanima");
  await ured.zatvori();
  ured = new SqliteUred(mapa);
  app = (await aplikacija(ured)).app;
  expect((await zovi("/obrisani")).json.klijenti).toMatchObject([{ id, naziv: NAZIV }]);
  expect((await zovi(`/obrisani/${id}/vrati`, {})).status).toBe(200);
  expect((await zovi(bilanca)).json).toEqual(prije);
  expect((await zovi(`/tvrtke/${id}/brisanje`)).json.sadrzaj).toMatchObject({ temeljnica: 1, prvoKnjizenje: "2026-12-10", neposlano: 0 });
  expect(await ured.saljuERacune()).toEqual([id]);
  expect((await zovi("/obrisani")).json).toMatchObject({ klijenti: [], povijest: [{ radnja: "vracen", ime: "Šef" }, { radnja: "obrisan", naziv: NAZIV, oib: "12345678903" }] });
}, 20_000);

test("trajno tek nakon 30 dana i uz novi kod, a datoteke ostaju u arhivi", async () => {
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  const trajno = (x: object = {}) => zovi(`/obrisani/${id}/trajno`, { naziv: NAZIV, lozinka: LOZINKA, ...x });
  expect((await trajno()).json.poruka).toBe("Klijent nije među obrisanima");
  await ured.spremiModel({ adresa: "https://x.test/v1", model: "m", kljuc: "k", granica: 1e6, tvrtke: [id, "druga"] });
  await zatrazi();
  const stari = kod();
  await potvrdi(stari);
  await prodi(29 * DAN);
  expect((await trajno()).json.poruka).toContain("tek 30 dana");
  await prodi(DAN);
  expect((await trajno({ naziv: "x" })).status).toBe(422);
  expect((await trajno()).status).toBe(200);
  expect((await zovi(`/obrisani/${id}/trajno/potvrdi`, { kod: stari === kod() ? "1" : stari })).status).toBe(403);
  const r = await zovi(`/obrisani/${id}/trajno/potvrdi`, { kod: kod() });
  expect(r.json.arhiva).toMatch(/^arhiva\/primjer-d-o-o-/);
  expect(readdirSync(join(mapa, r.json.arhiva)).sort()).toEqual(["dokumenti", "knjige.sqlite"]);
  expect(existsSync(join(mapa, "tvrtke"))).toBe(true);
  expect(readdirSync(join(mapa, "tvrtke"))).toEqual([]);
  expect((await ured.model())!.tvrtke).toEqual(["druga"]);
  expect((await zovi(`/obrisani/${id}/vrati`, {})).status).toBe(422);
  expect((await zovi("/obrisani")).json).toMatchObject({ klijenti: [], povijest: [{ radnja: "trajno", arhiva: r.json.arhiva }, { radnja: "obrisan" }] });
  expect((await zovi("/tvrtke", { naziv: NAZIV, oib: "12345678903" })).status).toBe(200);
}, 20_000);

test("kad se mapa ne može premjestiti, klijent ostaje među obrisanima", async () => {
  const ja = (await ured.korisnici())[0]!.id, m = readdirSync(join(mapa, "tvrtke"))[0]!;
  await ured.obrisiKlijenta(id, ja);
  vi.setSystemTime(Date.now() + 31 * DAN);
  writeFileSync(join(mapa, "arhiva"), "");
  await expect(ured.trajnoObrisiKlijenta(id, ja)).rejects.toThrow();
  expect([existsSync(join(mapa, "tvrtke", m)), existsSync(join(mapa, "tvrtke", m, "knjige.sqlite"))]).toEqual([true, !naPostgresu]);
  expect((await ured.obrisani()).map((t) => t.id)).toEqual([id]);
  await ured.vratiKlijenta(id, ja);
  expect(await ured.sadrzajKlijenta(id)).toMatchObject({ temeljnica: 0 });
});

test("obrisani korisnik odmah gubi sve, a ime ostaje u knjigama", async () => {
  await postaviPostu();
  await potvrdiAdresu("sef@example.com");
  const ana = await noviAdmin("ana"), anaId = (await zovi("/sjednica", undefined, ana)).json.korisnik.id, ja = (await zovi("/sjednica")).json.korisnik.id;
  await potvrdiAdresu("ana@example.com", ana);
  await zovi(`/korisnici/${anaId}/pristup`, { tvrtkaId: id, razina: "knjizi" });
  await zovi(`/tvrtke/${id}/konta`, { konta: [{ broj: "1000", naziv: "Račun" }, { broj: "7510", naziv: "Prihod" }] });
  expect((await zovi(`/tvrtke/${id}/temeljnice`, { datum: "2026-12-10", opis: "a", isprava: "a", stavke: [{ konto: "1000", duguje: 100 }, { konto: "7510", potrazuje: 100 }] }, ana)).status).toBe(200);
  await ured.pomocnik(anaId, id);
  const obrisi = (tko: string, x: object = {}, kolacic = sef) => zovi(`/korisnici/${tko}/obrisi`, { mojaLozinka: LOZINKA, ...x }, kolacic);
  expect((await obrisi(anaId, { mojaLozinka: "kriva" })).json.poruka).toBe("Lozinka nije ispravna");
  expect((await obrisi(ja)).json.poruka).toContain("Vlastiti račun");
  expect((await zovi("/tvrtke", undefined, ana)).status).toBe(200);
  expect((await obrisi(anaId)).status).toBe(200);
  expect(poslano.filter((p) => p.predmet === "Aldo: korisnik je obrisan").map((p) => p.prima).sort()).toEqual(["ana@example.com", "sef@example.com"]);

  expect((await zovi("/tvrtke", undefined, ana)).status).toBe(401);
  expect((await zovi("/prijava", { korisnickoIme: "ana", lozinka: LOZINKA }, "")).status).toBe(401);
  await ured.otvoriSjednicu("otisak", anaId, Date.now() + DAN);
  expect(await ured.sjednica("otisak", Date.now())).toBeNull();
  expect((await zovi(`/korisnici/${anaId}/pristup`, { tvrtkaId: id, razina: "knjizi" })).status).toBe(422);
  expect((await zovi(`/korisnici/${anaId}`, { ime: "X", korisnickoIme: "ana", administrator: true })).status).toBe(422);
  expect((await obrisi(anaId)).status).toBe(422);
  const popis = (await zovi("/korisnici")).json;
  expect(popis.korisnici.map((k: any) => k.id)).toEqual([ja]);
  expect(popis.obrisani).toMatchObject([{ id: anaId, ime: "ana", obrisao: "Šef" }]);
  expect(popis.pristupi.filter((p: any) => p.korisnikId === anaId)).toEqual([]);
  expect((await zovi(`/tvrtke/${id}/temeljnice?od=2026-01-01&do=2026-12-31`)).json.temeljnice[0].odobrio).toBe("ana");
  expect((await zovi("/korisnici", { ime: "Nova Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA })).status).toBe(200);
}, 30_000);

test("obrisanom agentu ključ prestaje vrijediti, a briše samo administrator", async () => {
  const { json: { kljuc } } = await zovi("/veze", { ime: "Claude", tvrtke: [id], razina: "predlaze", mojaLozinka: LOZINKA }), agent = (await ured.korisnici()).find((k) => k.vrsta === "agent")!.id;
  const alati = async () => (await app.request("http://aldo.test/api/v1/alati", { headers: { authorization: `Bearer ${kljuc}` } })).status;
  await zovi("/korisnici", { ime: "Iva", korisnickoIme: "iva", lozinka: LOZINKA, mojaLozinka: LOZINKA });
  expect((await zovi(`/korisnici/${agent}/obrisi`, { mojaLozinka: LOZINKA }, await prijavi("iva"))).status).toBe(403);
  expect(await alati()).toBe(200);
  expect((await zovi(`/korisnici/${agent}/obrisi`, { mojaLozinka: LOZINKA })).status).toBe(200);
  expect(await alati()).toBe(401);
  expect((await zovi("/veze")).json.kljucevi).toEqual([]);
}, 20_000);

test("dva administratora ne mogu istodobno obrisati jedan drugoga", async () => {
  const ja = (await ured.korisnici())[0]!.id, drugi = await ured.dodajKorisnika("Drugi", "osoba", { korisnickoIme: "drugi", lozinka: "x", administrator: true });
  await ured.obrisiKorisnika(drugi, ja);
  await expect(ured.obrisiKorisnika(ja, drugi)).rejects.toThrow("barem jednog administratora");
  expect((await ured.korisnici()).map((k) => k.id)).toEqual([ja]);
});

test("SMTP: šalje običan tekst, a bez TLS-a ne radi osim na istom računalu", async () => {
  let primljeno = "", podaci = false;
  const s: Server = createServer((c) => {
    c.write("220 proba\r\n");
    c.on("data", (d) => {
      for (const red of d.toString().split("\r\n").filter((x) => x || podaci)) {
        if (podaci) { primljeno += `${red}\n`; if (red === ".") { podaci = false; c.write("250 ok\r\n"); } continue; }
        if (/^DATA/i.test(red)) { podaci = true; c.write("354 dalje\r\n"); } else if (/^QUIT/i.test(red)) c.end("221 bok\r\n"); else c.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((da) => s.listen(0, "127.0.0.1", da));
  const p = { posluzitelj: "127.0.0.1", vrata: String((s.address() as { port: number }).port), posiljatelj: "aldo@example.com" };
  try {
    await smtp.provjeri(p);
    await smtp.posalji(p, { prima: "sef@example.com", predmet: "Kod", tekst: "Kod: 1234 5678" });
    expect(primljeno).toMatch(/To: .*sef@example\.com[\s\S]*Kod: 1234 5678/);
    await expect(smtp.provjeri({ ...p, posluzitelj: "127.0.0.2" })).rejects.toThrow();
    await expect(smtp.provjeri({ ...p, vrata: "x" })).rejects.toThrow("moraju biti broj");
  } finally { s.close(); }
});
