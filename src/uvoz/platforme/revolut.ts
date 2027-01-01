import { komada, novac, type Platforma, prazno, type Razlog, reference, trenutak, uOpis } from "./platforma.ts";

const BEZ_UCINKA = /^(CASH (TOP-UP|WITHDRAWAL)|TRANSFER (FROM|TO) .*|CUSTODY FEE( REVERSAL)?)$/;

export const revolut: Platforma = {
  naziv: "Revolut",
  uputa: "U dijelu Ulaganja otvorite Dokumenti, pa Izvod računa za dionice, i odaberite Excel od otvaranja računa.",
  prepoznaj: (s) => ["ticker", "type", "quantity", "price per share", "total amount"].every((x) => s.includes(x)),
  procitaj(redci) {
    const p = prazno(), ref = reference("revolut");
    for (const r of redci) {
      const vrsta = r.uzmi("type").toUpperCase(), oznaka = r.uzmi("ticker").toUpperCase(), kad = trenutak(r.uzmi("date")), valuta = r.uzmi("currency").toUpperCase(), k = komada(r.uzmi("quantity")), iznos = novac(r.uzmi("total amount").replace(/[A-Z$€£]/gi, ""));
      const rucno = (razlog: Razlog) => p.rucno.push({ redak: r.broj, opis: [vrsta, oznaka, kad].map(uOpis).filter(Boolean).join(", "), razlog });
      const referenca = () => ref(r.uzmi("date"), vrsta, oznaka, r.uzmi("quantity"), r.uzmi("total amount"));
      const trgovina = /^(BUY|SELL) - /.exec(vrsta);
      if (BEZ_UCINKA.test(vrsta)) p.bezUcinka++;
      else if (trgovina) {
        if (!kad || !k || iznos === null || !oznaka || !valuta) { rucno("nepotpuno"); continue; }
        p.poslovi.push({ ...kad, vrsta: trgovina[1] === "BUY" ? "kupnja" : "prodaja", oznaka, komada: Math.abs(k), valuta, iznos: Math.abs(iznos), trosak: 0, referenca: referenca() });
      } else if (vrsta === "DIVIDEND") {
        if (!kad || !iznos || !valuta) { rucno("nepotpuno"); continue; }
        if (iznos < 0) { rucno("ispravak"); continue; }
        p.primici.push({ datum: kad.datum, vrsta: "dividenda", oznaka: oznaka || undefined, valuta, primljeno: iznos, porezVan: null, referenca: referenca() });
      } else if (vrsta.startsWith("DIVIDEND TAX")) rucno("ispravak");
      else if (vrsta === "STOCK SPLIT" && k && k > 0) {
        if (!kad || !oznaka) { rucno("nepotpuno"); continue; }
        p.poslovi.push({ ...kad, vrsta: "podjela", oznaka, komada: k, valuta: "EUR", iznos: 0, trosak: 0, referenca: referenca(), provjeri: "podjela" });
      } else if (/SPLIT|SPINOFF|SPIN-OFF|MERGER/.test(vrsta)) rucno("dogadaj");
      else rucno("nepoznato");
    }
    return p;
  },
};
