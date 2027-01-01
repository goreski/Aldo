import { omjer } from "../../iznos.ts";
import type { VrstaPrimitka } from "../../primici.ts";
import { broj, drzavaIzIsina, komada, novac, type Platforma, prazno, type Razlog, type Redak, reference, trenutak, uOpis } from "./platforma.ts";

const NAKNADE = ["currency conversion fee", "transaction fee", "finra fee", "stamp duty", "stamp duty reserve tax", "french transaction tax", "deposit fee"];
const BEZ_UCINKA = /^(deposit|withdrawal|card (credit|debit|refund)|currency conversion|spending cashback|new card cost)$/;
const DOGADAJ = /^(stock distribution|custom stock distribution|spin.?off|stock split)$/;
const PRIMICI: [RegExp, VrstaPrimitka][] = [[/^dividend\b(?!.*adjustment)/, "dividenda"], [/^interest on cash$/, "kamata"], [/^(share )?lending interest$/, "pozajmica"]];

function ukupno(r: Redak): { iznos: number; valuta: string } | null {
  const valuta = r.uzmi("currency (total)"), t = r.uzmi("total");
  if (t && valuta) { const iznos = novac(t); return iznos === null ? null : { iznos: Math.abs(iznos), valuta }; }
  for (const v of ["EUR", "GBP", "USD", "CHF", "PLN", "CZK", "RON", "HUF", "BGN", "SEK", "NOK", "DKK"]) {
    const iznos = novac(r.uzmi(`total (${v.toLowerCase()})`));
    if (iznos !== null) return { iznos: Math.abs(iznos), valuta: v };
  }
  return null;
}

function zadrzano(r: Redak, neto: { iznos: number; valuta: string }): number | null {
  const t = r.uzmi("withholding tax");
  const porez = broj(t || "0", 6);
  if (!porez) return porez;
  const valuta = r.uzmi("currency (withholding tax)"), k = komada(r.uzmi("no. of shares")), cijena = broj(r.uzmi("price / share"), 6), valutaCijene = r.uzmi("currency (price / share)");
  if (valuta === neto.valuta) return Math.round(Math.abs(porez) / 10_000);
  if (!k || !cijena || (valuta !== valutaCijene && !(valuta === "GBP" && valutaCijene === "GBX") && !(valuta === "GBX" && valutaCijene === "GBP"))) return null;
  const uCijeni = Math.abs(porez) * (valuta === valutaCijene ? 1 : valutaCijene === "GBX" ? 100 : 0.01), isplaceno = omjer(k, cijena, 1e8);
  return isplaceno ? omjer(neto.iznos, Math.round(uCijeni), isplaceno) : null;
}

export const trading212: Platforma = {
  naziv: "Trading 212",
  uputa: "U aplikaciji otvorite History, pritisnite izvoz i odaberite CSV sa svim vrstama podataka, od otvaranja računa.",
  prepoznaj: (s) => s.includes("action") && s.includes("no. of shares") && s.includes("isin"),
  procitaj(redci) {
    const p = prazno(), ref = reference("t212"), podjele = new Map<string, { staro?: number; novo?: number; r: Redak }>();
    for (const r of redci) {
      const radnja = r.uzmi("action").trim(), a = radnja.toLowerCase(), isin = r.uzmi("isin").toUpperCase(), simbol = r.uzmi("ticker").toUpperCase(), naziv = r.uzmi("name") || undefined, kad = trenutak(r.uzmi("time (utc)", "time")), oznaka = isin || simbol;
      const rucno = (razlog: Razlog) => p.rucno.push({ redak: r.broj, opis: [radnja, naziv ?? oznaka, kad].map(uOpis).filter(Boolean).join(", "), razlog });
      const referenca = () => { const id = r.uzmi("id"); return id ? ref(id) : ref(r.uzmi("time (utc)", "time"), radnja, oznaka, r.uzmi("no. of shares"), r.uzmi("total", "total (eur)", "total (gbp)")); };
      const trgovina = /^(?:market|limit|stop|stop limit) (buy|sell)$/.exec(a), primitak = PRIMICI.find(([o]) => o.test(a));
      if (BEZ_UCINKA.test(a)) p.bezUcinka++;
      else if (trgovina) {
        const k = komada(r.uzmi("no. of shares")), u = ukupno(r);
        if (!kad || !k || !u || !oznaka) { rucno("nepotpuno"); continue; }
        const trosak = NAKNADE.reduce((z, n) => z + (r.uzmi(`currency (${n})`) === u.valuta ? Math.abs(novac(r.uzmi(n)) ?? 0) : 0), 0), kupnja = trgovina[1] === "buy";
        p.poslovi.push({ ...kad, vrsta: kupnja ? "kupnja" : "prodaja", oznaka, simbol: simbol || undefined, naziv, komada: Math.abs(k), valuta: u.valuta, iznos: kupnja ? Math.max(0, u.iznos - trosak) : u.iznos + trosak, trosak: kupnja ? Math.min(trosak, u.iznos) : trosak, referenca: referenca() });
      } else if (a === "dividend adjustment") rucno("ispravak");
      else if (primitak) {
        const u = ukupno(r);
        if (!kad || !u?.iznos) { rucno("nepotpuno"); continue; }
        p.primici.push({ datum: kad.datum, vrsta: primitak[1], oznaka: oznaka || undefined, naziv, drzava: drzavaIzIsina(isin), valuta: u.valuta, primljeno: u.iznos, porezVan: zadrzano(r, u), referenca: referenca() });
      } else if (/^stock split (open|close)$/.test(a)) {
        const k = komada(r.uzmi("no. of shares")), kljuc = `${isin}|${kad?.datum}`, x = podjele.get(kljuc) ?? { r };
        if (!kad || !k) { rucno("nepotpuno"); continue; }
        x[a.endsWith("open") ? "novo" : "staro"] = Math.abs(k);
        podjele.set(kljuc, x);
        if (x.novo === undefined || x.staro === undefined) continue;
        podjele.delete(kljuc);
        if (x.novo !== x.staro) p.poslovi.push({ ...kad, vrsta: "podjela", oznaka, simbol: simbol || undefined, naziv, komada: x.novo - x.staro, valuta: "EUR", iznos: 0, trosak: 0, referenca: ref("podjela", kljuc), provjeri: "podjela" });
      } else if (DOGADAJ.test(a)) rucno("dogadaj");
      else if (a === "transfer in") rucno("prijenos");
      else if (a === "transfer out") p.bezUcinka++;
      else rucno("nepoznato");
    }
    for (const { r } of podjele.values()) p.rucno.push({ redak: r.broj, opis: `${r.uzmi("action")}, ${r.uzmi("name", "ticker")}`, razlog: "dogadaj" });
    return p;
  },
};
