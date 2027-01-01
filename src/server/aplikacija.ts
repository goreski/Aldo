import { randomBytes, timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import type { ReadableStream as WebTok } from "node:stream/web";
import { serveStatic } from "@hono/node-server/serve-static";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { stream } from "hono/streaming";
import { secureHeaders } from "hono/secure-headers";
import { z } from "zod";
import { komuPripada, prepoznaj } from "../dokumenti.ts";
import type { Izvornost } from "../izvornost.ts";
import { oAplikaciji, type Sustav } from "./oAplikaciji.ts";
import { Prekrsaj } from "../knjige.ts";
import { noviPosluzitelj } from "../mcp/posluzitelj.ts";
import { type Korisnik, type Odakle, Odbijeno, type Pokretanje, type Ured } from "../ured.ts";
import { dodajTestnu } from "../testna.ts";
import { stranica } from "../uvoz/slika.ts";
import { Necitljivo } from "../uvoz/tablica.ts";
import { alatiZa, izvediRadnju } from "./alati.ts";
import { getConnInfo } from "@hono/node-server/conninfo";
import { cistRezervni, korakKoda, novaTajna, rezervniKodovi, zaAplikaciju } from "./dvokorak.ts";
import { potrosiKod, vrijediKod } from "../obnova.ts";
import { ODLUKE, predmetiZa } from "./povijest.ts";
import { adresaZahtjeva, brojiPokusaj, type Promasaji, NAJDULJE_DANA, opisUredjaja, otisak, PrevisePokusaja, Prijava, provjeriKod, provjeriLozinku, sazmi } from "./prijava.ts";
import { prosirenje } from "./prosirenje.ts";
import { preuzmi } from "./preuzimanja.ts";
import { primi } from "./prijenosi.ts";
import { odgovoriOsobi } from "./razgovor.ts";
import { obavijesti } from "./potvrde.ts";
import { danas, korisnickoIme, lozinka, mojaLozinka, provjeriNovu } from "./radnja.ts";
import { zaAgenta } from "./radnjeDokumenata.ts";
import { radnje } from "./radnje.ts";

const NAJVECI_JSON = 4 * 1024 * 1024;
const DOKUMENTI = "/api/v1/tvrtke/:tvrtkaId/dokumenti";

export interface Postavke {
  web?: string;
  most?: string;
  https?: boolean;
  samoOvo?: boolean;
  izvornost?: Omit<Izvornost, "datoteke"> | null;
  sustav?: Sustav;
  testna?: boolean;
  kod?: string | null;
  vrati?: (kopija: Readable, kod: string, lozinka?: string) => Promise<string[]>;
  podaci?: string;
  pokretanje?: Pokretanje;
}

export async function aplikacija(ured: Ured, p: Postavke = {}): Promise<{ app: Hono; kod: string | null }> {
  const app = new Hono(), prijava = new Prijava(ured), kodovi: Promasaji = new Map();
  let kod: string | null = (await ured.korisnici()).some((k) => k.administrator) ? null : p.kod ?? randomBytes(12).toString("base64url");

  const KOLACIC = p.https ? "__Host-aldo" : "aldo";
  const ulogiraj = (c: Context, zeton: string) =>
    setCookie(c, KOLACIC, zeton, { httpOnly: true, sameSite: "Strict", secure: !!p.https, path: "/", maxAge: NAJDULJE_DANA * 86_400 });
  const odakle = (c: Context): Odakle => {
    let izravna: string | undefined;
    try { izravna = getConnInfo(c).remote.address; } catch { }
    return { uredjaj: opisUredjaja(c.req.header("user-agent")), adresa: adresaZahtjeva(izravna, c.req.header("x-forwarded-for"), !!p.https) };
  };

  if (p.samoOvo) app.use(async (c, dalje) => {
    if (!["localhost", "127.0.0.1", "[::1]"].includes(URL.parse(`http://${c.req.header("host")}`)?.hostname ?? ""))
      return c.json({ poruka: "Aldo se na ovom računalu otvara samo na adresi 127.0.0.1. Ako je iza HTTPS-a, pokrenite ga s ALDO_HTTPS=1" }, 421);
    await dalje();
  });
  app.use(secureHeaders({ contentSecurityPolicy: { defaultSrc: ["'self'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"] } }));
  const granica = (maxSize: number) => bodyLimit({ maxSize, onError: (c) => c.json({ poruka: "Zahtjev je prevelik" }, 413) });
  const jeIspis = (c: Context) => /^\/api\/v1\/tvrtke\/[^/]+\/(ispis|potpisi|place\/vanjske\/(pregled|proknjizi))$/.test(c.req.path);
  const [granicaJsona, granicaDokumenta] = [granica(NAJVECI_JSON), granica(64 * 1024 * 1024)];
  const jeDokument = (c: Context) => c.req.method === "POST" && /^\/api\/v1\/(tvrtke\/[^/]+\/dokumenti|dokumenti\/prepoznaj)$/.test(c.req.path);
  const jeKopija = (c: Context) => c.req.path === "/api/v1/postavljanje/kopija";
  const jePrijenos = (c: Context) => /^\/api\/v1\/uvoz\/[^/]+\/datoteka$/.test(c.req.path);
  app.use("/api/*", (c, dalje) => jeKopija(c) || jePrijenos(c) ? dalje() : (jeDokument(c) || jeIspis(c) ? granicaDokumenta : granicaJsona)(c, dalje));
  app.use("/api/*", async (c, dalje) => {
    c.header("Cache-Control", "no-store");
    if (c.req.method !== "GET") {
      const izvor = c.req.header("origin");
      if (izvor && URL.parse(izvor)?.host !== c.req.header("host")) return c.json({ poruka: "Zahtjev dolazi s druge stranice" }, 403);
      if (!c.req.header("content-type")?.startsWith(jeDokument(c) || jeKopija(c) || jePrijenos(c) ? "application/octet-stream" : "application/json")) return c.json({ poruka: "Očekuje se JSON" }, 415);
    }
    await dalje();
  });

  const tijelo = async <U extends z.ZodType>(c: Context, oblik: U, dodatno: object = {}): Promise<z.infer<U>> => {
    const t = await c.req.json().catch(() => null);
    if (typeof t !== "object" || t === null || Array.isArray(t)) throw new Neispravno("Neispravan JSON");
    return oblik.parse({ ...t, ...dodatno });
  };

  app.get("/api/v1/sjednica", async (c) => c.json({ korisnik: await prijava.tko(getCookie(c, KOLACIC)), postavljanje: kod !== null, izvornost: p.izvornost ?? null, pokretanje: p.pokretanje ?? "kod" }));
  app.post("/api/v1/postavljanje", async (c) => {
    const u = await tijelo(c, z.object({ kod: z.string(), ime: z.string().trim().min(1, "Obavezno polje").max(100), korisnickoIme, lozinka }));
    if (!kod || !isto(u.kod, kod)) return c.json({ poruka: "Kod za prvo postavljanje nije ispravan" }, 403);
    provjeriNovu(u.lozinka, u.korisnickoIme);
    const zadrzan = kod;
    kod = null;
    try {
      const id = await ured.dodajKorisnika(u.ime, "osoba", { korisnickoIme: u.korisnickoIme, lozinka: await sazmi(u.lozinka), administrator: true });
      if (p.testna) await dodajTestnu(ured, danas());
      ulogiraj(c, await prijava.otvori(id, odakle(c)));
      return c.json(null);
    } catch (e) {
      kod = zadrzan;
      throw e;
    }
  });
  app.post("/api/v1/postavljanje/kopija", async (c) => {
    if (!p.vrati || !kod || !isto(c.req.header("x-aldo-kod") ?? "", kod)) return c.json({ poruka: "Kod za prvo postavljanje nije ispravan" }, 403);
    if (!c.req.raw.body) throw new Neispravno("Datoteka je prazna");
    let lozinkaKopije: string | undefined;
    try { lozinkaKopije = decodeURIComponent(c.req.header("x-aldo-lozinka") ?? "") || undefined; } catch { throw new Neispravno("Neispravna lozinka kopije"); }
    const zadrzan = kod;
    kod = null;
    try {
      return c.json({ neispravni: await p.vrati(Readable.fromWeb(c.req.raw.body as WebTok), zadrzan, lozinkaKopije) });
    } catch (e) {
      kod = zadrzan;
      throw e;
    }
  });
  const obnova = (kod: string): string => {
    if (!p.podaci || !vrijediKod(p.podaci, kod)) throw new Odbijeno("Poveznica za obnovu pristupa ne vrijedi ili je istekla. Zatražite novu");
    return p.podaci;
  };
  const kodObnove = z.string().max(100);
  app.post("/api/v1/obnova/provjeri", async (c) => {
    obnova((await tijelo(c, z.object({ kod: kodObnove }))).kod);
    return c.json({ administratori: (await ured.korisnici()).filter((k) => k.administrator && k.korisnickoIme).map(({ ime, korisnickoIme }) => ({ ime, korisnickoIme })) });
  });
  app.post("/api/v1/obnova", async (c) => {
    const u = await tijelo(c, z.object({ kod: kodObnove, korisnickoIme, lozinka }));
    obnova(u.kod);
    provjeriNovu(u.lozinka, u.korisnickoIme);
    const k = (await ured.korisnici()).find((x) => x.administrator && x.korisnickoIme === u.korisnickoIme);
    if (!k) throw new Prekrsaj("KN007", "Korisnik ne postoji");
    const nova = await sazmi(u.lozinka);
    potrosiKod(obnova(u.kod));
    await ured.spremiDvokorak(k.id, null);
    await ured.promijeniLozinku(k.id, nova);
    await ured.zabiljeziPrijavu(k.id, "obnova", odakle(c));
    prijava.obnovljeno(u.korisnickoIme);
    ulogiraj(c, await prijava.otvori(k.id, odakle(c)));
    void obavijesti(ured, "Aldo: obnovljen pristup administratora", `Korisniku „${k.ime}” postavljena je nova lozinka, a drugi korak prijave je isključen. Obnova je pokrenuta na računalu na kojem Aldo radi. Ako to niste bili vi, provjerite tko ima pristup tom računalu.\n`)
      .catch((e) => console.error("Obavijest e-poštom nije poslana:", (e as Error).message));
    return c.json(null);
  });
  app.post("/api/v1/prijava", async (c) => {
    const u = await tijelo(c, z.object({ korisnickoIme: z.string().max(100), lozinka: z.string().max(200), kod: z.string().max(40).optional() }));
    const r = await prijava.prijavi(u.korisnickoIme, u.lozinka, odakle(c), u.kod);
    if (r === "krivo") return c.json({ poruka: "Korisničko ime ili lozinka nisu ispravni" }, 401);
    if (r === "treba-kod") return c.json({ trebaKod: true });
    if (r === "krivi-kod") return c.json({ poruka: "Kod nije ispravan ili je već iskorišten. Pričekajte novi" }, 401);
    ulogiraj(c, r.zeton);
    return c.json(null);
  });
  app.post("/api/v1/odjava", async (c) => {
    const zeton = getCookie(c, KOLACIC);
    if (zeton) await prijava.odjavi(zeton);
    deleteCookie(c, KOLACIC, { path: "/" });
    return c.json(null);
  });

  const osoba = async (c: Context): Promise<Korisnik> => {
    const k = await prijava.tko(getCookie(c, KOLACIC));
    if (!k) throw new HTTPException(401, { message: "Prijavite se" });
    return k;
  };
  const adresaAlda = (c: Context) => new URL(c.req.url).origin.replace(/^http:/, p.https ? "https:" : "http:");
  const agent = async (c: Context): Promise<Korisnik> => {
    const k = await prijava.agent(c.req.header("authorization"));
    if (!k) throw new HTTPException(401, { message: "Ključ ne vrijedi" });
    return k;
  };

  app.get("/api/v1/ja/prijave", async (c) => {
    const k = await osoba(c), ova = otisak(getCookie(c, KOLACIC)!);
    return c.json({
      otvorene: (await ured.sjednice(k.id, Date.now())).map(({ otisak: id, ...s }) => ({ ...s, id, ova: id === ova })),
      rezervnih: k.dvokorak ? await ured.rezervnih(k.id) : null,
      zapisi: await ured.prijave(k.id, 50), svi: k.administrator ? await ured.prijave(null, 200) : null,
    });
  });
  app.post("/api/v1/ja/prijave/prekini", async (c) => {
    const k = await osoba(c), { id } = await tijelo(c, z.object({ id: z.string().max(100).optional() }));
    await ured.prekiniSjednice(k.id, id ? { otisak: id } : { osim: otisak(getCookie(c, KOLACIC)!) });
    return c.json(null);
  });
  app.post("/api/v1/ja/lozinka", async (c) => {
    const k = await osoba(c), u = await tijelo(c, z.object({ mojaLozinka, lozinka }));
    provjeriNovu(u.lozinka, k.korisnickoIme ?? "");
    await provjeriLozinku(ured, k, u.mojaLozinka);
    if (u.lozinka === u.mojaLozinka) throw new Odbijeno("Nova lozinka mora biti drukčija od postojeće");
    await ured.promijeniLozinku(k.id, await sazmi(u.lozinka), otisak(getCookie(c, KOLACIC)!));
    await ured.zabiljeziPrijavu(k.id, "lozinka", odakle(c));
    return c.json(null);
  });

  const cekaju = new Map<string, { tajna: string; do: number }>();
  app.post("/api/v1/ja/dvokorak/pocni", async (c) => {
    const k = await osoba(c), u = await tijelo(c, z.object({ mojaLozinka }));
    if (k.dvokorak) throw new Odbijeno("Prijava u dva koraka već je uključena");
    await provjeriLozinku(ured, k, u.mojaLozinka);
    const tajna = novaTajna();
    cekaju.set(k.id, { tajna, do: Date.now() + 10 * 60_000 });
    return c.json({ tajna, poveznica: zaAplikaciju(tajna, k.korisnickoIme ?? k.ime) });
  });
  app.post("/api/v1/ja/dvokorak/ukljuci", async (c) => {
    const k = await osoba(c), { kod } = await tijelo(c, z.object({ kod: z.string().max(40) })), ceka = cekaju.get(k.id);
    if (!ceka || ceka.do < Date.now()) throw new Odbijeno("Uključivanje je isteklo. Počnite ponovno");
    const korak = korakKoda(ceka.tajna, kod);
    if (korak === null) throw new Odbijeno("Kod nije ispravan. Provjerite pokazuju li mobitel i ovo računalo točno vrijeme");
    const rezervni = rezervniKodovi();
    cekaju.delete(k.id);
    await ured.spremiDvokorak(k.id, { tajna: ceka.tajna, korak, rezervni: rezervni.map((r) => otisak(cistRezervni(r))) });
    await ured.prekiniSjednice(k.id, { osim: otisak(getCookie(c, KOLACIC)!) });
    await ured.zabiljeziPrijavu(k.id, "dvokorak", odakle(c));
    return c.json({ rezervni });
  });
  app.post("/api/v1/ja/dvokorak/iskljuci", async (c) => {
    const k = await osoba(c), u = await tijelo(c, z.object({ mojaLozinka, kod: z.string().max(40) })), { dvokorak } = (await ured.zaPrijavu(k.korisnickoIme!))!;
    if (!dvokorak) throw new Odbijeno("Prijava u dva koraka nije uključena");
    brojiPokusaj(kodovi, k.id);
    await provjeriLozinku(ured, k, u.mojaLozinka);
    if (!(await provjeriKod(ured, k.id, dvokorak.tajna, u.kod))) throw new Odbijeno("Kod nije ispravan ili je već iskorišten. Pričekajte novi");
    kodovi.delete(k.id);
    await ured.spremiDvokorak(k.id, null);
    await ured.zabiljeziPrijavu(k.id, "bez-dvokoraka", odakle(c));
    return c.json(null);
  });

  app.get("/api/v1/o-aplikaciji", async (c) => c.json(oAplikaciji((await osoba(c)).administrator, p.sustav)));

  for (const r of radnje)
    app.on(r.metoda, `/api/v1${r.put}`, async (c) => {
      const korisnik = await osoba(c);
      const u = r.metoda === "GET" ? { ...c.req.query(), ...c.req.param() } : await tijelo(c, z.looseObject({}), c.req.param());
      const ishod = await izvediRadnju(ured, korisnik, r, u), odluka = ODLUKE[r.ime];
      if (odluka) await ured.zabiljeziOdluku({ korisnikId: korisnik.id, tvrtkaId: u.tvrtkaId as string, radnja: r.ime, ulaz: JSON.stringify({ komentar: u.komentar, razlog: u.razlog }), predmeti: predmetiZa(odluka.predmeti, u, ishod) });
      return c.json(ishod);
    });

  app.get("/api/v1/alati", async (c) => c.json(await alatiZa(ured, await agent(c), adresaAlda(c)).popis()));
  app.post("/api/v1/alati/:ime", async (c) => c.json(await alatiZa(ured, await agent(c), adresaAlda(c)).pozovi(c.req.param("ime"), await tijelo(c, z.looseObject({})))));
  app.all("/mcp", bodyLimit({ maxSize: NAJVECI_JSON }), async (c) => {
    const izvor = alatiZa(ured, await agent(c), adresaAlda(c));
    return createMcpHandler(() => noviPosluzitelj(izvor)).fetch(c.req.raw);
  });

  app.post("/api/v1/dokumenti/prepoznaj", async (c) => {
    const a = await agent(c), { naziv, stranica } = z.object({ naziv: nazivDatoteke, stranica: z.coerce.number().int().min(1).max(5000).default(1) }).parse(c.req.query());
    const sadrzaj = new Uint8Array(await c.req.arrayBuffer()), vrsta = prepoznaj(naziv, sadrzaj), klijenti = [];
    for (const t of await ured.tvrtke(a.id)) {
      const k = await ured.knjige(a.id, t.id), p = await k.postavke();
      klijenti.push({ id: t.id, oib: t.oib ?? p?.oib, ibani: [...new Set([...(p ? [p.iban] : []), ...(await k.izvodi()).map((i) => i.iban)])] });
    }
    const tvrtkaId = await komuPripada(vrsta, sadrzaj, klijenti);
    await ured.zabiljezi({ korisnikId: a.id, tvrtkaId, radnja: "datoteka_pregledaj", ulaz: JSON.stringify({ naziv, stranica }), greska: null });
    return c.json({ vrsta, tvrtkaId, ...(vrsta === "pdf" || vrsta === "slika" ? await zaAgenta(vrsta, sadrzaj, stranica) : {}) });
  });
  app.post(DOKUMENTI, async (c) => {
    const a = await prijava.agent(c.req.header("authorization")), korisnik = a ?? (await osoba(c)), tvrtkaId = c.req.param("tvrtkaId");
    const naziv = nazivDatoteke.parse(c.req.query("naziv")), knjige = await ured.knjige(korisnik.id, tvrtkaId, "predlaze");
    const sadrzaj = new Uint8Array(await c.req.arrayBuffer());
    if (!sadrzaj.length) throw new Neispravno("Datoteka je prazna");
    const vrsta = prepoznaj(naziv, sadrzaj), d = await knjige.dodajDokument(naziv, sadrzaj, korisnik.id, vrsta);
    if (a) await ured.zabiljezi({ korisnikId: a.id, tvrtkaId, radnja: "dokument_posalji", ulaz: JSON.stringify({ naziv, velicina: sadrzaj.length }), greska: null });
    return c.json({ dokumentId: d.id, naziv, vrsta, vecPostoji: d.vecPostoji });
  });
  app.get("/api/v1/ja/slika", async (c) => {
    const s = await ured.slika((await osoba(c)).id);
    return s ? c.body(new Uint8Array(s), 200, { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" }) : c.json({ poruka: "Slika ne postoji" }, 404);
  });
  app.get(`${DOKUMENTI}/:dokumentId/slika/:stranica`, async (c) => {
    const id = c.req.param("dokumentId"), knjige = await ured.knjige((await osoba(c)).id, c.req.param("tvrtkaId")), d = (await knjige.dokumenti()).find((x) => x.id === id);
    if (!d) return c.json({ poruka: "Dokument ne postoji" }, 404);
    const s = await stranica(d.vrsta, (await knjige.dokument(id))!.sadrzaj, Number(c.req.param("stranica")) || 1);
    return c.body(new Uint8Array(await s.slika()), 200, { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" });
  });
  app.get(`${DOKUMENTI}/:dokumentId`, async (c) => {
    const d = await (await ured.knjige((await osoba(c)).id, c.req.param("tvrtkaId"))).dokument(c.req.param("dokumentId"));
    if (!d) return c.json({ poruka: "Dokument ne postoji" }, 404);
    return c.body(new Uint8Array(d.sadrzaj), 200, { "content-type": "application/octet-stream", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.naziv)}` });
  });
  app.post("/api/v1/tvrtke/:tvrtkaId/razgovor", async (c) => {
    const k = await osoba(c), dogadjaji = await odgovoriOsobi(ured, k, await tijelo(c, z.looseObject({}), c.req.param()));
    c.header("Content-Type", "application/x-ndjson");
    c.header("X-Accel-Buffering", "no");
    return stream(c, async (s) => {
      const prekid = new AbortController();
      s.onAbort(() => prekid.abort());
      for await (const d of dogadjaji(prekid.signal)) await s.writeln(JSON.stringify(d));
    });
  });
  app.post("/api/v1/uvoz/:id/datoteka", async (c) => {
    const k = await osoba(c);
    if (!k.administrator) throw new Odbijeno("Ovo smije samo administrator");
    await primi(k, c.req.param("id"), z.coerce.number().int().min(0).parse(c.req.query("n")), c.req.raw.body);
    return c.json(null);
  });
  app.get("/api/v1/preuzimanja/:zeton", async (c) => {
    const d = await preuzmi(c.req.param("zeton"), (await osoba(c)).id);
    if (!d) return c.json({ poruka: "Poveznica za preuzimanje više ne vrijedi" }, 404);
    return c.body(d.sadrzaj, 200, { "content-type": d.naziv.endsWith(".zip") ? "application/zip" : "application/octet-stream", "content-length": String(d.velicina), "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.naziv)}` });
  });
  app.get("/api/v1/aldo.mcpb", async (c) => {
    await osoba(c);
    if (!p.most) return c.json({ poruka: "Proširenje nije izgrađeno" }, 404);
    const sadrzaj = await prosirenje(p.most, adresaAlda(c));
    return c.body(sadrzaj, 200, { "content-type": "application/octet-stream", "content-disposition": 'attachment; filename="aldo.mcpb"' });
  });
  app.all("/api/*", (c) => c.json({ poruka: "Ne postoji" }, 404));

  app.onError((e, c) => {
    if (e instanceof HTTPException) return c.json({ poruka: e.message }, e.status);
    if (e instanceof z.ZodError) return c.json({ poruka: [...new Set(e.issues.map((i) => i.message))].join(". ") }, 400);
    if (e instanceof Neispravno) return c.json({ poruka: e.message }, 400);
    if (e instanceof Odbijeno) return c.json({ poruka: e.message }, 403);
    if (e instanceof PrevisePokusaja) return c.json({ poruka: e.message }, 429);
    if (e instanceof Necitljivo) return c.json({ poruka: e.message }, 422);
    if (e instanceof Prekrsaj) return c.json({ poruka: e.message, kod: e.code }, 422);
    console.error(e);
    return c.json({ poruka: "Greška na serveru. Ništa nije spremljeno." }, 500);
  });

  if (p.web) app.use("*", serveStatic({ root: p.web }));
  return { app, kod };
}

class Neispravno extends Error {}
const nazivDatoteke = z.string().trim().min(1).max(200);

const isto = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
