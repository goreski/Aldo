import type { Zip } from "./zip.ts";

export type Vrsta = "tekst" | "datum" | "iznos" | "broj";
export interface List {
  naziv: string;
  stupci: { naziv: string; vrsta?: Vrsta; sirina?: number }[];
  redovi: (string | number | null | undefined)[][];
}

export const NAJVISE_REDOVA = 1_048_575;
const NAJDULJI_TEKST = 32_767;
const STIL: Record<Vrsta, number> = { tekst: 1, datum: 2, iznos: 3, broj: 0 };

const xml = (t: string) => t.slice(0, NAJDULJI_TEKST).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const redniDan = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86_400_000 + 25_569;
const tekst = (r: string, t: string, stil: number) => `<c r="${r}" s="${stil}" t="inlineStr"><is><t xml:space="preserve">${xml(t)}</t></is></c>`;
const stupac = (i: number) => String.fromCharCode(65 + i);

function polje(r: string, v: string | number | null | undefined, vrsta: Vrsta): string {
  const s = STIL[vrsta];
  if (v === null || v === undefined || v === "") return "";
  if (vrsta === "datum") { const d = redniDan(String(v)); return Number.isFinite(d) ? `<c r="${r}" s="${s}"><v>${d}</v></c>` : tekst(r, String(v), 1); }
  if (typeof v === "number") return `<c r="${r}" s="${s}"><v>${vrsta === "iznos" ? v / 100 : v}</v></c>`;
  return tekst(r, v, s);
}

const ZAGLAVLJE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", P = "http://schemas.openxmlformats.org/package/2006";

function* list(l: List): Generator<string> {
  yield `${ZAGLAVLJE}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${l.stupci.map((s, i) => `<col min="${i + 1}" max="${i + 1}" width="${s.sirina ?? 14}" customWidth="1"/>`).join("")}</cols><sheetData><row r="1">${l.stupci.map((s, i) => tekst(`${stupac(i)}1`, s.naziv, 4)).join("")}</row>`;
  for (let i = 0; i < l.redovi.length; i += 1000)
    yield l.redovi.slice(i, i + 1000).map((r, k) => `<row r="${i + k + 2}">${r.map((v, j) => polje(`${stupac(j)}${i + k + 2}`, v, l.stupci[j]!.vrsta ?? "tekst")).join("")}</row>`).join("");
  yield "</sheetData></worksheet>";
}

export async function upisiXlsx(z: Zip, listovi: List[]): Promise<void> {
  const svaki = (f: (l: List, n: number) => string) => listovi.map((l, i) => f(l, i + 1)).join("");
  await z.dodaj("[Content_Types].xml", [`${ZAGLAVLJE}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${svaki((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`]);
  await z.dodaj("_rels/.rels", [`${ZAGLAVLJE}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`]);
  await z.dodaj("xl/workbook.xml", [`${ZAGLAVLJE}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${svaki((l, n) => `<sheet name="${xml(l.naziv)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`]);
  await z.dodaj("xl/_rels/workbook.xml.rels", [`${ZAGLAVLJE}<Relationships xmlns="${P}/relationships">${svaki((_, n) => `<Relationship Id="rId${n}" Type="${R}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${listovi.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`]);
  const x = (n: number) => `<xf numFmtId="${n}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`;
  await z.dodaj("xl/styles.xml", [`${ZAGLAVLJE}<styleSheet xmlns="${M}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${x(0)}${x(49)}${x(164)}${x(4)}<xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`]);
  for (const [i, l] of listovi.entries()) await z.dodaj(`xl/worksheets/sheet${i + 1}.xml`, list(l));
}
