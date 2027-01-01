import { komada, novac, type Platforma, prazno, type Razlog, type Redak, reference, trenutak, uOpis } from "./platforma.ts";

const NOVAC = new Set(["EUR", "USD", "GBP", "CAD", "AUD", "CHF", "JPY", "PLN", "SEK", "NOK", "DKK", "CZK"]);
const STARI: Record<string, string> = { XXBT: "BTC", XBT: "BTC", XXDG: "DOGE", XDG: "DOGE", ETH2: "ETH", ...Object.fromEntries(["ETH", "ETC", "LTC", "XRP", "XLM", "XMR", "ZEC", "REP", "MLN"].map((x) => [`X${x}`, x])) };
export function imovina(t: string): string {
  const [o, nastavak] = t.toUpperCase().split(".") as [string, string?], c = nastavak ? o.replace(/(?<=[A-Z]{2})\d{2}$/, "") : o;
  return STARI[c] ?? (c[0] === "Z" && NOVAC.has(c.slice(1)) ? c.slice(1) : c);
}
const PREMJESTAJ = /^(allocation|deallocation|autoallocation|autoallocate|migration|spottostaking|stakingfromspot|stakingtospot|spotfromstaking|spottofutures|spotfromfutures)$/;
const PAR = new Set(["trade", "spend", "receive", "conversion"]);

export const kraken: Platforma = {
  naziv: "Kraken",
  uputa: "Na webu pritisnite ikonu profila, pa Documents i Create Export. Odaberite Ledgers, razdoblje od otvaranja računa i oblik CSV.",
  prepoznaj: (s) => ["refid", "type", "asset", "amount", "fee"].every((x) => s.includes(x)),
  procitaj(redci) {
    const p = prazno(), ref = reference("kraken"), poslovi = new Map<string, Redak[]>();
    const opis = (r: Redak) => [r.uzmi("type"), r.uzmi("subtype"), `${r.uzmi("amount")} ${imovina(r.uzmi("asset"))}`, trenutak(r.uzmi("time"))].map(uOpis).filter(Boolean).join(", ");
    const rucno = (r: Redak, razlog: Razlog) => p.rucno.push({ redak: r.broj, opis: opis(r), razlog });
    for (const r of redci) {
      const vrsta = r.uzmi("type").toLowerCase(), podvrsta = r.uzmi("subtype").toLowerCase(), a = imovina(r.uzmi("asset")), fiat = NOVAC.has(a), dolazi = !r.uzmi("amount").startsWith("-");
      if (!r.uzmi("txid")) { p.bezUcinka++; continue; }
      if (PAR.has(vrsta)) { const k = r.uzmi("refid"); poslovi.set(k, [...(poslovi.get(k) ?? []), r]); continue; }
      if (PREMJESTAJ.test(podvrsta) || vrsta === "withdrawal" || (vrsta === "deposit" && fiat)) p.bezUcinka++;
      else if (vrsta === "deposit") rucno(r, "prijenos");
      else if ((["earn", "staking"].includes(vrsta) && dolazi && ["reward", ""].includes(podvrsta)) || vrsta === "invite bonus" || vrsta === "reward") {
        const kad = trenutak(r.uzmi("time")), referenca = ref(r.uzmi("txid"));
        if (!kad) { rucno(r, "nepotpuno"); continue; }
        if (fiat) {
          const iznos = (novac(r.uzmi("amount")) ?? 0) - (novac(r.uzmi("fee")) ?? 0);
          if (iznos > 0) p.primici.push({ datum: kad.datum, vrsta: "kamata", oznaka: a, valuta: a, primljeno: iznos, porezVan: 0, referenca }); else p.bezUcinka++;
          continue;
        }
        const k = (komada(r.uzmi("amount")) ?? 0) - (komada(r.uzmi("fee")) ?? 0);
        if (k > 0) p.poslovi.push({ ...kad, vrsta: "dobiveno", oznaka: a, kripto: true, komada: k, valuta: "EUR", iznos: 0, trosak: 0, referenca, provjeri: "dobiveno" }); else p.bezUcinka++;
      } else rucno(r, ["margin trade", "margin", "rollover", "settled"].includes(vrsta) ? "poluga" : "nepoznato");
    }
    for (const [refid, svi] of poslovi) {
      const promjena = (r: Redak) => komada(r.uzmi("amount")), dano = svi.filter((r) => (promjena(r) ?? 0) < 0), primljeno = svi.filter((r) => (promjena(r) ?? 0) > 0), d = dano[0], b = primljeno[0], prvi = svi[0]!;
      if (dano.length !== 1 || primljeno.length !== 1 || !d || !b) { for (const r of svi) if (promjena(r)) rucno(r, svi.length === 1 && b ? "prijenos" : "nepoznato"); continue; }
      const kad = trenutak(prvi.uzmi("time")), [da, ba] = [imovina(d.uzmi("asset")), imovina(b.uzmi("asset"))], [df, bf] = [NOVAC.has(da), NOVAC.has(ba)];
      if (da === ba || (df && bf)) { p.bezUcinka += svi.length; continue; }
      const daoKomada = Math.abs(promjena(d)!) + (komada(d.uzmi("fee")) ?? 0), dobioKomada = promjena(b)! - (komada(b.uzmi("fee")) ?? 0), cijena = (r: Redak) => ({ iznos: Math.abs(novac(r.uzmi("amount")) ?? 0), trosak: Math.abs(novac(r.uzmi("fee")) ?? 0) });
      if (!kad || daoKomada <= 0 || dobioKomada <= 0) { rucno(prvi, "nepotpuno"); continue; }
      const zajedno = { ...kad, kripto: true, referenca: ref(refid) };
      if (df) p.poslovi.push({ ...zajedno, vrsta: "kupnja", oznaka: ba, komada: dobioKomada, valuta: da, ...cijena(d) });
      else if (bf) p.poslovi.push({ ...zajedno, vrsta: "prodaja", oznaka: da, komada: daoKomada, valuta: ba, ...cijena(b) });
      else p.poslovi.push({ ...zajedno, vrsta: "zamjena", oznaka: da, komada: daoKomada, uOznaka: ba, uKomada: dobioKomada, valuta: "EUR", iznos: 0, trosak: 0 });
    }
    return p;
  },
};
