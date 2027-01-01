import { useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import { anuitet, IZVORI_IZNOSA, type PregledNetoImovine, type RedNetoImovine, type UpisanaImovina, type Vrijednost, VRSTE_IMOVINE, type VrstaImovine } from "../../src/netoImovina.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";
import { polja } from "./Prijava.tsx";

interface X { x: Kontekst }
type Pregled = PregledNetoImovine & { upisano: UpisanaImovina[] };
type Otvoreno = { u?: UpisanaImovina; ulaganje?: RedNetoImovine } | null;

export function NetoImovina({ x }: X) {
  const p = usePodaci<Pregled>(`${x.api}/neto-imovina`), [otvoreno, otvori] = useState<Otvoreno>(null), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}`;
  const gotovo = () => { otvori(null); p.osvjezi(); }, uredi = (o: Otvoreno) => { otvori(o); scrollTo(0, 0); };
  return (
    <>
      <div className="bar"><h1>{tr("Pregled imovine")}</h1><div className="act bez-ispisa"><Ispis x={x} />{smije && <Radnja ikona="nova" className="go nova" naziv={tr("Dodaj imovinu ili dug")} aria-expanded={!!otvoreno} onClick={() => otvori(otvoreno ? null : {})} />}</div></div>
      {otvoreno && <ObrazacImovine key={otvoreno.u?.id ?? otvoreno.ulaganje?.oznaka ?? ""} x={x} {...otvoreno} gotovo={gotovo} zatvori={() => otvori(null)} />}
      <Ucitano p={p}>{(d) => !d.redovi.length && !d.bezStanja.length && !d.upisano.length ? (
        <p className="mut">{tr("Dodajte nekretnine, kredite, štednju i drugo. Računi iz kućnog proračuna i ulaganja dolaze sami.")}</p>
      ) : (
        <>
          <p className="samo-ispis">{tr`Na dan ${datum(d.datum)}`}</p>
          <div className="brojke"><div><strong>{ispisi(d.ukupnaImovina)}</strong>{tr("imovina")}</div><div><strong>{ispisi(d.ukupniDugovi)}</strong>{tr("krediti i dugovi")}</div><div><strong>{ispisi(d.netoImovina)}</strong>{tr("neto imovina")}</div></div>
          {d.bezStanja.length > 0 && <p className="mut razmak">{tr`Bez stanja na izvodu, pa nisu u zbroju: ${d.bezStanja.join(", ")}.`}</p>}
          <table className="stack razmak"><thead><tr><th>{tr("Naziv")}</th><th>{tr("Odakle je iznos")}</th><th className="n">{tr("Iznos, EUR")}</th>{smije && <th />}</tr></thead>
            {(Object.keys(VRSTE_IMOVINE) as VrstaImovine[]).map((v) => [v, d.redovi.filter((r) => r.vrsta === v)] as const).filter(([, r]) => r.length).map(([v, redovi]) => (
              <tbody key={v}><tr className="skupina"><th scope="rowgroup" colSpan={2}>{tr(VRSTE_IMOVINE[v].naziv)}</th><th className="n">{ispisi(redovi.reduce((a, r) => a + r.iznos, 0))}</th>{smije && <th />}</tr>
                {redovi.map((r, i) => {
                  const u = d.upisano.find((y) => y.id === r.id);
                  return (
                    <tr key={i}><td data-l={tr("Naziv")}>{tr(r.naziv)}{r.komada !== undefined && <small>{tr`${ispisi(r.komada, 8, 0)} komada`}</small>}</td><td data-l={tr("Odakle je iznos")}>{tr(IZVORI_IZNOSA[r.izvor])}{(r.izvor === "upisano" || r.izvor === "izvod") && <small>{datum(r.datum)}</small>}</td><Iznos oznaka={tr("Iznos, EUR")} c={r.iznos} nula />
                      {smije && <td className="n" data-l="">{u ? <Radnja ikona="postavke" naziv={tr("Izmijeni")} className="uzrub" onClick={() => uredi({ u, ulaganje: r.oznaka ? r : undefined })} /> : r.oznaka ? <Radnja ikona="ispravi" naziv={tr("Upiši tržišnu vrijednost")} className="uzrub" onClick={() => uredi({ ulaganje: r })} /> : null}</td>}</tr>);
                })}</tbody>))}</table>
          {!x.tvrtka.nedostupni.includes("budzet") && !d.redovi.some((r) => r.izvor === "izvod") && <p className="mut razmak bez-ispisa">{tr("Stanja računa dolaze iz izvoda u kućnom proračunu.")} <a href={`${put}/promet`}>{tr("Učitajte izvod")}</a></p>}
          {d.povijest.length > 1 && <><h2>{tr("Kroz godinu")}</h2>
            <table className="stack"><thead><tr><th>{tr("Na dan")}</th><th className="n">{tr("Imovina")}</th><th className="n">{tr("Krediti i dugovi")}</th><th className="n">{tr("Neto")}</th><th className="n">{tr("Promjena")}</th></tr></thead>
              <tbody>{d.povijest.map((m, i) => ({ ...m, promjena: i ? m.netoImovina - d.povijest[i - 1]!.netoImovina : 0 })).reverse().map((m) => <tr key={m.datum}><td data-l={tr("Na dan")}>{datum(m.datum)}</td><Iznos oznaka={tr("Imovina")} c={m.ukupnaImovina} nula /><Iznos oznaka={tr("Krediti i dugovi")} c={m.ukupniDugovi} /><Iznos oznaka={tr("Neto")} c={m.netoImovina} nula /><Iznos oznaka={tr("Promjena")} c={m.promjena} /></tr>)}</tbody></table></>}
        </>)}</Ucitano>
    </>
  );
}

function ObrazacImovine({ x, u, ulaganje, gotovo, zatvori }: X & NonNullable<Otvoreno> & { gotovo: () => void; zatvori: () => void }) {
  const s = useSlanje(), [vrsta, odaberi] = useState<VrstaImovine>(u?.vrsta ?? (ulaganje ? "ulaganje" : "nekretnina")), [ranije, zadrzi] = useState<Vrijednost[]>(u?.vrijednosti ?? []), [otplata, racunaj] = useState(!!u?.kredit), [brise, pitaj] = useState(false);
  const dug = VRSTE_IMOVINE[vrsta].dug, kredit = vrsta === "kredit" && otplata, broj = (t: string | undefined, sto: string) => { const n = procitaj(t ?? "", 2); if (n === null) throw new Error(tr`${sto} upišite kao 1.234,56.`); return n; };
  const [rata, izracunaj] = useState<number | null>(u?.kredit ? anuitet(u.kredit) : null);
  return (
    <form className="obrazac" onChange={(e) => {
      const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>, iznos = procitaj(f.pocetni ?? "", 2), kamata = procitaj(f.kamata ?? "", 2), brojRata = Number(f.brojRata);
      izracunaj(iznos && kamata !== null && brojRata > 0 ? anuitet({ iznos, kamata, brojRata }) : null);
    }} onSubmit={(e) => {
      const f = polja(e);
      void s.salji(async () => {
        const nova = f.iznos?.trim() ? [{ datum: f.naDan!, iznos: broj(f.iznos, dug ? tr("Preostali dug") : tr("Vrijednost")) }] : [], vrijednosti = [...ranije.filter((v) => v.datum !== nova[0]?.datum), ...nova].sort((a, b) => a.datum.localeCompare(b.datum)), oznaka = ulaganje?.oznaka ?? u?.oznaka;
        await posalji(`${x.api}/neto-imovina`, {
          id: u?.id, vrsta, naziv: oznaka ? u?.naziv ?? ulaganje!.naziv : f.naziv, vrijednosti, napomena: f.napomena?.trim() || undefined, oznaka,
          komada: oznaka ? (nova.length ? ulaganje?.komada : undefined) ?? u?.komada : undefined,
          kredit: kredit ? { iznos: broj(f.pocetni, tr("Iznos kredita")), kamata: broj(f.kamata, tr("Kamata")), prvaRata: f.prvaRata, brojRata: Number(f.brojRata) } : undefined,
        });
        gotovo();
      });
    }}>
      {ulaganje ? <p>{tr`Tržišna vrijednost svih ${ispisi(ulaganje.komada ?? 0, 8, 0)} komada za ${ulaganje.naziv}`}</p>
        : <div className="two"><Izbor obavezno naziv={tr("Vrsta")} vrijednost={vrsta} promijeni={(v) => odaberi(v as VrstaImovine)} mogucnosti={Object.entries(VRSTE_IMOVINE).map(([id, v]) => ({ id, naziv: tr(v.naziv) }))} /><Polje naziv={tr("Naziv")} name="naziv" defaultValue={u?.naziv} maxLength={200} autoFocus required /></div>}
      {vrsta === "kredit" && <label className="kvacica"><input type="checkbox" checked={otplata} onChange={(e) => racunaj(e.target.checked)} /> {tr("Računaj ostatak prema jednakim mjesečnim ratama")}</label>}
      {kredit && <><div className="cetiri"><Polje naziv={tr("Iznos na početku otplate")} name="pocetni" className="desno" inputMode="decimal" defaultValue={u?.kredit && ispisi(u.kredit.iznos)} required /><Polje naziv={tr("Godišnja kamata, %")} name="kamata" className="desno" inputMode="decimal" defaultValue={u?.kredit && ispisi(u.kredit.kamata)} required />
        <Polje naziv={tr("Prva rata")} name="prvaRata" type="date" defaultValue={u?.kredit?.prvaRata} required /><Polje naziv={tr("Broj rata")} name="brojRata" type="number" min={1} max={600} defaultValue={u?.kredit?.brojRata} required /></div>
        <p className="mut">{rata ? tr`Rata je ${ispisi(rata)}. Ako se razlikuje od vaše, provjerite podatke.` : ""} {tr("Nakon prijevremene otplate ili promjene kamate upišite i preostali dug iz obavijesti banke.")}</p></>}
      <div className="cetiri"><Polje naziv={dug ? tr("Preostali dug") : tr("Vrijednost")} name="iznos" className="desno" inputMode="decimal" autoFocus={!!ulaganje} required={!kredit && !ranije.length} /><Polje naziv={tr("Na dan")} name="naDan" type="date" defaultValue={danas()} max={danas()} required /></div>
      {ranije.length > 0 && <ul className="redovi">{[...ranije].sort((a, b) => b.datum.localeCompare(a.datum)).map((v) => <li key={v.datum}><span>{datum(v.datum)}</span><span>{ispisi(v.iznos)}</span><Radnja ikona="prekini" naziv={tr`Ukloni vrijednost na dan ${datum(v.datum)}`} onClick={() => zadrzi(ranije.filter((y) => y !== v))} /></li>)}</ul>}
      <Polje naziv={tr("Napomena")} name="napomena" defaultValue={u?.napomena} maxLength={500} />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />
        {u && (brise ? <><span>{tr("Brišu se i sve ranije vrijednosti.")}</span><button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/neto-imovina/${u.id}/obrisi`); gotovo(); })}>{tr("Obriši zapis")}</button></> : <button type="button" className="lnk" onClick={() => pitaj(true)}>{tr("Obriši")}</button>)}</div>
    </form>
  );
}
