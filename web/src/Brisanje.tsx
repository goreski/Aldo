import { useState } from "react";
import type { ObrisaniKlijent, SadrzajKlijenta, Tvrtka, ZapisBrisanja } from "../../src/ured.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, ImeKlijenta, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { mnozina, tr } from "./jezik.ts";
import { datum, kada } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { zamijeni } from "./povratak.ts";

type Zapreka = { razlog: "posta" | "adresa" | "odgoda"; od?: string } | null;

function Zapreka({ z }: { z: NonNullable<Zapreka> }) {
  if (z.razlog === "odgoda") return <p>{tr`Adresa ili postavke e-pošte nedavno su promijenjene. Zbog sigurnosti se klijent može obrisati od ${kada(z.od!)}.`}</p>;
  return <p>{z.razlog === "posta" ? tr("Brisanje se potvrđuje kodom koji stiže e-poštom, a slanje e-pošte još nije postavljeno.") : tr("Brisanje se potvrđuje kodom koji stiže e-poštom, a vaša adresa još nije potvrđena.")} <a href="#/povezivanje">{tr("Postavite e-poštu na ekranu Povezivanje")}</a>.</p>;
}

function Potvrda<T>({ put, naziv, gumb, gotovo, odustani }: { put: string; naziv: string; gumb: string; gotovo: (x: T) => void; odustani: () => void }) {
  const s = useSlanje(), [upisan, upisi] = useState(""), [poslano, zapamti] = useState<{ eposta: string; minuta: number } | null>(null);
  if (poslano) return (
    <form key="kod" className="obrazac" onSubmit={(e) => { const p = polja(e); s.salji(async () => gotovo(await posalji<T>(`${put}/potvrdi`, { kod: p.kod }))); }}>
      <p role="status">{tr`Kod je poslan na ${poslano.eposta}. Vrijedi ${poslano.minuta} minuta.`}</p>
      <Polje naziv={tr("Kod iz poruke")} name="kod" inputMode="numeric" autoComplete="one-time-code" maxLength={12} autoFocus required />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{gumb}</button><button type="button" onClick={() => zapamti(null)}>{tr("Zatraži novi kod")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
  return (
    <form key="naziv" className="obrazac" onSubmit={(e) => { const p = polja(e); s.salji(async () => zapamti(await posalji(put, { naziv: upisan, lozinka: p.lozinka }))); }}>
      <p>{tr("Za potvrdu upišite puni naziv klijenta:")} <strong>{naziv}</strong></p>
      <div className="two">
        <Polje naziv={tr("Naziv klijenta")} value={upisan} onChange={(e) => upisi(e.target.value)} autoComplete="off" spellCheck={false} autoFocus required />
        <Polje naziv={tr("Vaša lozinka za Aldo")} name="lozinka" type="password" autoComplete="current-password" required />
      </div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet || upisan.trim() !== naziv.trim()}>{s.zauzet ? tr("Šaljem") : tr("Pošalji mi kod")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
}

const Rokovi = () => <p>{tr("Zakon o računovodstvu traži da se poslovne knjige i isprave čuvaju najmanje 11 godina, a analitička evidencija plaća i godišnji financijski izvještaji trajno. Rok teče od kraja poslovne godine.")}</p>;

export function IzbaciTestnu({ naziv, gotovo, odustani }: { naziv: string; gotovo: () => void; odustani: () => void }) {
  const s = useSlanje();
  return (
    <div className="razmak">
      <div className="pitanje razmak stackv">
        <p>{tr`${naziv} ima samo izmišljene podatke. Briše se zajedno sa svime što ste u njoj upisali i ne može se vratiti.`}</p>
        <p>{tr("Ostali klijenti ostaju kakvi jesu.")}</p>
      </div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button type="button" className="go" autoFocus disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji("/testna/izbaci"); gotovo(); })}>{tr("Izbaci testnu tvrtku")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </div>
  );
}

export function BrisanjeKlijenta({ t, promjena }: { t: Tvrtka; promjena: () => void }) {
  const [otvoreno, otvori] = useState(false);
  if (t.testna) return (
    <section className="gore">
      <h2>{tr("Testna tvrtka")}</h2>
      <p className="mut razmak">{tr("Došla je s Aldom i služi za učenje i isprobavanje. Ako vam smeta, izbacite je. Neće se sama vratiti.")}</p>
      {otvoreno ? <IzbaciTestnu naziv={t.naziv} odustani={() => otvori(false)} gotovo={() => { zamijeni("#/"); promjena(); }} /> : <button type="button" onClick={() => otvori(true)}>{tr("Izbaci testnu tvrtku")}</button>}
    </section>
  );
  return (
    <section className="gore">
      <h2>{tr("Brisanje klijenta")}</h2>
      <p className="mut razmak">{tr("Obrisani klijent nestaje svima, ali ga administrator još može vratiti sa svim knjigama. Trajno se može obrisati tek nakon 30 dana.")}</p>
      {otvoreno ? <Obrazac t={t} promjena={promjena} odustani={() => otvori(false)} /> : <button type="button" onClick={() => otvori(true)}>{tr("Obriši klijenta")}</button>}
    </section>
  );
}

function Obrazac({ t, promjena, odustani }: { t: Tvrtka; promjena: () => void; odustani: () => void }) {
  const put = `/tvrtke/${t.id}/brisanje`, p = usePodaci<{ sadrzaj: SadrzajKlijenta; zapreka: Zapreka }>(put);
  return <Ucitano p={p}>{({ sadrzaj: s, zapreka }) => (
    <>
      <div className="pitanje razmak stackv">
        <p>{tr`Klijent ima: ${mnozina(s.temeljnica, "temeljnicu", "temeljnice", "temeljnica")}, ${mnozina(s.racuna, "račun", "računa", "računa")} i ${mnozina(s.dokumenata, "dokument", "dokumenta", "dokumenata")}.`}
          {s.prvoKnjizenje && <> {tr`Knjiženja su od ${datum(s.prvoKnjizenje)} do ${datum(s.zadnjeKnjizenje!)}`}</>}</p>
        {s.temeljnica > 0 && <Rokovi />}
        {s.neposlano > 0 && <p className="istaknuto">{tr`Računa koji još nisu poslani Poreznoj upravi ili kupcu: ${s.neposlano}. Nakon brisanja Aldo ih više neće slati.`}</p>}
        {zapreka && <Zapreka z={zapreka} />}
      </div>
      {zapreka ? <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} />
        : <Potvrda put={put} naziv={t.naziv} gumb={tr("Obriši klijenta")} odustani={odustani} gotovo={() => { zamijeni("#/"); promjena(); }} />}
    </>)}</Ucitano>;
}

const STO = { obrisan: tr("Obrisan"), vracen: tr("Vraćen"), trajno: tr("Trajno obrisan") };

export interface Brisanja { klijenti: ObrisaniKlijent[]; povijest: ZapisBrisanja[]; zapreka: Zapreka }

export function ObrisaniKlijenti({ b: { klijenti, zapreka }, promjena }: { b: Brisanja; promjena: () => void }) {
  const s = useSlanje(), [brise, otvori] = useState<string | null>(null), [poruka, javi] = useState(""), odabran = klijenti.find((k) => k.id === brise);
  return (
    <>
      {poruka && <p role="status" className="dobro">{poruka}</p>}
      <Greska>{s.greska}</Greska>
      {odabran && (
        <div className="razmak">
          <div className="pitanje razmak stackv">
            <p>{tr`${odabran.naziv} više se neće moći vratiti u Aldu. Brišu se i njegova prava pristupa, certifikat i podaci za posrednika.`}</p>
            <p>{tr("Knjige i dokumenti premještaju se u mapu arhiva, u mapi s podacima. Aldo je ne briše, pa je sačuvajte dok traju zakonski rokovi.")}</p>
            <Rokovi />
            {zapreka && <Zapreka z={zapreka} />}
          </div>
          {zapreka ? <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(null)} />
            : <Potvrda<{ arhiva: string | null }> key={odabran.id} put={`/obrisani/${odabran.id}/trajno`} naziv={odabran.naziv} gumb={tr("Trajno obriši")} odustani={() => otvori(null)}
              gotovo={({ arhiva }) => { otvori(null); javi(arhiva ? tr`Klijent je trajno obrisan. Knjige su u mapi ${arhiva}.` : tr("Klijent je trajno obrisan.")); promjena(); }} />}
        </div>)}
      {!klijenti.length ? <p className="mut">{tr("Nema obrisanih klijenata. Obrisanog klijenta odavde možete vratiti sa svim knjigama.")}</p> : (
        <table className="stack">
          <thead><tr><th>{tr("Naziv")}</th><th>{tr("OIB")}</th><th>{tr("Obrisan")}</th><th>{tr("Trajno brisanje")}</th><th className="n">{tr("Radnja")}</th></tr></thead>
          <tbody>{klijenti.map((k) => (
            <tr key={k.id}>
              <td data-l={tr("Naziv")}><ImeKlijenta {...k} /></td>
              <td data-l={tr("OIB")}>{k.oib ?? tr("nije upisan")}</td>
              <td data-l={tr("Obrisan")}>{kada(k.obrisana)}</td>
              <td data-l={tr("Trajno brisanje")}>{Date.parse(k.trajnoOd) > Date.now() ? tr`moguće od ${kada(k.trajnoOd)}` : <button type="button" className="lnk" onClick={() => { javi(""); otvori(k.id); }}>{tr("Trajno obriši")}</button>}</td>
              <td className="n" data-l={tr("Radnja")}><Radnja ikona="storno" naziv={tr("Vrati klijenta")} className="uzrub" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`/obrisani/${k.id}/vrati`); otvori(null); javi(tr`Klijent ${k.naziv} je vraćen.`); promjena(); })} /></td>
            </tr>))}
          </tbody>
        </table>)}
    </>
  );
}

export function ZapisiBrisanja({ zapisi }: { zapisi: ZapisBrisanja[] }) {
  if (!zapisi.length) return <p className="mut">{tr("Još ništa nije obrisano.")}</p>;
  return (
    <table className="stack">
      <thead><tr><th>{tr("Kada")}</th><th>{tr("Klijent")}</th><th>{tr("Radnja")}</th><th>{tr("Osoba")}</th></tr></thead>
      <tbody>{zapisi.map((z) => (
        <tr key={z.id}><td data-l={tr("Kada")}>{kada(z.kada)}</td><td data-l={tr("Klijent")}>{z.naziv}{z.oib && <small>{z.oib}</small>}</td><td data-l={tr("Radnja")}>{STO[z.radnja]}{z.arhiva && <small>{z.arhiva}</small>}</td><td data-l={tr("Osoba")}>{z.ime}</td></tr>))}
      </tbody>
    </table>
  );
}
