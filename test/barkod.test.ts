import { readFileSync } from "node:fs";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { beforeAll, expect, test } from "vitest";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { crtezBarkoda, nalogHub3, zaBarkod } from "../src/barkod.ts";

type R = Parameters<typeof zaBarkod>[0];
const IZDAVATELJ = { naziv: "Primjer studio d.o.o.", oib: "12345678903", adresa: "Izmišljena ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1" };
const KUPAC = { id: "1", naziv: "Šećer & Žbuka “Đurđa” društvo s ograničenom odgovornošću", adresa: "Ulica Émilea Zole 2", postanskiBroj: "21000", mjesto: "Split", drzava: "HR" };
const racun = (o: Partial<R> = {}, sadrzaj: object = {}) => ({
  smjer: "izlazni", oznaka: "15-1-1", storniran: false, otvoreno: 62_500, fiskalni: null, eracun: null, ...o, sadrzaj: { stavke: [], iznosi: [], partner: KUPAC, izdavatelj: IZDAVATELJ, ...sadrzaj },
}) as unknown as R;

async function procitaj(svg: string) {
  const [x, y, s, v] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(" ").map(Number) as [number, number, number, number], M = 4;
  const c = createCanvas(s * M, v * M), g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.scale(M, M); g.translate(-x, -y); g.fillStyle = "#000";
  for (const [, d] of svg.matchAll(/ d="([^"]+)"/g)) g.fill(new Path2D(d));
  const { data, width, height } = g.getImageData(0, 0, c.width, c.height);
  return readBarcodes({ data, width, height, colorSpace: "srgb" } as ImageData, { formats: ["PDF417"] });
}
beforeAll(() => { prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(readFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm")).buffer } }); });

test("čitač iz barkoda dobiva isti nalog, s našim slovima", async () => {
  const nalog = nalogHub3(racun(), 62_500), { svg, sirinaMm } = crtezBarkoda(nalog), [b, ...ostali] = await procitaj(svg);
  expect(nalog.split("\n")).toEqual([
    "HRVHUB30", "EUR", "000000000062500", "Šećer i Žbuka Đurđa društvo s", "Ulica Emilea Zole 2", "21000 Split",
    "Primjer studio d.o.o.", "Izmišljena ulica 1", "10000 Zagreb", "HR1210010051863000160", "HR00", "15-1-1", "COST", "Račun 15-1-1", "",
  ]);
  expect(ostali).toEqual([]);
  expect(new TextDecoder().decode(b!.bytes)).toBe(nalog);
  const [, , s, v] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(" ").map(Number) as [number, number, number, number];
  expect(sirinaMm).toBeGreaterThan(57);
  expect(sirinaMm).toBeLessThanOrEqual(58);
  expect((sirinaMm * v) / s).toBeLessThanOrEqual(26);
});

test("svaka duljina naloga se čita, i s praznim poljima", async () => {
  for (let i = 0; i < 6; i++) {
    const nalog = nalogHub3(racun({}, { partner: { id: "1", naziv: "K".repeat(i + 1) } }), 1), [b] = await procitaj(crtezBarkoda(nalog).svg);
    expect(new TextDecoder().decode(b!.bytes)).toBe(nalog);
  }
});

test("broj računa sa slovima ne može u poziv na broj, pa ostaje u opisu", () => {
  expect(nalogHub3(racun({ oznaka: "15-POSL1-1" }), 100).split("\n").slice(10, 14)).toEqual(["HR99", "", "COST", "Račun 15-POSL1-1"]);
});

test("barkod je samo na računu koji se još plaća na račun u Hrvatskoj", () => {
  expect(zaBarkod(racun())).toBe(62_500);
  expect(zaBarkod(racun({ otvoreno: 10_000 }))).toBe(10_000);
  const bez: [Partial<R>, object?][] = [
    [{ smjer: "ulazni" }], [{ otvoreno: 0 }], [{ otvoreno: -100 }], [{ storniran: true }], [{ ispravlja: "1" }],
    [{}, { nacinPlacanja: "G" }], [{}, { nacinPlacanja: "K" }], [{}, { izdavatelj: { ...IZDAVATELJ, iban: "" } }], [{}, { izdavatelj: { ...IZDAVATELJ, iban: "SI56192001234567892" } }], [{}, { partner: { ...KUPAC, drzava: "DE" } }],
    [{ fiskalni: { okolina: "test" } as R["fiskalni"] }], [{ eracun: { okolina: "test" } as R["eracun"] }],
  ];
  expect(bez.map(([o, s]) => zaBarkod(racun(o, s)))).toEqual(bez.map(() => null));
});
