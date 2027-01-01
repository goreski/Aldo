import { useState } from "react";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { polja } from "./Prijava.tsx";

interface Stanje {
  odabrana: { vrsta: string; pristup: Record<string, string> } | null;
  moguce: { vrsta: string; naziv: string; polja: { ime: string; naziv: string; tajno?: boolean; neobvezno?: boolean; zadano?: string }[] }[];
  eposta: string | null;
}
const MojaLozinka = () => <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" required />;

export function Posta() {
  const p = usePodaci<Stanje>("/posta"), [uredi, otvori] = useState<"posta" | "adresa" | null>(null);
  const zatvori = () => otvori(null), gotovo = () => { zatvori(); p.osvjezi(); };
  return (
    <section className="gore">
      <div className="bar"><h2>{tr("E-pošta za potvrde")}</h2><Radnja ikona="postavke" naziv={tr("Postavke e-pošte")} aria-expanded={uredi === "posta"} onClick={() => otvori(uredi === "posta" ? null : "posta")} /></div>
      <p className="mut razmak">{tr("Na e-poštu stižu kodovi kojima administrator potvrđuje brisanje klijenta. Nakon promjene ovih podataka brisanje se zaključava na 24 sata, a ostali administratori dobiju obavijest.")}</p>
      <Ucitano p={p}>{(x) => uredi === "posta" ? <Postavke x={x} gotovo={gotovo} odustani={zatvori} />
        : !x.odabrana ? <><p className="razmak">{tr("Slanje e-pošte nije postavljeno.")}</p><button type="button" onClick={() => otvori("posta")}>{tr("Postavi slanje")}</button></>
        : <>
          <p>{tr`Aldo šalje s adrese ${x.odabrana.pristup.posiljatelj ?? x.moguce.find((m) => m.vrsta === x.odabrana!.vrsta)?.naziv}.`}</p>
          <p className="razmak">{x.eposta ? tr`Vaši kodovi stižu na ${x.eposta}.` : tr("Vaša adresa još nije potvrđena.")}</p>
          {uredi === "adresa" ? <Adresa eposta={x.eposta} gotovo={gotovo} odustani={zatvori} /> : <button type="button" onClick={() => otvori("adresa")}>{x.eposta ? tr("Promijeni moju adresu") : tr("Potvrdi moju adresu")}</button>}
        </>}</Ucitano>
    </section>
  );
}

function Postavke({ x, gotovo, odustani }: { x: Stanje; gotovo: () => void; odustani: () => void }) {
  const [vrsta, odaberi] = useState(x.odabrana?.vrsta ?? x.moguce[0]!.vrsta), s = useSlanje(), prije = x.odabrana?.vrsta === vrsta ? x.odabrana.pristup : null;
  return (
    <form className="obrazac" onSubmit={(e) => {
      const { mojaLozinka, ...pristup } = polja(e), iskljuci = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "iskljuci";
      s.salji(async () => { await (iskljuci ? posalji("/posta/iskljuci", { mojaLozinka }) : posalji("/posta", { mojaLozinka, vrsta, pristup })); gotovo(); });
    }}>
      {x.moguce.length > 1 && <Izbor naziv={tr("Način slanja")} mogucnosti={x.moguce.map((m) => ({ id: m.vrsta, naziv: tr(m.naziv) }))} vrijednost={vrsta} promijeni={odaberi} />}
      <p className="mut">{tr("Podatke za slanje daje vaš pružatelj e-pošte. Neki, na primjer Google, traže posebnu lozinku za aplikacije.")}</p>
      <div className="two" key={vrsta}>{x.moguce.find((m) => m.vrsta === vrsta)!.polja.map((y) => (
        <Polje key={y.ime} naziv={y.tajno && prije ? tr`${tr(y.naziv)}, prazno ostavlja postojeću` : tr(y.naziv)} name={y.ime} type={y.tajno ? "password" : "text"} defaultValue={y.tajno ? "" : prije?.[y.ime] ?? y.zadano ?? ""} autoComplete={y.tajno ? "new-password" : "off"} maxLength={500} required={!y.neobvezno && !(y.tajno && prije)} />))}</div>
      <MojaLozinka />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{s.zauzet ? tr("Provjeravam poslužitelj") : tr("Spremi")}</button>{x.odabrana && <button disabled={s.zauzet} value="iskljuci">{tr("Isključi e-poštu")}</button>}<Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
}

function Adresa({ eposta, gotovo, odustani }: { eposta: string | null; gotovo: () => void; odustani: () => void }) {
  const s = useSlanje(), [adresa, zapamti] = useState<string | null>(null);
  return adresa ? (
    <form key="kod" className="obrazac" onSubmit={(e) => { const p = polja(e); s.salji(async () => { await posalji("/ja/eposta/potvrdi", { adresa, kod: p.kod }); gotovo(); }); }}>
      <p role="status">{tr`Kod je poslan na ${adresa}. Vrijedi ${10} minuta.`}</p>
      <Polje naziv={tr("Kod iz poruke")} name="kod" inputMode="numeric" autoComplete="one-time-code" maxLength={12} autoFocus required />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Potvrdi adresu")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  ) : (
    <form key="adresa" className="obrazac" onSubmit={(e) => { const p = polja(e); s.salji(async () => { await posalji("/ja/eposta", p); zapamti(p.adresa!); }); }}>
      <div className="two"><Polje naziv={tr("E-adresa")} name="adresa" type="email" defaultValue={eposta ?? ""} maxLength={200} autoFocus required /><MojaLozinka /></div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{s.zauzet ? tr("Šaljem") : tr("Pošalji mi kod")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
}
