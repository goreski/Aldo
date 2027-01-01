import { drzavaIzIsina, komada, novac, type Platforma, prazno, type Razlog, reference, trenutak, uOpis } from "./platforma.ts";

const BEZ_UCINKA = /^(CARD_\w+|CUSTOMER_\w+|TRANSFER_(IN|OUT|INBOUND|OUTBOUND|INSTANT_\w+)|INPAYMENT|PRE_DETERMINED_TAX_BASE)$/;
const bezOmota = (o: string) => /^XF000([A-Z]+)\d{4}$/.exec(o)?.[1] ?? o;

export const traderepublic: Platforma = {
  naziv: "Trade Republic",
  uputa: "U aplikaciji otvorite Postavke i izvezite transakcije u CSV, od otvaranja računa.",
  prepoznaj: (s) => ["datetime", "type", "asset_class", "symbol", "amount"].every((x) => s.includes(x)),
  procitaj(redci) {
    const p = prazno(), ref = reference("tr");
    for (const r of redci) {
      const vrsta = r.uzmi("type").toUpperCase(), klasa = r.uzmi("asset_class").toUpperCase(), kripto = klasa === "CRYPTO" || undefined, simbol = r.uzmi("symbol").toUpperCase(), oznaka = kripto ? bezOmota(simbol) : simbol, naziv = r.uzmi("name") || undefined, kad = trenutak(r.uzmi("datetime", "date"));
      const k = Math.abs(komada(r.uzmi("shares")) ?? 0), iznos = novac(r.uzmi("amount")), trosak = Math.abs(novac(r.uzmi("fee")) ?? 0), porez = Math.abs(novac(r.uzmi("tax")) ?? 0), valuta = r.uzmi("currency") || "EUR";
      const rucno = (razlog: Razlog) => p.rucno.push({ redak: r.broj, opis: [vrsta, naziv ?? oznaka, kad].map(uOpis).filter(Boolean).join(", "), razlog });
      const referenca = () => { const id = r.uzmi("transaction_id"); return id ? ref(id) : ref(r.uzmi("datetime", "date"), vrsta, simbol, r.uzmi("shares"), r.uzmi("amount")); };
      const posao = { oznaka, naziv, kripto, valuta };
      if (BEZ_UCINKA.test(vrsta)) p.bezUcinka++;
      else if (klasa === "DERIVATIVE") rucno("poluga");
      else if (vrsta === "BUY" || vrsta === "SELL" || (vrsta === "FINAL_MATURITY" && k)) {
        if (!kad || !k || iznos === null || !oznaka) { rucno("nepotpuno"); continue; }
        p.poslovi.push({ ...kad, vrsta: vrsta === "BUY" ? "kupnja" : "prodaja", ...posao, komada: k, iznos: Math.abs(iznos), trosak: vrsta === "BUY" ? trosak + porez : trosak, referenca: referenca() });
      } else if (["DIVIDEND", "DISTRIBUTION", "INTEREST_PAYMENT"].includes(vrsta)) {
        if (!kad || !iznos) { rucno("nepotpuno"); continue; }
        if (iznos < 0) { rucno("ispravak"); continue; }
        const kamata = vrsta === "INTEREST_PAYMENT", obveznica = klasa === "BOND";
        p.primici.push({ datum: kad.datum, vrsta: kamata || obveznica ? "kamata" : "dividenda", oznaka: oznaka || undefined, naziv, drzava: drzavaIzIsina(simbol) ?? (kamata ? "DE" : undefined), valuta, primljeno: Math.max(0, iznos - porez), porezVan: porez, izuzeto: obveznica || undefined, referenca: referenca() });
      } else if (vrsta === "FREE_RECEIPT" && k) {
        if (!kad || !oznaka) { rucno("nepotpuno"); continue; }
        p.poslovi.push({ ...kad, vrsta: "dobiveno", ...posao, valuta: "EUR", komada: k, iznos: 0, trosak: 0, referenca: referenca(), provjeri: "dobiveno" });
      } else if (/^(SPLIT|REVERSE_SPLIT|SPIN_OFF|MERGER|\w*MATURITY\w*|EARNINGS)$/.test(vrsta)) rucno("dogadaj");
      else rucno("nepoznato");
    }
    return p;
  },
};
