import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hono } from "hono";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aplikacija, type Postavke } from "../src/server/aplikacija.ts";
import { kodZa, korakKoda, uBase32, vremenskiKorak } from "../src/server/dvokorak.ts";
import { adresaZahtjeva, brojiPokusaj, opisUredjaja, otisak, type Promasaji } from "../src/server/prijava.ts";
import { lakoSePogadja } from "../src/server/radnja.ts";
import { izdajKod, OBNOVA_MINUTA, vrijediKod } from "../src/obnova.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

const LOZINKA = "duga lozinka za probu", NOVA = "tri zelena bicikla", SAT = 3_600_000;
let mapa: string, ured: SqliteUred, app: Hono, sef: string;
const zoviNa = async (a: Hono, put: string, tijelo?: unknown, kolacic = sef, zaglavlja: Record<string, string> = {}) => {
  const r = await a.request(`http://aldo.test/api/v1${put}`, { method: tijelo === undefined ? "GET" : "POST", headers: { "content-type": "application/json", cookie: kolacic, ...zaglavlja }, body: tijelo === undefined ? undefined : JSON.stringify(tijelo) });
  return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
};
const zovi = (put: string, tijelo?: unknown, kolacic?: string, zaglavlja?: Record<string, string>) => zoviNa(app, put, tijelo, kolacic, zaglavlja);
const prijavi = (korisnickoIme: string, lozinka = LOZINKA, kod?: string) => zovi("/prijava", { korisnickoIme, lozinka, kod }, "", { "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36" });
const nova = async (p: Postavke = {}) => aplikacija(ured, p);

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  const a = await nova();
  app = a.app;
  sef = (await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA }, "")).kolacic;
});
afterEach(async () => {
  vi.useRealTimers();
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});
const jaId = async () => (await zovi("/sjednica")).json.korisnik.id as string;

test("kod s mobitela slaže se s primjerima iz RFC 6238", () => {
  const tajna = uBase32(Buffer.from("12345678901234567890"));
  expect([59, 1111111109, 1234567890, 20000000000].map((s) => kodZa(tajna, vremenskiKorak(s * 1000)))).toEqual(["287082", "081804", "005924", "353130"]);
  expect([-30, 0, 30].map((s) => korakKoda(tajna, "081 804", (1111111109 + s) * 1000))).toEqual([37037036, 37037036, 37037036]);
  expect([korakKoda(tajna, "287082", 121_000), korakKoda(tajna, "28708", 59_000), korakKoda(tajna, "", 59_000)]).toEqual([null, null, null]);
});

test("čekanje raste sa svakim promašajem, a nakon sat vremena mira počinje ispočetka", () => {
  const p: Promasaji = new Map(), min = 60_000;
  let t = 1;
  for (let i = 0; i < 5; i++) brojiPokusaj(p, "sef", t);
  for (const minuta of [1, 2, 4, 8, 15, 15]) {
    expect(() => brojiPokusaj(p, "sef", t + minuta * min - 1)).toThrow("Previše pokušaja");
    expect(() => brojiPokusaj(p, "ana", t)).not.toThrow();
    p.delete("ana");
    brojiPokusaj(p, "sef", t += minuta * min);
  }
  t += SAT + 1;
  for (let i = 0; i < 5; i++) expect(() => brojiPokusaj(p, "sef", t)).not.toThrow();
});

test("izmišljena imena pamte se ograničeno", () => {
  const p: Promasaji = new Map();
  for (let i = 0; i < 50; i++) brojiPokusaj(p, `ime${i}`, 1, 10);
  expect([p.size, p.has("ime39"), p.has("ime40")]).toEqual([10, false, true]);
});

test("lake lozinke", () => {
  expect(["lozinka123", "Password2026!", "1234567890", "aaaaaaaaaaaa", "Šifra12345", "abababababab", "qwertzuiop"].filter((l) => !lakoSePogadja(l))).toEqual([]);
  expect([LOZINKA, NOVA, "x7#Kd93!pQz"].filter((l) => lakoSePogadja(l))).toEqual([]);
  expect([lakoSePogadja("ivan.primjer1", "ivan.primjer"), lakoSePogadja("ivan.primjer1", "ana")]).toEqual([true, false]);
});

test("opis uređaja i adresa", () => {
  expect(opisUredjaja("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1")).toBe("Safari, iPhone");
  expect(opisUredjaja("Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0")).toBe("Edge, Windows");
  expect(opisUredjaja("<script>")).toBe("");
  expect(adresaZahtjeva("::ffff:10.0.0.2", "1.1.1.1", false)).toBe("10.0.0.2");
  expect(adresaZahtjeva("127.0.0.1", "izmisljeno, 9.9.9.9", true)).toBe("9.9.9.9");
  expect(adresaZahtjeva("127.0.0.1", "<b>", true)).toBeNull();
});

test("osoba vidi i prekida svoje prijave, ali ne tuđe", async () => {
  await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA });
  const druga = (await prijavi("sef")).kolacic, ana = (await prijavi("ana")).kolacic;
  const { otvorene } = (await zovi("/ja/prijave")).json;
  expect(otvorene).toHaveLength(2);
  const tudja = otvorene.find((o: any) => !o.ova);
  expect(tudja).toMatchObject({ uredjaj: "Chrome, Windows", ova: false });
  await zovi("/ja/prijave/prekini", { id: tudja.id }, ana);
  expect((await zovi("/tvrtke", undefined, druga)).status).toBe(200);
  await zovi("/ja/prijave/prekini", { id: tudja.id });
  expect((await zovi("/tvrtke", undefined, druga)).status).toBe(401);
  const treca = (await prijavi("sef")).kolacic;
  await zovi("/ja/prijave/prekini", {});
  expect([(await zovi("/tvrtke", undefined, treca)).status, (await zovi("/tvrtke")).status, (await zovi("/tvrtke", undefined, ana)).status]).toEqual([401, 200, 200]);
  expect((await zovi("/ja/prijave", undefined, "")).status).toBe(401);
}, 30_000);

test("povijest prijava: svoju vidi svatko, sve samo administrator, a upisano nepostojeće ime se ne sprema", async () => {
  await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA });
  await prijavi("ana", "kriva");
  await prijavi("tajna-u-krivom-polju", "kriva");
  const ana = (await prijavi("ana")).kolacic, njezino = (await zovi("/ja/prijave", undefined, ana)).json;
  expect([njezino.zapisi.map((z: any) => z.ishod), njezino.svi]).toEqual([["uspjela", "neuspjela"], null]);
  const { svi } = (await zovi("/ja/prijave")).json;
  expect(svi.map((z: any) => [z.ime, z.ishod])).toEqual([["Ana", "uspjela"], [null, "neuspjela"], ["Ana", "neuspjela"], ["Šef", "uspjela"]]);
  expect(JSON.stringify(svi)).not.toContain("tajna");
}, 30_000);

test("nova lozinka traži postojeću i prekida ostale prijave", async () => {
  const druga = (await prijavi("sef")).kolacic, promijeni = (mojaLozinka: string, lozinka: string) => zovi("/ja/lozinka", { mojaLozinka, lozinka });
  expect((await promijeni("kriva", NOVA)).json.poruka).toBe("Lozinka nije ispravna");
  expect((await promijeni(LOZINKA, "lozinka12345")).json.poruka).toContain("lako pogađa");
  expect((await promijeni(LOZINKA, LOZINKA)).status).toBe(403);
  expect((await promijeni(LOZINKA, NOVA)).status).toBe(200);
  expect([(await zovi("/tvrtke")).status, (await zovi("/tvrtke", undefined, druga)).status, (await prijavi("sef")).status, (await prijavi("sef", NOVA)).status]).toEqual([200, 401, 401, 200]);
}, 30_000);

test("trajan pristup s otključanog ekrana traži lozinku", async () => {
  const ana = { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA };
  expect((await zovi("/korisnici", { ...ana, administrator: true })).status).toBe(403);
  expect([(await zovi("/korisnici", ana)).status, (await zovi("/korisnici", { ...ana, mojaLozinka: "kriva" })).status]).toEqual([403, 403]);
  const { id } = (await zovi("/korisnici", { ...ana, mojaLozinka: LOZINKA })).json, izmijeni = (x: object) => zovi(`/korisnici/${id}`, { ime: "Ana", korisnickoIme: "ana", administrator: false, ...x });
  expect((await izmijeni({})).status).toBe(200);
  expect([(await izmijeni({ administrator: true })).status, (await izmijeni({ lozinka: NOVA })).status, (await izmijeni({ lozinka: NOVA, mojaLozinka: "kriva" })).status]).toEqual([403, 403, 403]);
  expect((await prijavi("ana")).status).toBe(200);
  expect((await izmijeni({ administrator: true, lozinka: NOVA, mojaLozinka: LOZINKA })).status).toBe(200);
  const veza = { ime: "Claude", tvrtke: [], razina: "cita" };
  expect([(await zovi("/veze", veza)).status, (await zovi("/veze", { ...veza, mojaLozinka: "kriva" })).status, (await zovi("/veze", { ...veza, mojaLozinka: LOZINKA })).status]).toEqual([400, 403, 200]);
}, 30_000);

test("prijava u dva koraka: uključivanje, kod koji vrijedi jednom, rezervni kod i isključivanje", async () => {
  const druga = (await prijavi("sef")).kolacic;
  expect((await zovi("/ja/dvokorak/pocni", { mojaLozinka: "kriva" })).status).toBe(403);
  const { tajna, poveznica } = (await zovi("/ja/dvokorak/pocni", { mojaLozinka: LOZINKA })).json;
  expect(poveznica).toBe(`otpauth://totp/Aldo:sef?secret=${tajna}&issuer=Aldo`);
  const kod = (pomak = 0) => kodZa(tajna, vremenskiKorak(Date.now()) + pomak);
  expect((await zovi("/ja/dvokorak/ukljuci", { kod: "nije" })).status).toBe(403);
  expect((await prijavi("sef")).kolacic).toMatch(/^aldo=/);
  const upotrijebljen = kod(), { rezervni } = (await zovi("/ja/dvokorak/ukljuci", { kod: upotrijebljen })).json;
  expect(rezervni).toHaveLength(10);
  expect((await zovi("/tvrtke", undefined, druga)).status).toBe(401);

  const bez = await prijavi("sef");
  expect([bez.status, bez.json, bez.kolacic]).toEqual([200, { trebaKod: true }, ""]);
  expect((await prijavi("sef", "kriva", kod(1))).json.poruka).toBe("Korisničko ime ili lozinka nisu ispravni");
  expect((await prijavi("sef", LOZINKA, upotrijebljen)).status).toBe(401);
  expect((await prijavi("sef", LOZINKA, rezervni[0].toUpperCase().replace("-", " "))).kolacic).toMatch(/^aldo=/);
  expect((await prijavi("sef", LOZINKA, rezervni[0])).status).toBe(401);
  const stanje = (await zovi("/ja/prijave")).json;
  expect(stanje.rezervnih).toBe(9);
  expect(stanje.zapisi.map((z: any) => z.ishod)).toContain("kod");
  const { korisnik } = (await zovi("/sjednica")).json;
  expect(korisnik.dvokorak).toBe(true);
  expect(JSON.stringify([korisnik, stanje, (await zovi("/korisnici")).json])).not.toContain(tajna);

  expect((await zovi("/ja/dvokorak/iskljuci", { mojaLozinka: LOZINKA, kod: "000" })).status).toBe(403);
  expect((await zovi("/ja/dvokorak/iskljuci", { mojaLozinka: LOZINKA, kod: rezervni[1] })).status).toBe(200);
  expect((await prijavi("sef")).kolacic).toMatch(/^aldo=/);
}, 60_000);

test("tko zna lozinku ne može redom isprobavati kodove", async () => {
  await ured.spremiDvokorak(await jaId(), { tajna: "A".repeat(32), korak: 0, rezervni: [] });
  const s = [];
  for (let i = 0; i < 6; i++) s.push((await prijavi("sef", LOZINKA, "abc")).status);
  expect(s).toEqual([401, 401, 401, 401, 401, 429]);
}, 30_000);

test("administrator gasi drugi korak drugome, uz svoju lozinku, ali ne i sebi", async () => {
  const { id } = (await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA })).json, ugasi = (tko: string, mojaLozinka = LOZINKA, kolacic = sef) => zovi(`/korisnici/${tko}/dvokorak/iskljuci`, { mojaLozinka }, kolacic);
  const ana = (await prijavi("ana")).kolacic, d = { tajna: "A".repeat(32), korak: 0, rezervni: ["x"] };
  await ured.spremiDvokorak(id, d);
  await ured.spremiDvokorak(await jaId(), d);
  expect([(await ugasi(id, "kriva")).status, (await ugasi(await jaId())).status, (await ugasi(await jaId(), LOZINKA, ana)).status, (await ugasi(id)).status]).toEqual([403, 403, 403, 200]);
  expect(await ured.rezervnih(id)).toBe(0);
  expect((await prijavi("ana")).kolacic).toMatch(/^aldo=/);
}, 30_000);

test("jedini administrator bez lozinke i mobitela obnavlja pristup kodom s računala na kojem Aldo radi", async () => {
  await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA });
  await ured.spremiDvokorak(await jaId(), { tajna: "A".repeat(32), korak: 0, rezervni: ["x"] });
  app = (await nova({ podaci: mapa })).app;
  const zahtjev = { korisnickoIme: "sef", lozinka: NOVA }, provjeri = async (kod: string) => (await zovi("/obnova/provjeri", { kod }, "")).status;
  expect([await provjeri(""), await provjeri("izmisljen"), (await zovi("/obnova", { ...zahtjev, kod: "izmisljen" }, "")).status]).toEqual([403, 403, 403]);
  const prvi = izdajKod(mapa), kod = izdajKod(mapa);
  expect([await provjeri(prvi), (await zovi("/obnova/provjeri", { kod }, "")).json]).toEqual([403, { administratori: [{ ime: "Šef", korisnickoIme: "sef" }] }]);
  expect((await zovi("/obnova", { ...zahtjev, kod, korisnickoIme: "ana" }, "")).status).toBe(422);
  expect((await zovi("/obnova", { ...zahtjev, kod, lozinka: "lozinka12345" }, "")).status).toBe(400);
  for (let i = 0; i < 5; i++) await prijavi("sef", "kriva");
  const ishodi = await Promise.all([1, 2].map(() => zovi("/obnova", { ...zahtjev, kod }, "")));
  expect(ishodi.map((x) => x.status).sort()).toEqual([200, 403]);
  const novi = ishodi.find((x) => x.status === 200)!.kolacic;
  expect([(await zovi("/tvrtke")).status, (await zovi("/tvrtke", undefined, novi)).status, await provjeri(kod)]).toEqual([401, 200, 403]);
  expect((await prijavi("sef", NOVA)).kolacic).toMatch(/^aldo=/);
  expect((await zovi("/ja/prijave", undefined, novi)).json).toMatchObject({ rezervnih: null, zapisi: expect.arrayContaining([expect.objectContaining({ ishod: "obnova", ime: "Šef" })]) });
  expect(vrijediKod(mapa, izdajKod(mapa, 0), OBNOVA_MINUTA * 60_000)).toBe(false);
}, 60_000);

test("bez datoteke s ključem drugi korak ne prima kod, nego samo rezervni", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await ured.spremiDvokorak(await jaId(), { tajna: "A".repeat(32), korak: 0, rezervni: [otisak("abc")] });
  vi.spyOn(ured, "zaPrijavu").mockResolvedValue({ ...(await ured.zaPrijavu("sef"))!, dvokorak: { tajna: null } });
  expect([(await prijavi("sef", LOZINKA, kodZa("", vremenskiKorak(Date.now())))).status, (await prijavi("sef", LOZINKA, "abc")).status]).toEqual([401, 200]);
  vi.restoreAllMocks();
}, 30_000);

test("sjednica se produljuje korištenjem, ali ne preko 30 dana", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const pocetak = Date.now();
  for (let h = 10; h < 30 * 24; h += 10) {
    vi.setSystemTime(pocetak + h * SAT);
    expect((await zovi("/tvrtke")).status, `${h}. sat`).toBe(200);
  }
  vi.setSystemTime(pocetak + 30 * 24 * SAT + 1);
  expect((await zovi("/tvrtke")).status).toBe(401);
});

test("na vlastitom računalu tuđe ime se odbija, a iza HTTPS-a kolačić je vezan uz domenu", async () => {
  const { app: lokalna } = await nova({ samoOvo: true }), s = async (host: string) => (await zoviNa(lokalna, "/sjednica", undefined, "", { host })).status;
  expect([await s("127.0.0.1:4180"), await s("localhost:4180"), await s("[::1]:4180"), await s("zlo.test:4180"), await s("127.0.0.1.zlo.test")]).toEqual([200, 200, 200, 421, 421]);
  const r = await (await nova({ https: true })).app.request("https://aldo.test/api/v1/prijava", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ korisnickoIme: "sef", lozinka: LOZINKA }) });
  expect(r.headers.get("set-cookie")).toMatch(/^__Host-aldo=.*Secure/);
}, 20_000);
