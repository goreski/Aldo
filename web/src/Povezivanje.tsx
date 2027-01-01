import { useState } from "react";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Tvrtka } from "../../src/ured.ts";
import { Model } from "./Model.tsx";
import { OdabirTvrtki } from "./OdabirTvrtki.tsx";
import { Posta } from "./Posta.tsx";
import { OstaleRadnje } from "./Povijest.tsx";
import { polja } from "./Prijava.tsx";
import { tr } from "./jezik.ts";
import { datum, uIso } from "./oblik.ts";
import { OSOBNI } from "./osobni.ts";

interface Veze { kljucevi: { id: string; ime: string; osobni: boolean; stvoren: string; koristen: string | null }[]; tvrtke: Pick<Tvrtka, "id" | "naziv" | "vrsta">[] }

const dan = (t: string) => datum(uIso(new Date(t)));

export function Povezivanje({ promjena }: { promjena: () => void }) {
  const p = usePodaci<Veze>("/veze"), s = useSlanje(), [kljuc, zapamti] = useState<string | null>(null), [nova, otvori] = useState(false), [gasi, ugasi] = useState<string | null>(null), [dopusta, dopusti] = useState<string | null>(null), [drugi, odaberi] = useState(false), adresa = `${location.origin}/mcp`;
  const osobni = (id: string, dopusteno: boolean) => s.salji(async () => { await posalji(`/veze/${id}/osobni`, { dopusteno }); dopusti(null); p.osvjezi(); });
  return (
    <>
      <div className="bar"><h1>{tr("Povezivanje")}</h1><Radnja ikona="nova" className="go nova" naziv={tr("Poveži agenta")} aria-expanded={nova} onClick={() => { zapamti(null); otvori(!nova); }} /></div>
      <p className="mut razmak">{tr("Claude ili drugi agent čita knjige, prima dokumente i priprema prijedloge. Knjižite samo vi, na ekranu Provjera. Ono što agent pročita odlazi onome tko ga pruža, na primjer Anthropicu, pa mu dajte samo tvrtke za koje je to dogovoreno.")}</p>
      <Greska>{s.greska}</Greska>
      {kljuc && (
        <section className="stackv obrazac" role="status">
          <div className="seg"><button type="button" aria-pressed={!drugi} onClick={() => odaberi(false)}>Claude Desktop</button><button type="button" aria-pressed={drugi} onClick={() => odaberi(true)}>{tr("Drugi program")}</button></div>
          {drugi ? <ol className="koraci">
            <li>{tr("U programu koji podržava MCP dodajte server s vezom Streamable HTTP i ovom adresom.")}
              <div className="uredu"><p className="dobro kljuc">{adresa}</p><Radnja ikona="kopiraj" naziv={tr("Kopiraj adresu")} onClick={() => navigator.clipboard.writeText(adresa)} /></div></li>
            <li>{tr("Kao zaglavlje Authorization upišite ovo. Više se neće prikazati.")}
              <div className="uredu"><p className="dobro kljuc">Bearer {kljuc}</p><Radnja ikona="kopiraj" naziv={tr("Kopiraj zaglavlje")} onClick={() => navigator.clipboard.writeText(`Bearer ${kljuc}`)} /></div></li>
            <li>{tr("Provjerite gdje taj program sprema podatke. Za stvarne klijente treba pružatelj s kojim imate ugovor o obradi podataka.")}</li>
          </ol> : <>
          <h2>{tr("Još tri koraka na računalu s Claude Desktopom")}</h2>
          <ol className="koraci">
            <li><a href="/api/v1/aldo.mcpb" download>{tr("Preuzmite proširenje za Claude Desktop")}</a> {tr("i otvorite ga dvostrukim klikom.")}</li>
            <li>{tr("Kad zatraži ključ, zalijepite ovaj. Više se neće prikazati.")}
              <div className="uredu"><p className="dobro kljuc">{kljuc}</p><Radnja ikona="kopiraj" naziv={tr("Kopiraj ključ")} onClick={() => navigator.clipboard.writeText(kljuc)} /></div></li>
            <li>{tr("Odaberite mapu iz koje Claude smije uzimati dokumente, uključite proširenje i u razgovoru napišite: „Koje tvrtke vidiš u Aldu?”")}</li>
          </ol></>}
          <button type="button" onClick={() => zapamti(null)}>{tr("Gotovo")}</button>
        </section>
      )}
      <Ucitano p={p}>{(v) => (
        <>
          {nova && <NovaVeza tvrtke={v.tvrtke} gotovo={(k) => { zapamti(k); otvori(false); p.osvjezi(); }} />}
          {!v.kljucevi.length ? <p className="mut">{tr("Još nema spojenih agenata.")}</p> : (
            <table className="stack">
              <thead><tr><th>{tr("Naziv")}</th><th>{tr("Spojen")}</th><th>{tr("Zadnje korištenje")}</th><th>{tr("Osobni podaci")}</th><th /></tr></thead>
              <tbody>{v.kljucevi.map((k) => (
                <tr key={k.id}><td data-l={tr("Naziv")}>{k.ime}</td><td data-l={tr("Spojen")}>{dan(k.stvoren)}</td><td data-l={tr("Korišten")}>{k.koristen ? dan(k.koristen) : tr("još nije")}</td>
                  <td data-l={tr("Osobni podaci")}><label className="kvacica"><input type="checkbox" checked={k.osobni} disabled={s.zauzet} aria-label={tr`Osobni podaci za ${k.ime}`} onChange={() => (k.osobni ? osobni(k.id, false) : dopusti(k.id))} /></label></td>
                  <td>{gasi === k.id
                    ? <button type="button" className="lnk" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`/veze/${k.id}/opozovi`); ugasi(null); p.osvjezi(); })}>{tr("Potvrdi prekid, ne može se vratiti")}</button>
                    : <Radnja ikona="prekini" naziv={tr("Prekini vezu")} className="uzrub" onClick={() => ugasi(k.id)} />}</td></tr>))}
              </tbody>
            </table>
          )}
          {dopusta && (
            <section className="pitanje razmak-gore" role="alert">
              <p><b>{v.kljucevi.find((k) => k.id === dopusta)?.ime}</b>: {tr(OSOBNI)}</p>
              <div className="act razmak-gore"><button type="button" className="go" disabled={s.zauzet} onClick={() => osobni(dopusta, true)}>{tr("Uključi osobne podatke")}</button><button type="button" className="lnk" onClick={() => dopusti(null)}>{tr("Odustani")}</button></div>
            </section>
          )}
          {v.kljucevi.length > 0 && <p className="mut razmak-gore">{tr("Kojim tvrtkama agent pristupa mijenjate na ekranu")} <a href="#/korisnici">{tr("Korisnici")}</a>. <a href="/api/v1/aldo.mcpb" download>{tr("Preuzmite proširenje za Claude Desktop")}</a></p>}
        </>
      )}</Ucitano>
      <Model promjena={promjena} />
      <Posta />
      <div className="bar gore"><h2>{tr("Što su agenti radili")}</h2></div>
      <p className="mut razmak">{tr("Čitanja, prijedlozi i odluke vide se na ekranu Povijest otvorenog klijenta. Ovdje je samo ono što ne pripada nijednom klijentu kojeg možete otvoriti, na primjer popis klijenata ili odbijen poziv.")}</p>
      <OstaleRadnje />
    </>
  );
}

function NovaVeza({ tvrtke, gotovo }: { tvrtke: Veze["tvrtke"]; gotovo: (kljuc: string) => void }) {
  const [odabrane, odaberi] = useState<Set<string>>(new Set()), s = useSlanje();
  return (
    <form className="obrazac" onSubmit={(e) => {
      const y = polja(e);
      s.salji(async () => gotovo((await posalji<{ kljuc: string }>("/veze", { ime: y.ime, razina: y.predlaze === "on" ? "predlaze" : "cita", osobni: y.osobni === "on", mojaLozinka: y.mojaLozinka, tvrtke: [...odabrane] })).kljuc));
    }}>
      <Polje naziv={tr("Naziv, po kojem ćete ga prepoznati u knjigama")} name="ime" defaultValue="Claude" required />
      <label className="kvacica"><input type="checkbox" name="predlaze" defaultChecked /> {tr("Smije pripremati prijedloge, a ne samo čitati")}</label>
      <label className="kvacica"><input type="checkbox" name="osobni" /> <span>{tr("Smije vidjeti osobne podatke i plaće")}<small>{tr(OSOBNI)}</small></span></label>
      <OdabirTvrtki naslov={tr("Tvrtke koje smije vidjeti, odabrano")} tvrtke={tvrtke} odabrane={odabrane} odaberi={odaberi} />
      <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" required />
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet || !odabrane.size}>{tr("Izradi ključ")}</button>
    </form>
  );
}
