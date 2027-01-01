const { spawn } = require("node:child_process"), { mkdtempSync, rmSync, writeFileSync } = require("node:fs"), { join } = require("node:path"), { tmpdir } = require("node:os");
const { chromium } = require("playwright");

const samo = process.argv.slice(2), vrata = process.env.ALDO_VRATA ?? "4198", adresa = `http://127.0.0.1:${vrata}`, mapa = mkdtempSync(join(tmpdir(), "aldo-upute-"));
const danas = new Date().toLocaleDateString("sv"), mjesec = (n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + n, 1).toLocaleDateString("sv").slice(0, 7); };

const PITANJE = "Tko nam najviše duguje?", ODGOVOR = `Najviše vam duguje **Drugi kupac d.o.o.**, 10.289,38 EUR.

| Kupac | Otvoreno | Od toga kasni |
| --- | --- | --- |
| Drugi kupac d.o.o. | 10.289,38 | 9.437,50 |
| Izmišljeni kupac d.o.o. | 7.750,00 | 7.750,00 |

Najdulje kasni račun 11-1-1 iz studenoga.`;

const [placaGodina, placaMjesec] = mjesec(-1).split("-");
const SINTETIKA = `OIB:22222222226\nSintetika rekapitulacije plaće za ${placaMjesec}/${placaGodina}.\nNaziv;Iznos\nBruto plaća;5.900,00\nDoprinosi iz plaće - ukupno;1.180,00\nDoprinosi na plaću - ukupno;973,50\nOsobni odbici;2.400,00\nPorez na dohodak;464,00\nNeto plaća;4.256,00\nNeoporezive naknade i dodatci ukupno;160,00\nObustave ukupno;120,00\nIznos za isplatu;4.296,00\nIznos za isplatu - poslodavac;7.033,50\n`;
const ANALITIKA = "BRUTO\nNaziv;Ukupno;Koeficijenti;Sati;Iznos\n1010 - Redovan rad;4;1,0000;640,00;5.300,00\n1100 - Prekovremeni rad;1;1,5000;8,00;150,00\n1700 - Minuli rad;4;;;450,00\nNEOPOREZIVE NAKNADE\n2010 - Naknada za prijevoz;4;;;160,00\n";
const G = new Date().getFullYear() - 1, IZVOD = ["Action,Time (UTC),ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),Withholding tax,Currency (Withholding tax),ID",
  `Deposit,${G}-01-07 09:00:00,,,,,,,2000.00,EUR,,,D1`, `Market buy,${G}-01-08 10:15:00,IE0000000017,FOND,Izmišljeni ETF,12,80.00,EUR,960.00,EUR,,,K1`, `Market buy,${G}-02-11 15:40:00,US0000000010,ACMQ,Acme Example Inc.,3.5,150.00,EUR,525.00,EUR,,,K2`,
  `Dividend (Dividend),${G}-05-16 09:00:00,US0000000010,ACMQ,Acme Example Inc.,3.5,0.85,EUR,2.98,EUR,0.53,EUR,V1`, `Interest on cash,${G}-06-02 02:00:00,,,,,,,1.27,EUR,,,V2`, `Limit sell,${G}-09-03 16:05:00,IE0000000017,FOND,Izmišljeni ETF,4,91.00,EUR,364.00,EUR,,,P1`, `Spin off,${G}-10-01 08:00:00,US0000000028,NOVA,Nova Example Inc.,1,0,EUR,0.00,EUR,,,S1`].join("\n");

const STARI = [["glavna-knjiga.csv", `Datum;Nalog;Konto;Duguje;Potražuje;Opis;Partner;Broj računa\n10.01.${G};1;1200;1.250,00;;Račun;Izmišljeni kupac d.o.o.;7-1-1\n10.01.${G};1;7510;;1.250,00;Račun;;\n15.02.${G};2;1000;500,00;;Uplata;;\n15.02.${G};2;1200;;500,00;Uplata;Izmišljeni kupac d.o.o.;7-1-1\n`],
  ["bruto-bilanca.csv", `Bruto bilanca na dan 31.12.${G}.;;\nKonto;Naziv konta;Saldo\n1000;Žiro račun;500,00\n1200;Kupci;750,00\n7510;Prihodi od usluga;-1.250,00\n`]].map(([name, t]) => ({ name, mimeType: "text/csv", buffer: Buffer.from(t) }));

const klik = (naziv) => async (p) => { await p.getByRole("button", { name: naziv, exact: true }).first().click(); };
const veza = (naziv) => async (p) => { await p.getByRole("link", { name: naziv }).first().click(); };
const upisi = async (p, polje, tekst) => p.getByLabel(polje, { exact: true }).first().fill(tekst);
const izaberi = async (p, polje, opcija) => { await p.getByRole("button", { name: polje }).first().click(); await p.getByRole("option", { name: opcija }).first().click(); };

const SLIKE = [
  ["izbornik", "tvrtka", "glavna-knjiga", 0],
  ["novi-klijent", "", "klijenti", 620, async (p) => { await klik("Novi klijent")(p); await upisi(p, "Naziv", "Nova tvrtka d.o.o."); }],
  ["prijenos-iz-programa", "", "prijenos", 1000, async (p) => { await p.locator("main input[type=file]").nth(1).setInputFiles(STARI); await p.getByRole("button", { name: "Prenesi knjige" }).waitFor(); }],
  ["podaci-tvrtke", "", "klijenti", 760, veza("Postavke klijenta Primjer studio d.o.o.")],
  ["dokumenti", "tvrtka", "dokumenti", 900],
  ["paket", "tvrtka", "provjera", 760, async (p) => { await p.locator(".ceka a").first().click(); }],
  ["provjera", "tvrtka", "provjera", 760],
  ["razgovor", "tvrtka", "razgovor", 480, async (p) => { await p.getByText(PITANJE).first().click(); await p.getByText("Najdulje kasni").waitFor(); }],
  ["bruto-bilanca", "tvrtka", "bilanca", 520],
  ["nova-temeljnica", "tvrtka", "nova", 640, async (p) => {
    await upisi(p, "Broj isprave", "N-13");
    await upisi(p, "Opis", "Najam ureda za siječanj");
    await izaberi(p, "Konto u 1. redu", /^4120/);
    await upisi(p, "Duguje u 1. redu", "600,00");
    await izaberi(p, "Konto u 2. redu", /^2200/);
    await upisi(p, "Potražuje u 2. redu", "600,00");
  }],
  ["storno", "tvrtka", "temeljnice", 1100, async (p) => { await p.locator("main tr", { hasText: "Bankovna naknada" }).first().getByRole("button").first().click(); await klik("Storniraj")(p); await upisi(p, "Razlog", "Knjiženo dvaput"); }],
  ["ispravak-temeljnice", "tvrtka", "temeljnice", 900, async (p) => { await p.locator("main tr", { hasText: "Bankovna naknada" }).first().getByRole("button", { name: "Ispravi" }).click(); await klik("Samo ispravi iznose")(p); }],
  ["dokumenti-temeljnice", "tvrtka", "temeljnice", 1100, async (p) => {
    await p.locator("main tr", { hasText: "Bankovna naknada" }).first().getByRole("button").first().click();
    await p.locator(".dokumenti-temeljnice input[type=file]").setInputFiles({ name: "Odluka o naknadama.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 Izmišljena odluka") });
    await p.locator(".dokumenti-temeljnice li").waitFor();
  }],
  ["porez-na-dobit", "tvrtka", "porez-na-dobit", 620],
  ["rgfi", "tvrtka", `rgfi/${new Date().getFullYear() - 1}`, 1100],
  ["prijenos", "prenesena", "prijenos", 1000],
  ["zakljucak", "tvrtka", "zakljucak", 860],
  ["novi-racun", "tvrtka", "izlazni/novi", 1000, async (p) => { await izaberi(p, /^Kupac/, "Drugi kupac"); await izaberi(p, /^Iz cjenika/, "Usluga dizajna"); await upisi(p, "Količina", "10"); }],
  ["izdani-racun", "tvrtka", "izlazni", 960, veza("15-1-1")],
  ["cjenik", "tvrtka", "cjenik", 420],
  ["ulazni-racun", "tvrtka", "ulazni/novi", 1000, async (p) => { await izaberi(p, /^Dobavljač/, "Mreža"); await upisi(p, "Broj računa dobavljača", "T-88"); await upisi(p, "Opis", "Pristup internetu"); await izaberi(p, /^Konto troška/, /^4100/); await upisi(p, "Osnovica", "52,00"); }],
  ["otvorene-stavke", "tvrtka", "otvorene", 620],
  ["izvodi", "tvrtka", "izvodi", 420],
  ["izvod", "tvrtka", "izvodi", 700, async (p) => { await p.locator("main td a").first().click(); }],
  ["blagajna", "tvrtka", "blagajna", 520],
  ["pdv-razdoblja", "tvrtka", "pdv", 420],
  ["pdv-prijava", "tvrtka", `pdv/${mjesec(-1)}`, 700],
  ["radnik-placa", "tvrtka", "osobe", 760, async (p) => { await veza("Izmišljena Iva")(p); await klik("Plaća")(p); }],
  ["placa", "tvrtka", "place", 700, async (p) => { await p.locator("main td a").first().click(); }],
  ["placa-cop", "proracunski", "place/vanjska:cop", 2400, async (p) => {
    await p.locator("main input[type=file]").setInputFiles([["cop-sintetika.csv", SINTETIKA], ["cop-analitika.csv", ANALITIKA]].map(([name, t]) => ({ name, mimeType: "text/csv", buffer: Buffer.from(t) })));
    await p.getByText("Rashod po elementima plaće").waitFor();
  }],
  ["joppd", "tvrtka", "place", 900, async (p) => { await p.locator("main td a").nth(1).click(); await veza("JOPPD")(p); }],
  ["napojnice", "tvrtka", "isplate/nova", 1000, async (p) => { await klik("Napojnice")(p); await upisi(p, "Ukupno za podjelu", "240,00"); const sati = p.getByLabel("Udio ili sati", { exact: true }); await sati.nth(0).fill("160"); await sati.nth(1).fill("80"); }],
  ["isplata", "tvrtka", "isplate", 760, async (p) => { await p.locator("main td a").first().click(); }],
  ["zalihe", "tvrtka", "zalihe", 420],
  ["primka", "tvrtka", "skladiste/novi:primka", 700, async (p) => { await izaberi(p, /^Artikl/, "Stolni planer"); await upisi(p, "Količina", "50"); await upisi(p, "Nabavna vrijednost", "480,00"); }],
  ["inventura", "tvrtka", "skladiste/novi:inventura", 1000, async (p) => { const b = p.getByLabel("Izbrojeno"); await b.nth(0).fill("164"); await b.nth(1).fill("80"); }],
  ["imovina", "tvrtka", "imovina", 420],
  ["novo-sredstvo", "tvrtka", "imovina", 860, async (p) => { await klik("Novo sredstvo")(p); await upisi(p, "Naziv", "Monitor"); await upisi(p, "Mjesto", "Ured"); await upisi(p, "Nabavna vrijednost", "900,00"); }],
  ["amortizacija", "tvrtka", "imovina/amortizacija", 520],
  ["putni-nalozi", "tvrtka", "putni", 420],
  ["putni-obracun", "tvrtka", "putni", 860, async (p) => { await p.locator("main tr", { hasText: "Ljubljana" }).getByRole("link").first().click(); }],
  ["osobe", "tvrtka", "osobe", 620],
  ["odsutnosti", "tvrtka", "odsutnosti", 520],
  ["radno-vrijeme", "tvrtka", `vrijeme/${mjesec(-1)}`, 420],
  ["proracun-oznake", "proracunski", "oznake", 860],
  ["proracun-raspored", "proracunski", "raspored", 520],
  ["proracun-izvrsenje", "proracunski", "izvrsenje", 760],
  ["mjesecni-pregled", "pojedinac", `budzet/${mjesec(-1)}`, 1000],
  ["prihodi-i-troskovi", "pojedinac", "promet", 720],
  ["osobni-arhiv", "pojedinac", "arhiv", 520],
  ["pregled-imovine", "pojedinac", "pregled-imovine", 900],
  ["kupnje-i-prodaje", "pojedinac", "poslovi", 520],
  ["dividende-i-kamate", "pojedinac", "dividende", 1400],
  ["porezni-savjetnik", "pojedinac", "savjetnik", 1100, async (p) => { await p.locator("main tr", { hasText: "FOND" }).getByRole("button").click(); await upisi(p, "Dobili biste ukupno, EUR", "1.050,00"); await klik("Izračunaj")(p); await p.getByText("Prodaja na dan").first().waitFor(); }],
  ["izvod-platforme", "pojedinac", "platforme", 900, async (p) => {
    await p.locator("main input[type=file]").setInputFiles({ name: "trading212.csv", mimeType: "text/csv", buffer: Buffer.from(IZVOD) });
    await p.getByRole("button", { name: /Upiši označeno/ }).waitFor();
  }],
  ["pregled-najma", "pojedinac", "najam", 1200],
  ["ugovor-o-najmu", "pojedinac", "najmovi", 900, async (p) => { await p.locator("main td a").first().click(); }],
  ["turisticki-najam", "pojedinac", "turizam", 620],
  ["nekretnina", "pojedinac", "nekretnine", 1300, async (p) => { await klik("Izmijeni")(p); }],
  ["kapitalni-dobici", "pojedinac", "dobici", 640],
  ["osobni-podaci", "", "klijenti", 640, veza("Postavke klijenta Iva Ulagač")],
  ["primici", "pojedinac", "primici", 760],
  ["godisnji-porez", "pojedinac", "godisnji-porez", 760],
  ["svi-klijenti", "", "klijenti", 420],
  ["brisanje-klijenta", "", "klijenti", 900, async (p) => {
    await veza("Postavke klijenta Primjer studio d.o.o.")(p);
    await klik("Moduli i brisanje")(p);
    await p.route("**/brisanje", async (r) => r.fulfill({ json: { ...(await (await r.fetch()).json()), zapreka: null } }));
    await klik("Obriši klijenta")(p);
    await upisi(p, "Naziv klijenta", "Primjer studio d.o.o.");
  }],
  ["korisnici", "", "korisnici", 700],
  ["povezivanje", "", "povezivanje", 640, async (p) => { await klik("Poveži agenta")(p); await p.getByLabel("Primjer studio d.o.o.").check(); }],
  ["o-aplikaciji", "", "o-aplikaciji", 640],
  ["kopija", "", "o-aplikaciji", 760, async (p) => {
    await klik("Izvezi podatke klijenta")(p);
    await p.evaluate(() => { const d = document.querySelector("main section"); for (let e = d; !e.matches("main.body"); e = e.parentElement) for (const x of [...e.parentElement.children]) if (x !== e) x.style.display = "none"; });
  }],
];

async function prenesi() {
  const { SqliteUred } = await import("../../src/sqlite/ured.ts"), { uvezi } = await import("../../src/uvoz/prijenos.ts");
  const g = new Date().getFullYear() - 1, ured = new SqliteUred(mapa), salda = new Map(), temeljnice = [];
  const knjizi = (datum, opis, stavke) => {
    temeljnice.push({ datum, opis, isprava: `${temeljnice.length + 1}/${g}`, stavke: stavke.map(([konto, iznos]) => ({ konto, strana: iznos > 0 ? "duguje" : "potrazuje", iznos: Math.abs(iznos) })) });
    for (const [konto, iznos] of stavke) salda.set(konto, { saldo: (salda.get(konto)?.saldo ?? 0) + iznos, odstupanje: 0 });
  };
  knjizi(`${g}-01-01`, "Početno stanje", [["1000", 1_500_000], ["9000", -1_500_000]]);
  const cetvrti = [["01-01", "03-31"], ["04-01", "06-30"], ["07-01", "09-30"], ["10-01", "12-31"]].map(([od, kraj], i) => {
    const prihod = 400_000 + i * 50_000, trosak = 150_000 + i * 20_000, dan = `${g}-${kraj.slice(0, 2)}-15`;
    knjizi(dan, "Izdani računi", [["1000", prihod * 1.25], ["7510", -prihod], ["2400", -prihod / 4]]);
    knjizi(dan, "Primljeni računi", [["4190", trosak], ["1400", trosak / 4], ["1000", -trosak * 1.25]]);
    return { vrsta: "pdv", godina: g, podaci: { od: `${g}-${od}`, do: `${g}-${kraj}`, prije: 0, redci: [{ redak: "II.3", vrijednost: prihod, porez: prihod / 4 }, { redak: "III.3", vrijednost: trosak, porez: trosak / 4 }] } };
  });
  const konta = { 1000: "Žiro račun", 1400: "Pretporez 25 %", 2400: "Obveza za PDV 25 %", 4190: "Vanjske usluge", 7510: "Prihodi od usluga", 9000: "Temeljni kapital" };
  try {
    const osoba = (await ured.korisnici()).find((k) => k.korisnickoIme === "ana").id, tvrtka = await ured.dodajTvrtku({ naziv: "Prenesena tvrtka d.o.o.", oib: "33333333339" });
    await ured.dajPristup(osoba, tvrtka);
    const plan = { program: "Stari program", konta: Object.entries(konta).map(([broj, naziv]) => ({ broj, naziv })), partneri: [], temeljnice, kontrole: [{ naDan: `${g}-12-31`, salda, otvoreno: new Map() }], napomene: [], preneseno: cetvrti };
    const razlike = await uvezi(await ured.knjige(osoba, tvrtka), plan, osoba);
    if (razlike.length) throw new Error(razlike.join("\n"));
    return tvrtka;
  } finally { await ured.zatvori(); }
}

async function glavno() {
  const aldo = spawn(process.execPath, ["--no-warnings", "src/server/index.ts"], { env: { ...process.env, ALDO_AZURIRAJ: "0", ALDO_TESTNA: "0", ALDO_PODACI: mapa, ALDO_VRATA: vrata } });
  let preglednik;
  try {
    const kod = await new Promise((gotovo, greska) => {
      let ispis = "";
      aldo.stdout.on("data", (d) => { ispis += d; const k = /postavljanje\/(\S+)/.exec(ispis); if (k) gotovo(k[1]); });
      aldo.on("exit", () => greska(new Error(`Aldo se nije pokrenuo.\n${ispis}`)));
    });
    preglednik = await chromium.launch({ env: { ...process.env, LANGUAGE: "hr", LC_ALL: "hr_HR.UTF-8" }, args: ["--lang=hr"] });
    const c = await preglednik.newContext({ viewport: { width: 1120, height: 760 }, deviceScaleFactor: 2, locale: "hr-HR", colorScheme: "light", reducedMotion: "reduce" });
    const posalji = async (put, data) => { const r = await c.request.post(`${adresa}/api/v1${put}`, { headers: { origin: adresa }, data }); if (!r.ok()) throw new Error(`${put}: ${await r.text()}`); return r.json(); };
    await posalji("/postavljanje", { kod, ime: "Ana Primjer", korisnickoIme: "ana", lozinka: "primjer-lozinka" });
    const id = {};
    for (const [vrsta, naziv, oib] of [["tvrtka", "Primjer studio d.o.o.", "12345678903"], ["pojedinac", "Iva Ulagač", "11111111119"], ["proracunski", "Gradska knjižnica Primjer", "22222222226"]])
      id[vrsta] = (await posalji("/tvrtke", { naziv, oib, vrsta, proba: true, iskljuceni: [] })).id;
    id.prenesena = await prenesi();

    const { id: kupac } = await posalji(`/tvrtke/${id.tvrtka}/partneri`, { naziv: "Treći kupac d.o.o.", oib: "44444444446", adresa: "Izmišljena ulica 3", postanskiBroj: "10000", mjesto: "Zagreb" });
    await posalji(`/tvrtke/${id.tvrtka}/racuni/izlazni`, { partnerId: kupac, datum: danas, dospijece: danas, stavke: [{ naziv: "Usluga dizajna", jm: "sat", kolicina: 10_000, cijena: 500_000, pdv: "25", kpd: "74.12.11" }] });

    const json = (put, tijelo) => c.route(`**/api/v1${put}`, async (r) => r.fulfill({ json: await tijelo(r) }));
    await json("/o-aplikaciji", async (r) => { const o = await (await r.fetch()).json(); return { ...o, sustav: { ...o.sustav, mapa: "C:\\Users\\Ana\\Aldo", racunalo: "Windows 11, x64" } }; });
    await json("/kopija", () => ({ mapa: "C:\\Users\\Ana\\backup", zadnja: { kada: `${danas}T07:30:00Z`, velicina: 48_200_000 } }));
    const slikaj = async ([naziv, klijent, ekran, visina, radnja]) => {
      const p = await c.newPage();
      p.setDefaultTimeout(8000);
      if (naziv === "razgovor") {
        await p.route("**/api/v1/razgovor", (r) => r.fulfill({ json: Object.values(id) }));
        await p.route("**/tvrtke/*/razgovor", (r) => r.fulfill({ contentType: "application/x-ndjson", body: [{ vrsta: "podrucje", naziv: "Otvorene stavke" }, { vrsta: "tekst", tekst: ODGOVOR }].map((d) => `${JSON.stringify(d)}\n`).join("") }));
      }
      await p.goto(`${adresa}/#/${klijent && `t/${id[klijent]}/`}${ekran}`);
      await p.locator("main h1").first().waitFor();
      await p.waitForLoadState("networkidle");
      if (radnja) { await radnja(p); await p.waitForLoadState("networkidle"); }
      await p.waitForTimeout(300);
      await p.mouse.move(0, 0);
      await p.evaluate(() => document.activeElement?.blur());
      if (!visina) await p.setViewportSize({ width: 1120, height: 990 });
      let isjecak = { x: 0, y: 0, width: 1120, height: 990 };
      if (visina) {
        await p.setViewportSize({ width: 1120, height: visina + 200 });
        await p.waitForTimeout(150);
        isjecak = await p.evaluate((najvise) => {
          scrollTo(0, 0);
          const RUB = 12, m = document.querySelector("main.body"), r = m.getBoundingClientRect(), dijelovi = [...m.querySelectorAll("tr:not(.detalj), li, p, h2, label, button, textarea, dd, .izbor")].filter((e) => e.checkVisibility() && !e.closest("[popover]")).map((e) => e.getBoundingClientRect());
          let dno = Math.max(...dijelovi.map((d) => d.bottom)) + RUB;
          if (dno > r.top + najvise) { dno = r.top + najvise; for (let prije; prije !== dno;) { prije = dno; dno = Math.min(dno, ...dijelovi.filter((d) => d.top < dno - 2 && d.bottom > dno + 2).map((d) => d.top)); } }
          return { x: r.left - RUB, y: r.top - RUB, width: r.width + 2 * RUB, height: dno - r.top + RUB };
        }, visina);
      }
      const cdp = await c.newCDPSession(p), { data } = await cdp.send("Page.captureScreenshot", { format: "webp", quality: 82, clip: { ...isjecak, scale: 1 } });
      writeFileSync(join(__dirname, "slike", `${naziv}.webp`), Buffer.from(data, "base64"));
      await p.close();
    };
    let greske = 0;
    const red = SLIKE.filter(([naziv]) => !samo.length || samo.includes(naziv));
    await Promise.all(Array.from({ length: 4 }, async () => { for (let s; (s = red.shift());) await slikaj(s).catch((e) => { greske++; console.error(`${s[0]}: ${e.message}`); }); }));
    process.exitCode = greske ? 1 : 0;
  } finally {
    await preglednik?.close();
    aldo.removeAllListeners("exit");
    aldo.kill();
    rmSync(mapa, { recursive: true, force: true });
  }
}
void glavno();
