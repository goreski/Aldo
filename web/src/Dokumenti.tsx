import { useRef, useState } from "react";
import type { Dokument } from "../../src/knjige.ts";
import { dohvati, posalji, uBase64, usePodaci, useSlanje } from "./api.ts";
import { Greska, Ikona, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst, uIzbor } from "./Financijsko.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { kada, odgovara } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { type PotpisDokumenta, Potpisi, Potpisivanje } from "./Potpis.tsx";
import { usePamti } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

export const VRSTA: Record<Dokument["vrsta"], string> = { izvod: tr("Izvod banke"), eracun: tr("eRačun"), tablica: tr("Tablica"), pdf: tr("PDF"), slika: tr("Slika"), ostalo: tr("Ostalo") };
const STANJE: Record<Dokument["stanje"], string> = { pitanje: tr("Čeka vaš odgovor"), ceka: tr("Čeka agenta"), provjera: tr("Na provjeri"), proknjizen: tr("Proknjiženo"), spremljen: tr("Spremljeno") };
const NAJVISE = 200;

export function Dokumenti({ x, promjena }: { x: Kontekst; promjena: () => void }) {
  const p = usePodaci<Dokument[]>(`${x.api}/dokumenti`), s = useSlanje(), [trazi, postavi] = usePamti("trazi", ""), [samo, suzi] = usePamti<Dokument["stanje"] | "">("samo", ""), smije = x.tvrtka.razina !== "cita", [potpisuje, potpisi] = useState<Dokument | null>(null);
  const poredak = useRedoslijed((d: Dokument) => ({ naziv: d.naziv, vrsta: VRSTA[d.vrsta], stanje: STANJE[d.stanje], dodao: d.dodao, kada: d.kada }), "-kada");
  const vrati = (d: Dokument) => s.salji(async () => { await posalji(`${x.api}/dokumenti/${d.id}/odgovori`); p.osvjezi(); });
  return (
    <>
      <div className="bar">
        <h1>{tr("Dokumenti")}</h1>
        <div className="act">
          {!!p.podaci?.length && <input className="trazi" type="search" placeholder={tr("Traži dokument")} aria-label={tr("Traži dokument")} value={trazi} onChange={(e) => postavi(e.target.value)} />}
          <Radnja ikona="osvjezi" naziv={tr("Osvježi")} onClick={p.osvjezi} />
        </div>
      </div>
      <p className="mut razmak">{tr("Račune, slike, izvode i druge dokumente dajte Claudeu ili drugom spojenom agentu u razgovoru. On pripremi prijedlog, a vi ga ovdje usporedite s izvornikom i odobrite.")}</p>
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{(svi) => {
        if (!svi.length) return <p className="mut">{tr("Još nema dokumenata.")}</p>;
        const pitanja = svi.filter((d) => d.stanje === "pitanje"), stanja = (Object.keys(STANJE) as Dokument["stanje"][]).filter((y) => svi.some((d) => d.stanje === y));
        const nadjeni = svi.filter((d) => (!samo || d.stanje === samo) && odgovara(`${d.naziv} ${d.biljeska ?? ""}`, trazi));
        return (
          <>
            {smije && pitanja.length > 0 && <section className="razmak"><h2>{tr("Pitanja za vas")}</h2><ul className="redovi">{pitanja.map((d) => <li key={d.id}><Pitanje x={x} d={d} gotovo={() => { p.osvjezi(); promjena(); }} /></li>)}</ul></section>}
            {stanja.length > 1 && <div className="seg razmak"><button type="button" aria-pressed={!samo} onClick={() => suzi("")}>{tr("Sve")}</button>{stanja.map((y) => <button key={y} type="button" aria-pressed={samo === y} onClick={() => suzi(y)}>{STANJE[y]}</button>)}</div>}
            {!nadjeni.length ? <p className="mut">{tr("Nema takvog dokumenta.")}</p> : (
              <table className="stack">
                <thead><tr><Stupac r={poredak} po="naziv">{tr("Naziv")}</Stupac><Stupac r={poredak} po="vrsta">{tr("Vrsta")}</Stupac><Stupac r={poredak} po="stanje">{tr("Stanje")}</Stupac><Stupac r={poredak} po="dodao">{tr("Dodao")}</Stupac><Stupac r={poredak} po="kada">{tr("Kada")}</Stupac><th /></tr></thead>
                <tbody>{poredak.slozi(nadjeni).slice(0, NAJVISE).map((d) => (
                  <tr key={d.id}>
                    <td data-l={tr("Naziv")}><Izvornik x={x} id={d.id} naziv={d.naziv} />{d.potpisao && <small>{tr`Digitalno potpisano: ${d.potpisao}`}</small>}</td><td data-l={tr("Vrsta")}>{VRSTA[d.vrsta]}</td>
                    <td data-l={tr("Stanje")}><Stanje x={x} d={d} /></td>
                    <td data-l={tr("Dodao")}>{d.dodao}</td><td data-l={tr("Kada")}>{kada(d.kada)}</td>
                    <td className="n">{smije && d.vrsta === "pdf" && <Radnja ikona="potpis" naziv={tr("Potpiši")} className="uzrub" onClick={() => potpisi(d)} />}{smije && d.stanje === "spremljen" && !d.potpisao && !d.paketId && !d.izvodId && <Radnja ikona="storno" naziv={tr("Vrati agentu na obradu")} className="uzrub" disabled={s.zauzet} onClick={() => vrati(d)} />}</td>
                  </tr>))}
                </tbody>
              </table>)}
            {nadjeni.length > NAJVISE && <p className="mut">{tr`Prikazano je prvih ${NAJVISE} od ${nadjeni.length}. Suzite traženje.`}</p>}
          </>);
      }}</Ucitano>
      {potpisuje && <Potpisivanje api={x.api} naziv={potpisuje.naziv} dokumentId={potpisuje.id} ucitaj={() => ucitajPdf(x, potpisuje)} zatvori={() => potpisi(null)} potpisano={p.osvjezi} />}
    </>
  );
}

export async function ucitajPdf(x: Kontekst, d: Pick<Dokument, "id" | "naziv">) {
  const r = await fetch(`/api/v1${x.api}/dokumenti/${d.id}`);
  if (!r.ok) throw new Error(tr("Dokument se ne može otvoriti"));
  return { naziv: d.naziv, sadrzaj: uBase64(new Uint8Array(await r.arrayBuffer())) };
}

function Stanje({ x, d }: { x: Kontekst; d: Dokument }) {
  const kamo = d.dopunaId ? `dopuna/${d.dopunaId}` : d.paketId ? `provjera/${d.paketId}` : d.izvodId ? `izvodi/${d.izvodId}` : d.temeljnicaId ? `temeljnice/${d.temeljnicaId}` : null, tekst = <span className={d.stanje === "provjera" || d.stanje === "pitanje" ? "istaknuto" : ""}>{STANJE[d.stanje]}</span>;
  return <>{kamo ? <a href={`#/t/${x.tvrtka.id}/${kamo}`}>{tekst}</a> : tekst}{!kamo && d.biljeska && d.stanje !== "pitanje" && <small>{tr(d.biljeska)}</small>}</>;
}

function Pitanje({ x, d, gotovo }: { x: Kontekst; d: Dokument; gotovo: () => void }) {
  const [konto, odaberi] = useState(""), s = useSlanje(), put = `${x.api}/dokumenti`;
  const zavrsi = <Radnja ikona="prekini" naziv={tr("Samo spremi, bez knjiženja")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${put}/${d.id}/zavrsi`); gotovo(); })} />;
  return (
    <form className="stackv prijedlog" onSubmit={(e) => {
      const { odgovor } = polja(e);
      s.salji(async () => {
        await (d.traziKonto ? posalji(`${put}/obradi`, { dokumentIds: [d.id], konto }) : posalji(`${put}/${d.id}/odgovori`, { odgovor }));
        gotovo();
      });
    }}>
      <p className="pitanje">{tr(d.biljeska ?? "")}</p>
      <p className="mut"><Izvornik x={x} id={d.id} naziv={d.naziv} /></p>
      <div className="odgovor">
        {d.traziKonto ? <Izbor obavezno naziv={tr("Konto")} skriNaziv vrijednost={konto} mogucnosti={uIzbor(x.konta)} promijeni={odaberi} prazno={tr("Odaberite konto")} /> : <input name="odgovor" maxLength={1000} aria-label={tr("Odgovor")} placeholder={tr("Odgovor agentu")} required />}
        <button className="go" disabled={s.zauzet}>{d.traziKonto ? tr("Pripremi") : tr("Odgovori")}</button>{zavrsi}
      </div>
      <Greska>{s.greska}</Greska>
    </form>
  );
}

export function Izvornik({ x, id, naziv }: { x: Kontekst; id: string; naziv: string }) {
  const okvir = useRef<HTMLDialogElement>(null), [stranica, idi] = useState(0), [ukupno, zbroji] = useState(0), [potpisi, zapamti] = useState<PotpisDokumenta[] | null>([]), s = useSlanje(), put = `${x.api}/dokumenti/${id}`, datoteka = `/api/v1${put}`;
  const otvori = () => s.salji(async () => {
    let n = ukupno;
    if (!n) { const o = await dohvati<{ stranica: number; potpisi: PotpisDokumenta[] | null }>(`${put}/opis`); n = o.stranica; zapamti(o.potpisi); }
    if (!n) { location.assign(datoteka); return; }
    for (const d of document.querySelectorAll<HTMLDialogElement>("dialog.izvornik[open]")) d.close();
    zbroji(n);
    idi((y) => y || 1);
    okvir.current!.show();
  });
  return (
    <>
      <button type="button" className="lnk bez-ispisa" disabled={s.zauzet} onClick={otvori}>{naziv}</button><span className="samo-ispis">{naziv}</span>
      {s.greska && <span role="alert" className="istaknuto"> {s.greska} <a href={datoteka} download>{tr("Preuzmi")}</a></span>}
      <dialog ref={okvir} className="izvornik" aria-label={naziv} onKeyDown={(e) => { if (e.key === "Escape") okvir.current!.close(); }}>
        <div className="bar">
          <span className="mut">{ukupno > 1 && tr`Stranica ${stranica} od ${ukupno}`}</span>
          <div className="act">
            {ukupno > 1 && <><Radnja ikona="prije" naziv={tr("Prethodna stranica")} disabled={stranica < 2} onClick={() => idi(stranica - 1)} /><Radnja ikona="poslije" naziv={tr("Sljedeća stranica")} disabled={stranica >= ukupno} onClick={() => idi(stranica + 1)} /></>}
            <a className="iko" href={datoteka} download aria-label={tr("Preuzmi izvornik")}><Ikona ime="preuzmi" /><span className="tip" aria-hidden="true">{tr("Preuzmi izvornik")}</span></a>
            <Radnja ikona="prekini" naziv={tr("Zatvori")} autoFocus onClick={() => okvir.current!.close()} />
          </div>
        </div>
        <Potpisi potpisi={potpisi} />
        {stranica > 0 && <img src={`${datoteka}/slika/${stranica}`} alt={tr`${naziv}, stranica ${stranica}`} />}
      </dialog>
    </>
  );
}
