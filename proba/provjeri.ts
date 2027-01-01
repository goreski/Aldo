import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium, firefox, type Page, webkit } from "playwright-core";
import { danas } from "../src/server/radnja.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { dodajTestnu } from "../src/testna.ts";

const MAPA = join(import.meta.dirname, "../dist-proba"), PODMAPA = "/Aldo";
if (!existsSync(join(MAPA, "index.html"))) throw new Error("Proba nije izgrađena. Pokrenite: npm run proba");
const VRSTE: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp" };

let preneseno = 0;
const server = createServer((z, o) => {
  const put = normalize(decodeURIComponent(z.url!.split("?")[0]!)), datoteka = join(MAPA, put.slice(PODMAPA.length).replace(/^\/?$/, "index.html"));
  if (!put.startsWith(`${PODMAPA}/`) || !existsSync(datoteka)) return void o.writeHead(404).end();
  const vrsta = VRSTE[extname(datoteka)] ?? "application/octet-stream", sazmi = !/woff2|webp|octet/.test(vrsta), b = readFileSync(datoteka), s = sazmi ? gzipSync(b) : b;
  preneseno += s.length;
  o.writeHead(200, { "content-type": vrsta, ...(sazmi && { "content-encoding": "gzip" }) }).end(s);
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const ADRESA = `http://localhost:${(server.address() as AddressInfo).port}${PODMAPA}/`;

const odabir = process.env.ALDO_PREGLEDNIK ?? "chrome";
const preglednik = odabir === "firefox" ? await firefox.launch() : odabir === "webkit" ? await webkit.launch() : await chromium.launch(odabir === "chrome" ? { channel: "chrome" } : { executablePath: odabir });
const PREKINUTO = /Failed to read data from the ReadableStream: .AbortError/;
const greske: string[] = [];

const posjetitelj = async () => {
  const k = await preglednik.newContext({ locale: "hr-HR", viewport: { width: 1280, height: 800 } });
  return { k, otvori: async () => { const p = await k.newPage(); p.on("pageerror", (e) => greske.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !PREKINUTO.test(m.text())) greske.push(m.text()); }); await p.goto(ADRESA); return p; } };
};
const spremno = (p: Page) => p.getByText("Ovo je proba.").waitFor({ timeout: 40_000 });
const zovi = (p: Page, put: string, tijelo?: object) => p.evaluate(async ([put, tijelo]) => {
  const r = await fetch(`/api/v1${put}`, tijelo ? { method: "POST", headers: { "content-type": "application/json" }, body: tijelo } : {});
  return { status: r.status, json: (await r.json()) as any };
}, [put, tijelo && JSON.stringify(tijelo)] as [string, string | undefined]);
const uRedu = async (p: Page, put: string, tijelo?: object) => { const r = await zovi(p, put, tijelo); assert.equal(r.status, 200, `${put}: ${JSON.stringify(r.json)}`); return r.json; };
const posaljiPdf = (p: Page, T: string, pdf: string) => p.evaluate(async ([T, pdf]) => {
  const r = await fetch(`/api/v1${T}/dokumenti?naziv=proba.pdf`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Blob([Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0))]) });
  return (await r.json()) as { dokumentId: string };
}, [T, pdf] as const);
const slika = (p: Page, put: string) => p.evaluate(async (put) => {
  const r = await fetch(put);
  if (!r.ok) return `${r.status} ${await r.text()}`;
  const b = await createImageBitmap(await r.blob()), c = new OffscreenCanvas(b.width, b.height), x = c.getContext("2d")!;
  x.drawImage(b, 0, 0);
  return x.getImageData(0, 0, b.width, b.height).data.some((v, i) => i % 4 !== 3 && v < 100);
}, `/api/v1${put}`);

async function korak(naziv: string, posao: () => Promise<unknown>): Promise<void> {
  const t = performance.now();
  try { await posao(); } catch (e) { console.error(`✗ ${naziv}`, ...greske); throw e; }
  if (greske.length) throw new Error(`${naziv}: ${greske.join("\n")}`);
  console.log(`✓ ${naziv} (${((performance.now() - t) / 1000).toFixed(1)} s)`);
}

const mapa = mkdtempSync(join(tmpdir(), "aldo-proba-"));
try {
  const { k, otvori } = await posjetitelj();
  let p!: Page, T!: string, dokument!: string, trajno!: boolean;
  const [od, doDana] = [`${Number(danas().slice(0, 4)) - 1}-01-01`, danas()], bilanca = (b: { konto: string; saldo: number }[]) => b.map((x) => [x.konto, x.saldo]);

  await korak("prvo otvaranje", async () => {
    p = await otvori();
    await spremno(p);
    T = `/tvrtke/${(await uRedu(p, "/tvrtke"))[0].id}`;
    trajno = (await uRedu(p, "/sjednica")).proba.trajno;
  });
  console.log(`  preneseno ${(preneseno / 1e6).toFixed(1)} MB, podaci ${trajno ? "ostaju" : "ne ostaju"} u pregledniku`);
  await korak("bruto bilanca jednaka je onoj u Nodeu", async () => {
    const ured = new SqliteUred(join(mapa, "podaci")), id = await ured.dodajKorisnika("Gost", "osoba", { korisnickoIme: "gost", lozinka: "x", administrator: true });
    await dodajTestnu(ured, danas());
    const ocekivano = await (await ured.knjige(id, (await ured.tvrtke(id))[0]!.id)).brutoBilanca({ od, do: doDana });
    await ured.zatvori();
    assert.ok(ocekivano.length > 20);
    assert.deepEqual(bilanca(await uRedu(p, `${T}/bruto-bilanca?od=${od}&do=${doDana}`)), bilanca(ocekivano));
  });
  await korak("račun, partner i greške pravila", async () => {
    const { id } = await uRedu(p, `${T}/partneri`, { naziv: "Novi iz preglednika d.o.o." });
    await uRedu(p, `${T}/racuni/izlazni`, { partnerId: id, datum: danas(), dospijece: danas(), stavke: [{ naziv: "Proba", jm: "kom", kolicina: 1000, cijena: 1_000_000, pdv: "25", kpd: "62.10.11" }] });
    assert.equal((await zovi(p, `${T}/temeljnice`, { datum: danas(), opis: "Ne slaže se", isprava: "P-1", stavke: [{ konto: "1000", duguje: 100 }, { konto: "7510", potrazuje: 50 }] })).status, 422);
  });
  await korak("PDF obrasca, njegovo učitavanje i pregled", async () => {
    const { sadrzaj } = await uRedu(p, `${T}/izvjestaji/${od.slice(0, 4)}/obrazac?vrsta=bilanca`);
    assert.ok(Buffer.from(sadrzaj, "base64").subarray(0, 5).equals(Buffer.from("%PDF-")));
    dokument = (await posaljiPdf(p, T, sadrzaj)).dokumentId;
    assert.equal(await slika(p, `${T}/dokumenti/${dokument}/slika/1`), true);
  });
  await korak("PDF s tekstom", async () => {
    const { PDFDocument } = await import("@cantoo/pdf-lib"), d = await PDFDocument.create();
    d.addPage([300, 200]).drawText("Tekst iz PDF-a", { x: 20, y: 100, size: 24 });
    assert.equal(await slika(p, `${T}/dokumenti/${(await posaljiPdf(p, T, Buffer.from(await d.save()).toString("base64"))).dokumentId}/slika/1`), true);
  });
  await korak("sigurnosna kopija i izvoz", async () => {
    const { zeton } = await uRedu(p, "/kopija", { mojaLozinka: "proba", lozinka: "lozinka za ovu kopiju" });
    const [d] = await Promise.all([p.waitForEvent("download"), p.evaluate((put) => { const a = document.createElement("a"); a.href = put; a.download = "kopija"; document.body.append(a); a.click(); a.remove(); }, `/api/v1/preuzimanja/${zeton}`)]);
    const put = join(mapa, "kopija");
    await d.saveAs(put);
    const { pripremiVracanje } = await import("../src/vracanje.ts"), { provjeriUred } = await import("../src/sqlite/baza.ts"), { createReadStream } = await import("node:fs");
    assert.deepEqual((await pripremiVracanje(join(mapa, "drugi"), createReadStream(put), provjeriUred, "lozinka za ovu kopiju")).nalaz, []);
    assert.ok((await uRedu(p, `${T}/izvoz`, { mojaLozinka: "proba" })).velicina > 10_000);
  });
  await korak("isključeno je ono što šalje podatke van", async () => {
    for (const put of ["/posta", "/veze", "/baza", `${T}/posrednik`, `${T}/certifikat`, `${T}/potpisi`]) assert.equal((await zovi(p, put, {})).status, 403, put);
  });
  await korak("ekrani se otvaraju", async () => {
    let prije = "";
    for (const e of ["glavna-knjiga", "izlazni", "pdv", "place", "zalihe", "dokumenti", "imovina", "provjera"]) {
      await p.goto(`${ADRESA}#${T.replace("/tvrtke", "/t")}/${e}`);
      await p.waitForFunction((prije) => { const h = document.querySelector("main h1")?.textContent; return h && h !== prije; }, prije, { timeout: 10_000 });
      prije = (await p.locator("main h1").first().textContent())!;
      await p.waitForLoadState("networkidle");
      assert.equal(await p.locator("main .greska").count(), 0, e);
    }
  });
  await korak("O aplikaciji navodi i pakete probe", async () => {
    await p.goto(`${ADRESA}#/o-aplikaciji`);
    await p.getByText("memfs").first().waitFor({ state: "attached", timeout: 10_000 });
    assert.doesNotMatch(await p.locator("main").innerText(), /undefined|NaN/);
  });
  if (trajno) {
    await korak("nakon ponovnog otvaranja sve je ostalo", async () => {
      await p.reload();
      await spremno(p);
      assert.ok((await uRedu(p, `${T}/partneri`)).some((x: { naziv: string }) => x.naziv === "Novi iz preglednika d.o.o."));
      assert.equal(await slika(p, `${T}/dokumenti/${dokument}/slika/1`), true);
    });
    await korak("druga kartica čeka prvu", async () => {
      const druga = await otvori();
      await druga.getByText("Proba je već otvorena u drugoj kartici").waitFor({ timeout: 10_000 });
      await p.close();
      await spremno(druga);
      p = druga;
    });
    await korak("počni ispočetka", async () => {
      await p.getByRole("button", { name: "Počni ispočetka" }).click();
      await p.getByRole("button", { name: "Obriši sve što sam upisao" }).click();
      await p.getByText("Aldo priprema testnu tvrtku").waitFor({ timeout: 10_000 });
      await spremno(p);
      assert.notEqual(`/tvrtke/${(await uRedu(p, "/tvrtke"))[0].id}`, T);
    });
  }
  await korak("drugi posjetitelj ima svoje podatke", async () => {
    const d = await posjetitelj(), q = await d.otvori();
    await spremno(q);
    assert.ok(!(await uRedu(q, "/tvrtke")).some((t: { id: string }) => T.endsWith(t.id)));
    await d.k.close();
  });
  await korak("bez trajnog spremišta radi do zatvaranja", async () => {
    const d = await posjetitelj();
    await d.k.route("**/radnik-*.js", async (r) => { const o = await r.fetch(); await r.fulfill({ response: o, body: `delete StorageManager.prototype.getDirectory;${await o.text()}` }); });
    const q = await d.otvori();
    await q.getByText("Podaci nestaju kad zatvorite stranicu").waitFor({ timeout: 40_000 });
    await uRedu(q, `${T.replace(/[^/]+$/, (await uRedu(q, "/tvrtke"))[0].id)}/partneri`, { naziv: "Samo sada d.o.o." });
    await d.k.close();
  });
  await k.close();
} finally {
  await preglednik.close();
  server.close();
  rmSync(mapa, { recursive: true, force: true });
}
