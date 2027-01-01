import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AOP, DODATNI, mjeseci, NEPLACENI, type PregledPod, telefonPod, type UnosPod } from "../src/gfiPod.ts";
import { POZICIJE } from "../src/izvjestaji.ts";
import type { Knjige } from "../src/knjige.ts";
import { sifrePod } from "../src/obrasci/gfiPod.ts";
import { napuniProbu } from "../src/proba.ts";
import type { PregledRgfi } from "../src/rgfi.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";
import { procitajXls, upisiXls } from "../src/xls.ts";

type Pregled = PregledRgfi & { pod: PregledPod };
const izvorni = new Uint8Array(readFileSync("src/obrasci/gfi-pod.xls"));
const cist = (t: unknown) => String(t ?? "").replace(/\s+/g, " ").trim();
let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id)!;
const zovi = async (ime: string, u: object = {}): Promise<any> => izvediRadnju(ured, await tko(osoba), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const claude = async (ime: string, u: object = {}): Promise<any> => alatiZa(ured, await tko(agent)).pozovi(ime, { tvrtkaId, ...u });
const pregled = (u: object = {}): Promise<Pregled> => zovi("rgfi_pregledaj", { godina: 2026, ...u });
const popuni = async (svrha: string, ostalo: object = {}) => procitajXls(new Uint8Array(Buffer.from((await zovi("rgfi_pod_obrazac", { godina: 2026, svrha, ...ostalo })).sadrzaj, "base64")));
async function dovrsen(d: Partial<UnosPod> = {}): Promise<UnosPod> {
  const p = await pregled(), nkd = "74120", { pod } = await pregled({ nkd });
  await zovi("rgfi_spremi", { godina: 2026, ...p.unos, drustvo: { ...p.unos.drustvo, mb: "1234567", mbs: "80012345" }, zastupnik: "Ana Horvat", zaposlenih: 2, zaposlenihPrije: 2 });
  return { ...pod.unos, nkd, autonomnost: "1", vlasnistvo: "21", domaci: 100, sati: 2, satiPrije: 2, kontakt: { osoba: "Ana Horvat" }, dodatni: pod.izKnjiga, dodatniPrije: pod.izKnjigaPrije, ...d };
}
const spremi = (u: UnosPod) => zovi("rgfi_pod_spremi", { godina: 2026, ...u });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  vi.setSystemTime(new Date("2026-12-24T10:00:00Z"));
  await napuniProbu(k, osoba, "Primjer d.o.o.", "2026-12-24");
  await k.spremiPostavke({ ...(await k.postavke())!, telefon: "+385 1 234 5678" });
  vi.setSystemTime(new Date("2027-03-10T10:00:00Z"));
});
afterEach(async () => {
  vi.useRealTimers();
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("pozicije i dodatni podaci stoje na istim oznakama kao u Fininu obrascu", () => {
  const l = procitajXls(izvorni), obrazac = new Map<number, string>();
  for (const [list, stupac] of [["Bilanca", "G"], ["RDG", "G"], ["Dodatni", "H"]] as const)
    for (const [o, v] of Object.entries(l[list]!)) { const r = Number(o.slice(1)); if (o[0] === stupac && r >= 8 && typeof v === "number") obrazac.set(v, cist(l[list]![`A${r}`])); }
  const rijeci = (t: string) => new Set(t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\([^)]*\)/g, " ").split(/[^a-zđ]+/).filter((r) => r.length > 3).map((r) => r.slice(0, 5)));
  const slicno = (a: string, b: string) => { const x = rijeci(a), y = rijeci(b); return !x.size || [...x].filter((r) => y.has(r)).length / x.size; };
  for (const [id, aop] of AOP) expect(Number(slicno(POZICIJE.find((p) => p.id === id)!.naziv, obrazac.get(aop)!)), `${aop} ${id}: ${obrazac.get(aop)}`).toBeGreaterThanOrEqual(0.5);
  expect(AOP.size).toBe(204);
  expect(DODATNI.flatMap((d) => d.redci.map(([a]) => a))).toEqual([...obrazac.keys()].filter((a) => a >= 230 && a !== 290 && a !== NEPLACENI).sort((a, b) => a - b));
});

test("upis u .xls mijenja samo zadana polja, a formulu i nepostojeće polje ne dira", () => {
  const prije = procitajXls(izvorni), poslije = procitajXls(upisiXls(izvorni, { RefStr: { C29: "Čista šljiva đ.o.o.", C31: 10000 }, Bilanca: { J12: 1234.56 } }));
  expect(poslije).toMatchObject({ RefStr: { C29: "Čista šljiva đ.o.o.", C31: 10000 }, Bilanca: { J12: 1234.56 } });
  const razlike = Object.keys({ ...prije, ...poslije }).flatMap((l) => Object.keys({ ...prije[l], ...poslije[l] }).filter((o) => prije[l]?.[o] !== poslije[l]?.[o]).map((o) => `${l}!${o}`));
  expect(razlike.sort()).toEqual(["Bilanca!J12", "RefStr!C29", "RefStr!C31"]);
  expect(() => upisiXls(izvorni, { Bilanca: { J73: 1 } })).toThrow();
  expect(() => upisiXls(izvorni, { Bilanca: { ZZ999: 1 } })).toThrow();
  expect(() => upisiXls(new Uint8Array([1, 2, 3]), {})).toThrow();
});

test("obrazac dobiva iznose iz knjiga, podatke o društvu i ono što je osoba upisala", async () => {
  const prazan = (await pregled()).pod;
  expect(prazan).toMatchObject({ dostupan: true, spremljeno: false, unos: { grad: 133, autonomnost: null, vlasnistvo: null } });
  expect(prazan.nedostaje).toEqual(expect.arrayContaining(["Odaberite vrstu vlasništva", "Upišite matični broj društva od 8 znamenki"]));
  await spremi(await dovrsen({ neplacenih: 3 }));
  expect((await pregled()).pod).toMatchObject({ spremljeno: true, nedostaje: [] });

  const x = await popuni("oboje"), l = procitajXls(izvorni);
  expect(x.RefStr).toMatchObject({ C7: 5, C19: 3, F12: 2026, C27: "12345678903", H27: "01234567", M27: "080012345", C29: "Primjer d.o.o.", L35: "012345678", C39: 133, C42: "74120", C44: 1, C50: 1, C52: 21, C54: 100, F54: 0, F56: 2, F60: 12, A75: "Ana Horvat" });

  const upisano = new Map<number, number>();
  for (const [o, v] of Object.entries(l.RDG!)) if (o[0] === "G" && typeof v === "number") { const c = x.RDG![`J${o.slice(1)}`]; if (typeof c === "number" && c) upisano.set(v, Math.round(c * 100)); }
  const prihod = [...AOP].filter(([id]) => id === "rdg:I.2").map(([, a]) => upisano.get(a)!)[0]!;
  const { pod } = await pregled();
  expect(prihod).toBe(pod.unos.dodatni[254]);
  const dodatni = (aop: number) => { const red = Object.entries(l.Dodatni!).find(([o, v]) => o[0] === "H" && v === aop)![0].slice(1); return x.Dodatni![`J${red}`]; };
  expect([dodatni(254), dodatni(NEPLACENI)]).toEqual([prihod / 100, 3]);

  const objava = await popuni("objava");
  expect(objava.RefStr!.C19).toBe(2);
  expect(Object.entries(objava.Dodatni!).filter(([o, v]) => /^[IJ]/.test(o) && v !== l.Dodatni![o])).toEqual([]);
});

test("prijedlozi prihoda slijede djelatnost, a društvo izvan grupe nema podatke grupe", async () => {
  const bez = (await pregled()).pod.izKnjiga, dizajn = (await pregled({ nkd: "74120" })).pod.izKnjiga, softver = (await pregled({ nkd: "62100" })).pod.izKnjiga;
  expect([bez[253], bez[252]]).toEqual([undefined, undefined]);
  expect(dizajn[253]).toBeGreaterThan(0);
  expect(softver[252]).toBe(dizajn[253]);
  expect((dizajn[253] ?? 0) + (dizajn[244] ?? 0)).toBe(dizajn[254]);
  const u = await dovrsen();
  await spremi({ ...u, dodatni: { ...u.dodatni, 242: 100, 254: u.dodatni[254]! - 1000 } });
  expect((await pregled()).pod.nedostaje).toEqual(["Društvo nije u grupi, a upisano je: Prihodi od prodaje unutar grupe, rezidentima RH", "Prihodi 2026. u zemlji i inozemstvu razlikuju se od prihoda od prodaje za 10,00", "Prevelik iznos 2026.: Prihodi od prodaje unutar grupe, rezidentima RH. Najviše može biti 0,00, koliko je Prihodi od prodaje s poduzetnicima unutar grupe"]);
  expect((await pregled({ svrha: "objava" })).pod.nedostaje).toEqual([]);
  await expect(spremi({ ...u, dodatni: { 290: 100 } })).rejects.toThrow("U obrascu nema dodatnog podatka 290");
  await expect(spremi({ ...u, dodatni: { 264: -100 } })).rejects.toThrow("Iznos ne može biti negativan");
  await expect(spremi({ ...u, nkd: "00001" })).rejects.toThrow("NKD");
});

test("iduća godina preuzima trajne podatke i prošlogodišnje iznose", async () => {
  const u = await dovrsen({ neplacenih: 1 });
  await spremi(u);
  vi.setSystemTime(new Date("2028-03-10T10:00:00Z"));
  await k.proknjizi({ datum: "2027-05-05", opis: "Telefon", isprava: "1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "4100", duguje: 1000 }, { konto: "1000", potrazuje: 1000 }] });
  expect((await zovi("rgfi_pregledaj", { godina: 2027 })).pod).toMatchObject({ spremljeno: false, unos: { nkd: "74120", vlasnistvo: "21", satiPrije: 2, neplacenihPrije: 1, neplacenih: null, dodatni: {}, dodatniPrije: u.dodatni, mjeseciPrije: 12 } });
});

test("noviji obrazac s istim rasporedom se popunjava, a tuđa datoteka i drukčiji raspored odbijaju", async () => {
  await spremi(await dovrsen());
  const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
  expect((await popuni("oboje", { noviji: b64(izvorni) })).RefStr!.C29).toBe("Primjer d.o.o.");
  await expect(popuni("oboje", { noviji: b64(new Uint8Array(600)) })).rejects.toThrow("Datoteka nije Finin obrazac GFI-POD");
  const red = Object.keys(procitajXls(izvorni).Bilanca!).find((o) => /^A\d+$/.test(o) && typeof procitajXls(izvorni).Bilanca![o] === "string" && Number(o.slice(1)) > 12)!;
  await expect(popuni("oboje", { noviji: b64(upisiXls(izvorni, { Bilanca: { [red]: "Nešto drugo" } })) })).rejects.toThrow("Raspored u tom obrascu razlikuje se");
});

test("ZIP ima popunjen obrazac tek kad je osoba podatke spremila, a prije 2025. obrasca nema", async () => {
  const zip = async () => unzipSync(new Uint8Array(Buffer.from((await zovi("rgfi_paket", { godina: 2026 })).sadrzaj, "base64"))), xls = (z: object) => Object.keys(z).filter((n) => n.endsWith(".xls"));
  expect(xls(await zip())).toEqual([]);
  await spremi(await dovrsen());
  const z = await zip();
  expect(xls(z)).toHaveLength(1);
  expect(strFromU8(z["00 Popis.txt"]!)).toContain("otvorite u Excelu i spremite prije predaje");
  await expect(zovi("rgfi_pod_obrazac", { godina: 2024, svrha: "oboje" })).rejects.toThrow("Za tu godinu Aldo nema obrazac GFI-POD");
});

test("Claude predlaže podatke u eurima, a vrijede tek kad ih osoba odobri", async () => {
  const p = await claude("rgfi_pregledaj", { godina: 2026 });
  expect(p.pod.izKnjiga[254]).toBe((await pregled()).pod.izKnjiga[254]! / 100);
  expect((await claude("rgfi_sifre", { trazi: "zagreb" })).gradovi).toContainEqual({ id: "133", naziv: "Zagreb" });
  const { izmjenaId } = await claude("izmjena_predlozi", { radnja: "rgfi_pod_spremi", ulaz: { godina: 2026, nkd: "74120", vlasnistvo: "21", autonomnost: "1", domaci: 100, dodatni: { 264: 12.34 } } });
  expect((await pregled()).pod.spremljeno).toBe(false);
  const i = await zovi("izmjena_pregledaj", { izmjenaId });
  expect(i.polja.find((y: any) => y.put === "vlasnistvo")).toMatchObject({ vrsta: "izbor", bit: "21" });
  expect(i.upozorenja.join()).toContain("Zagreb");
  await zovi("izmjena_odobri", { izmjenaId, verzija: i.verzija, polja: {} });
  const { pod } = await pregled();
  expect(pod).toMatchObject({ spremljeno: true, unos: { nkd: "74120", domaci: 100, dodatni: { 264: 1234 } } });
  expect(pod.unos.dodatni[253]).toBeGreaterThan(0);
});

test("šifre su iz obrasca, a telefon i mjeseci u obliku koji on prima", () => {
  const s = sifrePod();
  expect([s.gradovi.length, s.nkd.length, s.zemlje.length]).toEqual([556, 687, 249]);
  expect([telefonPod("+385 1 234 5678"), telefonPod("00385 (0)99/123-4567"), telefonPod("01/234 5678")]).toEqual(["012345678", "099/123-4567", "01/2345678"]);
  expect([mjeseci("2026-01-01"), mjeseci("2026-07-01"), mjeseci("2026-12-20")]).toEqual([12, 6, 1]);
});
