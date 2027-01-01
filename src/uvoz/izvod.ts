import { XMLParser } from "fast-xml-parser";
import { procitajEur } from "../iznos.ts";
import type { NoviIzvod, NovaStavkaIzvoda } from "../izvodi.ts";
import { Necitljivo } from "./tablica.ts";

export function procitajCamt(sadrzaj: Uint8Array): NoviIzvod[] {
  const tekst = new TextDecoder(/encoding=["']windows-1250/i.test(new TextDecoder("latin1").decode(sadrzaj.slice(0, 200))) ? "windows-1250" : "utf-8").decode(sadrzaj);
  let korijen: Cvor;
  try {
    korijen = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, isArray: (n) => VISE.has(n), processEntities: true }).parse(tekst);
  } catch (e) {
    throw new Necitljivo("Datoteka nije ispravan XML", { cause: e });
  }
  const izvodi = put(korijen, "Document", "BkToCstmrStmt", "Stmt") as Cvor[] | undefined;
  if (!izvodi?.length) throw new Necitljivo("Ovo nije izvod u formatu camt.053. Takav XML preuzmite iz internetskog bankarstva, ili izvod u drugom obliku dajte Claudeu da ga upiše");
  return izvodi.map(izvod);
}

type Cvor = { [k: string]: any };
const VISE = new Set(["Stmt", "Ntry", "Bal", "NtryDtls", "TxDtls", "Ustrd", "Strd", "AddtlRmtInf"]);
const put = (c: any, ...p: string[]): any => p.reduce((x, k) => (Array.isArray(x) ? x[0]?.[k] : x?.[k]), c);
const tekst = (x: any): string | undefined => {
  const t = (typeof x === "object" && x ? x["#text"] : x)?.toString().replace(/\s+/g, " ").trim();
  return t && t !== "NOTPROVIDED" ? t : undefined;
};
const dan = (x: any): string => tekst(put(x, "Dt") ?? put(x, "DtTm"))?.slice(0, 10) ?? "";
const predznak = (c: Cvor) => (tekst(c.CdtDbtInd) === "DBIT" ? -1 : 1);

function iznos(a: any): number {
  const c = procitajEur(tekst(a) ?? "");
  if (c === null) throw new Necitljivo("Izvod ima iznos koji se ne može pročitati");
  if (a["@_Ccy"] && a["@_Ccy"] !== "EUR") throw new Necitljivo(`Izvod je u valuti ${a["@_Ccy"]}. Zasad se čitaju samo izvodi u eurima`);
  return c;
}

function izvod(s: Cvor): NoviIzvod {
  const saldo = (vrste: string[]) => {
    const b = (s.Bal as Cvor[] | undefined)?.find((x) => vrste.includes(tekst(put(x, "Tp", "CdOrPrtry", "Cd")) ?? ""));
    if (!b) throw new Necitljivo("Na izvodu nema početnog ili završnog stanja");
    return { iznos: predznak(b) * iznos(b.Amt), datum: dan(b.Dt) };
  };
  const pocetno = saldo(["OPBD", "PRCD"]), zavrsno = saldo(["CLBD"]), stavke: NovaStavkaIzvoda[] = [];
  for (const n of (s.Ntry as Cvor[] | undefined) ?? []) if ((tekst(put(n.Sts, "Cd") ?? n.Sts) ?? "BOOK") === "BOOK") stavke.push(...stavka(n));
  const iban = tekst(put(s, "Acct", "Id", "IBAN"));
  if (!iban) throw new Necitljivo("Na izvodu nema IBAN-a računa");
  return {
    iban, broj: tekst(s.LglSeqNb) ?? tekst(s.ElctrncSeqNb) ?? tekst(s.Id) ?? zavrsno.datum,
    od: [tekst(put(s, "FrToDt", "FrDtTm"))?.slice(0, 10) ?? zavrsno.datum, ...stavke.map((x) => x.datum)].sort()[0]!, do: zavrsno.datum,
    pocetno: pocetno.iznos, zavrsno: zavrsno.iznos, stavke,
  };
}

function stavka(n: Cvor): NovaStavkaIzvoda[] {
  const ukupno = predznak(n) * iznos(n.Amt), datum = dan(n.BookgDt) || dan(n.ValDt), dijelovi = ((n.NtryDtls as Cvor[] | undefined) ?? []).flatMap((d) => (d.TxDtls as Cvor[] | undefined) ?? []);
  const detalji = (t: Cvor | undefined, c: number): NovaStavkaIzvoda => {
    const uplata = c > 0 !== (tekst(n.RvslInd) === "true"), strana = put(t, "RltdPties", uplata ? "Dbtr" : "Cdtr"), rmt = t?.RmtInf as Cvor | undefined;
    const strd = (rmt?.Strd as Cvor[] | undefined) ?? [];
    return {
      datum, iznos: c,
      partner: tekst(put(strana, "Nm") ?? put(strana, "Pty", "Nm")),
      iban: tekst(put(t, "RltdPties", uplata ? "DbtrAcct" : "CdtrAcct", "Id", "IBAN")),
      poziv: tekst(put(strd, "CdtrRefInf", "Ref")) ?? tekst(put(t, "Refs", "EndToEndId")),
      opis: [...((rmt?.Ustrd as any[] | undefined) ?? []), ...strd.flatMap((x) => x.AddtlRmtInf ?? []), t?.AddtlTxInf, n.AddtlNtryInf].map(tekst).find((x) => x),
      referenca: tekst(put(t, "Refs", "AcctSvcrRef")) ?? tekst(n.AcctSvcrRef) ?? tekst(n.NtryRef),
    };
  };
  if (dijelovi.length > 1) {
    const iznosi = dijelovi.map((t) => put(t, "AmtDtls", "TxAmt", "Amt") ?? t.Amt);
    if (iznosi.every((a) => a !== undefined && (a["@_Ccy"] ?? "EUR") === "EUR")) {
      const c = iznosi.map((a) => Math.sign(ukupno) * iznos(a));
      if (c.reduce((a, b) => a + b, 0) === ukupno) return dijelovi.map((t, i) => detalji(t, c[i]!));
    }
  }
  return [detalji(dijelovi[0], ukupno)];
}
