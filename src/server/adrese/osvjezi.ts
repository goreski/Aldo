import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [adrese, jedinice] = process.argv.slice(2);
if (!adrese || !jedinice) throw new Error("Upišite put do datoteke s adresama i do datoteke s upravnim jedinicama");

async function zapisi(zip: string, datoteka: string, obradi: (zapis: string) => void) {
  const p = spawn("unzip", ["-p", zip, datoteka], { stdio: ["ignore", "pipe", "inherit"] }), kraj = new Promise<number | null>((r) => p.on("close", r));
  let ostatak = "";
  for await (const dio of p.stdout.setEncoding("utf8")) {
    const svi = (ostatak + dio).split("</wfs:member>");
    ostatak = svi.pop()!;
    svi.forEach(obradi);
  }
  if (await kraj) throw new Error(`Ne mogu pročitati ${datoteka} iz ${zip}`);
}
const ZNAKOVI: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const nadji = (z: string, uzorak: RegExp) => (uzorak.exec(z)?.[1] ?? "").replace(/&(amp|lt|gt|quot|apos);/g, (_, n: string) => ZNAKOVI[n]!).replace(/\s+/g, " ").trim();
const naziv = (z: string) => nadji(z, /<gn:text>([^<]*)/), oznaka = (z: string) => nadji(z, /gml:id="\w+\.(\d+)"/);

const jedinica = new Map<string, { razina: string; sifra: string; naziv: string; iznad: string }>();
const ulice = new Map<string, string>(), poste = new Map<string, { broj: string; naziv: string }>();
await Promise.all([
  zapisi(jedinice, "AdministrativeUnit.gml", (z) => {
    const razina = nadji(z, /Level\/(\d)\w+Order/);
    if (razina && razina !== "5") jedinica.set(oznaka(z), { razina, sifra: nadji(z, /<au:nationalCode>([^<]*)/), naziv: naziv(z), iznad: nadji(z, /<au:upperLevelUnit xlink:href="#AdministrativeUnit\.(\d+)"/) });
  }),
  zapisi(adrese, "ThoroughfareName.gml", (z) => { if (oznaka(z)) ulice.set(oznaka(z), naziv(z)); }),
  zapisi(adrese, "PostalDescriptor.gml", (z) => { if (oznaka(z)) poste.set(oznaka(z), { broj: nadji(z, /<ad:postCode>([^<]*)/), naziv: naziv(z) }); }),
]);

const naselja = new Map<string, Map<string, Map<string, number>>>();
let adresa = 0, stanje = "";
await zapisi(adrese, "Address.gml", (z) => {
  stanje ||= nadji(z, /timeStamp="(\d{4}-\d\d-\d\d)/);
  const dio = (vrsta: string) => [...z.matchAll(new RegExp(`#${vrsta}\\.(\\d+)`, "g"))].map((m) => m[1]!);
  const naselje = dio("AdminUnitName").find((id) => jedinica.get(id)?.razina === "4"), posta = dio("PostalDescriptor")[0], ulica = dio("ThoroughfareName")[0] ?? "";
  if (!naselje || !posta) return;
  adresa++;
  const u = naselja.get(naselje) ?? naselja.set(naselje, new Map()).get(naselje)!, p = u.get(ulica) ?? u.set(ulica, new Map()).get(ulica)!;
  p.set(posta, (p.get(posta) ?? 0) + 1);
});

const zbroji = (m: Iterable<Map<string, number>>) => { const s = new Map<string, number>(); for (const x of m) for (const [k, n] of x) s.set(k, (s.get(k) ?? 0) + n); return s; };
const koliko = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0), najcesci = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
const opcina = (id: string) => { let j = jedinica.get(jedinica.get(id)!.iznad); while (j && j.sifra.length !== 5) j = jedinica.get(j.iznad); return j; };

const redci = [...naselja].map(([id, u]) => { const p = zbroji(u.values()); return { id, u, p, n: koliko(p) }; }).sort((a, b) => b.n - a.n || jedinica.get(a.id)!.sifra.localeCompare(jedinica.get(b.id)!.sifra)).flatMap(({ id, u, p }) => {
  const glavna = [...p.keys()].filter((x) => poste.get(x)!.naziv === jedinica.get(id)!.naziv).sort((a, b) => poste.get(a)!.broj.localeCompare(poste.get(b)!.broj))[0] ?? najcesci(p), o = opcina(id);
  return [
    [jedinica.get(id)!.naziv, poste.get(glavna)!.broj, poste.get(glavna)!.naziv, o?.sifra ?? ""].join("\t"),
    ...new Set([...u].filter(([x]) => ulice.get(x)).map(([x, m]) => { const b = poste.get(najcesci(m))!.broj; return `\t${ulice.get(x)}${b === poste.get(glavna)!.broj ? "" : `\t${b}`}`; }).sort((a, b) => a.localeCompare(b, "hr"))),
  ];
});
writeFileSync(new URL("rpj.txt", import.meta.url), `#${stanje}\n${redci.join("\n")}\n`);
console.log(`${naselja.size} naselja, ${redci.length - naselja.size} ulica, iz ${adresa} adresa`);
