import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function procitaj(kod: string, i: number): string {
  const kraj = kod[i]!;
  let k = "", n = 0;
  for (i++; kod[i] !== kraj; i++) {
    if (kod[i] === "\\") { k += JSON.parse(`"${kod.slice(i, i + 2).replace(/\\([^nt"\\])/, "$1")}"`); i++; } else if (kraj === "`" && kod.startsWith("${", i)) {
      k += `{${n++}}`;
      let dubina = 1;
      for (i += 2; dubina; i++) {
        if (kod[i] === "`" || kod[i] === '"') i = preskoci(kod, i);
        else if (kod[i] === "{") dubina++;
        else if (kod[i] === "}") dubina--;
      }
      i--;
    } else k += kod[i];
  }
  return k;
}
function preskoci(kod: string, i: number): number {
  const kraj = kod[i];
  for (i++; kod[i] !== kraj; i++) {
    if (kod[i] === "\\") i++;
    else if (kraj === "`" && kod.startsWith("${", i)) {
      let dubina = 1;
      for (i += 2; dubina; i++) {
        if (kod[i] === "`" || kod[i] === '"') i = preskoci(kod, i);
        else if (kod[i] === "{") dubina++;
        else if (kod[i] === "}") dubina--;
      }
      i--;
    }
  }
  return i;
}

const datoteke = (mapa: string, nastavak: RegExp): string[] => readdirSync(mapa, { recursive: true, encoding: "utf8" }).filter((f) => nastavak.test(f)).map((f) => readFileSync(join(mapa, f), "utf8"));

export function tekstoviSucelja(): string[] {
  const svi = new Set<string>();
  for (const kod of datoteke("web/src", /\.tsx$/)) {
    for (const m of kod.matchAll(/\b(?:tr|p)(?:\((?=")|(?=`))/g)) svi.add(procitaj(kod, m.index + m[0].length));
    for (const m of kod.matchAll(/mnozina\([^"]*"([^"]*)", "([^"]*)", "([^"]*)"\)/g)) svi.add(`${m[1]}|${m[2]}|${m[3]}`);
  }
  return [...svi];
}

export function porukeServera(): string[] {
  const svi = new Set<string>();
  for (const kod of datoteke("src", /^(?!proba|mcp|uvoz.(?:programi|prijenos|cli)|server.index).*\.ts$/))
    for (const m of kod.matchAll(/(?:Prekrsaj\("KN\d+", |Odbijeno\(|odbij\(|Necitljivo\(|PrevisePokusaja\(|Neispravno\(|\b(?:ceka|pita|pitaKonto|gotovo)\(|poruka: |message: |upozorenja\.push\(|nedostaje\.push\(|\.(?:regex|refine|min|max|date)\((?:[^"`\n]*, )?|\btreba\([^\n]*?, )(?=["`])/g)) svi.add(procitaj(kod, m.index + m[0].length));
  for (const sql of datoteke("src/sqlite/migrations", /\.sql$/)) for (const m of sql.matchAll(/raise\(abort, 'KN\d+: ([^']+)'/g)) svi.add(m[1]!);
  return [...svi].filter((k) => /\p{L}{3}/u.test(k));
}

export function porukeUvoza(): string[] {
  return datoteke("src/uvoz", /^(?!cli).*\.ts$/).flatMap((kod) => [...kod.matchAll(/(?:new Error|Nx1Greska|Necitljivo|razlike\.push)\((?=["`])/g)].map((m) => procitaj(kod, m.index + m[0].length))).filter((k) => /\p{L}{3}/u.test(k));
}

export function napomeneUvoza(): string[] {
  return datoteke("src/uvoz", /\.ts$/).flatMap((kod) => [...kod.matchAll(/apomene\.push\((?=["`])/g)].map((m) => procitaj(kod, m.index + m[0].length)));
}
