import { readFileSync, writeFileSync } from "node:fs";

const [klasifikacija, izmjene, popis] = process.argv.slice(2).map((d) => readFileSync(d, "utf8"));
if (!klasifikacija || !izmjene || !popis) throw new Error("Upišite put do klasifikacije, do odluke o izmjenama i do popisa Porezne uprave");

const OBLIK = /^\d{2}\.\d{2}\.\d{2}$/;
const ZNAKOVI: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };
const tekst = (t: string) => t.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/&(amp|lt|gt|quot|nbsp);/g, (_, n: string) => ZNAKOVI[n]!).replace(/\s+/g, " ").trim();

const sve = new Map<string, { prije: string; poslije: string }>();
for (const z of (JSON.parse(klasifikacija) as { DTable: { ItemCode: string; OfficialTitle_HR: string }[] }).DTable) {
  const naziv = tekst(z.OfficialTitle_HR);
  if (OBLIK.test(z.ItemCode)) sve.set(z.ItemCode, { prije: naziv, poslije: naziv });
}
for (const [brisu] of tekst(izmjene).matchAll(/briš[eu] se red(?:ak|ci) [\d., i]+/g)) for (const [sifra] of brisu.matchAll(/\d{2}\.\d{2}\.\d{2}/g)) sve.get(sifra)!.poslije = "";
for (const [redak] of izmjene.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
  const [sifra = "", naziv = ""] = [...redak.matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map(([c]) => tekst(c));
  if (OBLIK.test(sifra)) sve.set(sifra, { prije: sve.get(sifra)?.prije ?? "", poslije: naziv.replace(/”$/, "") });
}

const porezna = new Set([...popis.matchAll(/\b\d{2}\.\d{2}\.\d{2}\b/g)].map(([s]) => s));
const vrijede = new Set([...sve].filter(([, n]) => n.poslije).map(([s]) => s)), razlika = [...porezna].filter((s) => !vrijede.has(s)).concat([...vrijede].filter((s) => !porezna.has(s)));
if (razlika.length) throw new Error(`Klasifikacija i popis Porezne uprave se razlikuju: ${razlika.join(", ")}`);

const redci = [...sve].sort(([a], [b]) => (a < b ? -1 : 1)).map(([sifra, { prije, poslije }]) => [sifra, prije, ...(prije === poslije ? [] : [poslije])].join("\t"));
writeFileSync(new URL("kpd.txt", import.meta.url), `${redci.join("\n")}\n`);
console.log(`${redci.length} šifri, od toga ${redci.filter((r) => r.split("\t").length > 2).length} drugačijih od 2027.`);
