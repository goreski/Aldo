import { useState } from "react";
import type { UpravljanjeBazom } from "../../src/server/radnjeBaze.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { mnozina, tr, trPoruka } from "./jezik.ts";
import { Potvrda } from "./Kopija.tsx";
import { velicina } from "./oblik.ts";

type Nalaz = { klijent: string; greske: string[] }[];
const NAREDBA = "./server/postavi.sh --baza postgres";
const lokalan = (p: string) => /^(localhost|127\..*|::1)?$/i.test(p.trim());

export function Baza() {
  const stanje = usePodaci<UpravljanjeBazom>("/baza"), provjera = useSlanje();
  const [nalaz, nadjeno] = useState<Nalaz>(), [otvoreno, otvori] = useState(false), [presao, prijedjeno] = useState(false);
  const prijedi = async (mojaLozinka: string | undefined, nova: object) => {
    await posalji("/baza", { mojaLozinka, nova });
    otvori(false);
    nadjeno(undefined);
    prijedjeno(true);
    stanje.osvjezi();
  };
  return (
    <section>
      <h2 className="gore razmak">{tr("Baza podataka")}</h2>
      <Ucitano p={stanje}>{(s) => (
        <dl className="opis">
          <dt>{tr("U upotrebi")}</dt>
          <dd>{s.naziv}<br /><small className="mut">{s.adresa ? tr`${s.adresa.baza} na ${s.adresa.posluzitelj}, korisnik ${s.adresa.korisnik}` : tr("Datoteke u mapi s podacima, bez ičega što treba održavati.")}</small>
            {presao && <p role="status" className="dobro">{tr("Svi su podaci preseljeni. Stara baza ostala je sa strane.")}</p>}</dd>
          <dt>{tr("Veličina")}</dt><dd>{velicina(s.velicina)}, {mnozina(s.klijenata, "klijent", "klijenta", "klijenata")}</dd>
          <dt>{tr("Ispravnost")}</dt>
          <dd>
            {nalaz && <div role="status" className="razmak">
              {nalaz.length === 0 && <p className="dobro">{tr("Knjige svih klijenata su čitave i ispravne.")}</p>}
              {nalaz.map((n) => <p key={n.klijent} className="istaknuto">{n.klijent}: {n.greske.map(trPoruka).join(", ")}</p>)}
            </div>}
            <Greska>{provjera.greska}</Greska>
            <button type="button" disabled={provjera.zauzet} onClick={() => provjera.salji(async () => { nadjeno(undefined); nadjeno(await posalji<Nalaz>("/baza/provjera")); })}>{provjera.zauzet ? tr("Provjeravam") : tr("Provjeri bazu")}</button>
          </dd>
          {s.mijenja && <><dt>{tr("Druga baza")}</dt>
            <dd>
              {s.mijenja === "varijabla" || (s.mijenja === "server" && s.vrsta === "postgres") ? <p>{tr("Bazu određuje onaj tko održava server, postavkom ALDO_BAZA.")}</p>
                : s.mijenja === "server" ? <><p>{tr("Na serveru se na PostgreSQL prelazi ovom naredbom. Podaci se presele sami.")}</p><p className="uredu"><span className="kljuc">{NAREDBA}</span><Radnja ikona="kopiraj" naziv={tr("Kopiraj naredbu")} onClick={() => void navigator.clipboard.writeText(NAREDBA)} /></p></>
                : !otvoreno ? <button type="button" onClick={() => { prijedjeno(false); otvori(true); }}>{s.vrsta === "sqlite" ? tr("Prijeđi na PostgreSQL") : tr("Prijeđi na SQLite")}</button>
                : s.vrsta === "sqlite" ? <UPostgres prijedi={prijedi} odustani={() => otvori(false)} />
                : <Potvrda gumb={tr("Preseli podatke")} radi={tr("Selim podatke")} odustani={() => otvori(false)} posao={(p) => prijedi(p.mojaLozinka, { vrsta: "sqlite" })}>
                    <p>{tr("Svi se podaci sele u datoteke na ovom računalu. Dok to traje, Aldo nitko ne može koristiti.")}</p>
                  </Potvrda>}
            </dd></>}
        </dl>)}</Ucitano>
    </section>
  );
}

function UPostgres({ prijedi, odustani }: { prijedi: (mojaLozinka: string | undefined, nova: object) => Promise<void>; odustani: () => void }) {
  const [posluzitelj, upisi] = useState("localhost"), [odabrano, odaberi] = useState<boolean>(), sifrirano = odabrano ?? !lokalan(posluzitelj);
  return (
    <Potvrda gumb={tr("Preseli podatke")} radi={tr("Selim podatke")} odustani={odustani} posao={({ mojaLozinka, ...p }) => prijedi(mojaLozinka, { vrsta: "postgres", ...p, posluzitelj, sifrirano })}>
      <p>{tr("Za ured u kojem više ljudi radi istodobno. Treba vam prazna baza na PostgreSQL-u 16 ili novijem, a podatke za spajanje daje onaj tko ga održava.")}</p>
      <div className="two">
        <Polje naziv={tr("Poslužitelj")} value={posluzitelj} onChange={(e) => upisi(e.target.value)} maxLength={253} autoFocus required />
        <Polje naziv={tr("Vrata")} name="vrata" type="number" min={1} max={65535} defaultValue={5432} required />
        <Polje naziv={tr("Naziv baze")} name="baza" maxLength={63} autoComplete="off" required />
        <Polje naziv={tr("Korisnik baze")} name="korisnik" maxLength={63} autoComplete="off" required />
      </div>
      <Polje naziv={tr("Lozinka baze")} name="lozinka" type="password" maxLength={500} autoComplete="off" required />
      <label className="kvacica"><input type="checkbox" checked={sifrirano} onChange={(e) => odaberi(e.target.checked)} /> {tr("Šifrirana veza, uz valjan certifikat poslužitelja")}</label>
      <p>{tr("Aldo prvo provjeri vezu, a zatim preseli sve ili ništa. Dok to traje, nitko ga ne može koristiti.")}</p>
    </Potvrda>
  );
}
