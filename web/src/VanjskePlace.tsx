import { useState } from "react";
import { ispisi } from "../../src/iznos.ts";
import { type ElementPlace, type KontaVanjske, kontoElementa, NAZIVI_KONTA_VANJSKE, type PostavkeVanjske, stavkeVanjske, VRSTE_OBRACUNA, type VanjskaPlaca as Vanjska, type VanjskiObracun, type VrstaElementa, type VrstaObracuna } from "../../src/vanjskePlace.ts";
import { posalji, uBase64, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { type Kontekst, OUobicajenima, Stavke, uIzbor } from "./Financijsko.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";

interface X { x: Kontekst }
interface Izvor { id: string; naziv: string; adresa: string; uputa: string }
type Redak = Omit<Vanjska, "obracun"> & { bruto: number; zaIsplatu: number };
interface Popis { izvori: Izvor[]; place: Redak[] }

export function VanjskePlace({ x }: X) {
  const p = usePodaci<Popis>(`${x.api}/place/vanjske`), put = `#/t/${x.tvrtka.id}`;
  return (
    <Ucitano p={p}>{(d) => (
      <>
        {d.izvori.map((i) => (
          <div key={i.id} className="pitanje act razmak bez-ispisa"><span>{tr`Plaće obračunate u sustavu ${i.naziv} učitajte iz njegovih datoteka. Aldo ih knjiži, a ne računa ponovno.`}</span>
            {x.tvrtka.razina === "knjizi" && <a className="gumb go" href={`${put}/place/vanjska:${i.id}`}>{tr`Učitaj iz sustava ${i.naziv}`}</a>}
            <a href={i.adresa} target="_blank" rel="noreferrer">{tr`Otvori ${i.naziv}`}</a></div>))}
        {d.place.length > 0 && (
          <table className="stack razmak">
            <thead><tr><th>{tr("Mjesec")}</th><th>{tr("Obračun")}</th><th>{tr("Temeljnica")}</th><th className="n">{tr("Bruto")}</th><th className="n">{tr("Za isplatu")}</th></tr></thead>
            <tbody>{d.place.map((r) => (
              <tr key={r.id}><td data-l={tr("Mjesec")}>{r.mjesec.slice(5)}/{r.mjesec.slice(0, 4)}</td><td data-l={tr("Obračun")}>{d.izvori.find((i) => i.id === r.izvor)?.naziv ?? r.izvor}<small>{tr(VRSTE_OBRACUNA[r.vrsta])}</small></td>
                <td data-l={tr("Temeljnica")}><a href={`${put}/temeljnice/${r.temeljnicaId}`}>{r.temeljnica}</a>{r.storniran && <small>{tr("Stornirano")}</small>}</td><Iznos oznaka={tr("Bruto")} c={r.bruto} nula /><Iznos oznaka={tr("Za isplatu")} c={r.zaIsplatu} nula /></tr>))}</tbody>
          </table>)}
      </>)}</Ucitano>
  );
}

interface Poslano { naziv: string; sadrzaj: string }
interface Pregled { obracun: VanjskiObracun; postavke: { konta: Partial<KontaVanjske>; elementi: Record<string, string> } }

export function VanjskaPlaca({ x, izvor }: X & { izvor: string }) {
  const p = usePodaci<Popis>(`${x.api}/place/vanjske`), s = useSlanje(), [nad, postavi] = useState(false), [datoteke, zapamti] = useState<Poslano[]>([]), [pregled, pokazi] = useState<Pregled | null>(null), [n, sljedeci] = useState(0);
  const ucitaj = (sve: Poslano[]) => s.salji(async () => {
    const novi = sve.length ? await posalji<Pregled>(`${x.api}/place/vanjske/pregled`, { izvor, datoteke: sve }) : null;
    zapamti(sve);
    pokazi(novi);
    sljedeci(n + 1);
  });
  const dodaj = async (d: FileList | null) => {
    const nove = await Promise.all([...(d ?? [])].map(async (f) => ({ naziv: f.name, sadrzaj: uBase64(new Uint8Array(await f.arrayBuffer())) })));
    if (nove.length) await ucitaj([...datoteke.filter((y) => !nove.some((z) => z.naziv === y.naziv)), ...nove]);
  };
  return (
    <Ucitano p={p}>{(d) => {
      const i = d.izvori.find((y) => y.id === izvor);
      if (!i) return <p className="mut">{tr("Taj se sustav ne koristi za ovog klijenta.")}</p>;
      return (
        <>
          <div className="bar"><h1>{tr`Plaća iz sustava ${i.naziv}`}</h1><div className="act"><a href={i.adresa} target="_blank" rel="noreferrer">{tr`Otvori ${i.naziv}`}</a></div></div>
          <p className="mut razmak">{tr(i.uputa)}</p>
          <div className={nad ? "pusti nad" : "pusti"} onDragOver={(e) => { e.preventDefault(); postavi(true); }} onDragLeave={() => postavi(false)} onDrop={(e) => { e.preventDefault(); postavi(false); void dodaj(e.dataTransfer.files); }}>
            <label>{s.zauzet ? tr("Učitavam") : tr("Povucite ovamo preuzete datoteke ili ih odaberite.")}<br />
              <input type="file" accept=".csv,.xlsx,.xls,.xml" multiple disabled={s.zauzet} onChange={(e) => { void dodaj(e.target.files); e.target.value = ""; }} /></label>
          </div>
          <Greska>{s.greska}</Greska>
          {datoteke.length > 0 && <ul className="redovi razmak">{datoteke.map((f) => <li key={f.naziv}><span>{f.naziv}</span><Radnja ikona="prekini" naziv={tr`Ukloni ${f.naziv}`} disabled={s.zauzet} onClick={() => ucitaj(datoteke.filter((y) => y !== f))} /></li>)}</ul>}
          {pregled && <Knjizenje key={n} x={x} izvor={i} datoteke={datoteke} pregled={pregled} />}
        </>);
    }}</Ucitano>
  );
}

const zadnjiDan = (m: string) => (m ? new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10) : "");
const VRSTE_ELEMENATA: [VrstaElementa, "brutoTrosak" | "neoporezivoTrosak"][] = [["bruto", "brutoTrosak"], ["neoporezivo", "neoporezivoTrosak"]];

function Knjizenje({ x, izvor, datoteke, pregled: { obracun: o, postavke } }: X & { izvor: Izvor; datoteke: Poslano[]; pregled: Pregled }) {
  const s = useSlanje(), [konta, promijeni] = useState(postavke.konta), [odabrano, odaberi] = useState<Record<string, string>>({}), [mjesec, naMjesec] = useState(o.mjesec ?? ""), [datum, naDatum] = useState(zadnjiDan(o.mjesec ?? "")), [vrsta, naVrstu] = useState<VrstaObracuna>("osnovni");
  const kontoZa = (e: ElementPlace, zajednicki: string) => odabrano[e.sifra] ?? kontoElementa(e, zajednicki, postavke.elementi, x.konta);
  const elementi = Object.fromEntries(VRSTE_ELEMENATA.flatMap(([v, k]) => (o.elementi?.[v] ?? []).map((e) => [e.sifra, kontoZa(e, konta[k] ?? "")])));
  const sva = Object.keys(NAZIVI_KONTA_VANJSKE) as (keyof KontaVanjske)[], potpuno = sva.every((k) => konta[k]) && Object.values(elementi).every(Boolean), p = { konta, elementi } as PostavkeVanjske;
  const zbirno: [string, number][] = [[tr("bruto"), o.bruto], [tr("doprinosi iz plaće"), o.doprinosiIz], [tr("porez"), o.porez], [tr("neto"), o.neto], [tr("neoporezivo"), o.neoporezivo], ...(o.obustave === null ? [] : [[tr("obustave"), o.obustave] as [string, number]]), [tr("za isplatu"), o.zaIsplatu], [tr("doprinosi na plaću"), o.doprinosiNa]];
  return (
    <form className="obrazac" onSubmit={(e) => { e.preventDefault(); s.salji(async () => {
      const { temeljnicaId } = await posalji<{ temeljnicaId: string }>(`${x.api}/place/vanjske/proknjizi`, { izvor: izvor.id, datoteke, mjesec, vrsta, datum, ...p });
      x.osvjezi();
      location.hash = `#/t/${x.tvrtka.id}/temeljnice/${temeljnicaId}`;
    }); }}>
      <div className="brojke">{zbirno.map(([naziv, c]) => <div key={naziv}><strong>{ispisi(c)}</strong>{naziv}</div>)}</div>
      {o.upozorenja.length > 0 && <ul className="pitanje upozorenja">{o.upozorenja.map((u) => <li key={u}>{tr(u)}</li>)}</ul>}
      <div className="cetiri">
        <Polje naziv={tr("Plaća za mjesec")} type="month" value={mjesec} required onChange={(e) => { naMjesec(e.target.value); naDatum(zadnjiDan(e.target.value)); }} />
        <Izbor obavezno naziv={tr("Vrsta obračuna")} vrijednost={vrsta} mogucnosti={Object.entries(VRSTE_OBRACUNA).map(([id, naziv]) => ({ id, naziv: tr(naziv) }))} promijeni={(v) => naVrstu(v as VrstaObracuna)} />
        <Polje naziv={tr("Datum knjiženja")} type="date" value={datum} required onChange={(e) => naDatum(e.target.value)} />
      </div>
      <h2>{tr("Konta")}</h2>
      <OUobicajenima x={x} nova={false} />
      <div className="two">{sva.map((k) => <Izbor obavezno key={k} naziv={tr(NAZIVI_KONTA_VANJSKE[k])} vrijednost={konta[k] ?? ""} mogucnosti={uIzbor(x.konta)} promijeni={(v) => promijeni({ ...konta, [k]: v })} />)}</div>
      {o.elementi && <>
        <h2>{tr("Rashod po elementima plaće")}</h2>
        <p className="mut">{tr("Naknadu koju vraća HZZO knjižite kao potraživanje, a ne kao rashod. Aldo zapamti konto svakog elementa za sljedeći obračun.")}</p>
        <table className="stack"><thead><tr><th>{tr("Element")}</th><th>{tr("Konto")}</th><th className="n">{tr("Iznos")}</th></tr></thead>
          <tbody>{VRSTE_ELEMENATA.flatMap(([v, k]) => o.elementi![v].map((e) => (
            <tr key={e.sifra}><td data-l={tr("Element")}>{e.sifra} {e.naziv}</td><td data-l={tr("Konto")}><Izbor obavezno skriNaziv naziv={tr`Konto za ${e.naziv}`} vrijednost={elementi[e.sifra]!} mogucnosti={uIzbor(x.konta)} promijeni={(b) => odaberi({ ...odabrano, [e.sifra]: b })} /></td><Iznos oznaka={tr("Iznos")} c={e.iznos} nula /></tr>)))}</tbody></table>
      </>}
      {potpuno && <><h2>{tr("Knjiženje")}</h2><Stavke stavke={stavkeVanjske(o, p)} nazivi={new Map(x.konta.map((k) => [k.broj, k.naziv]))} /></>}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet || !potpuno}>{tr("Proknjiži plaću")}</button><Veza ikona="prekini" naziv={tr("Odustani")} href={`#/t/${x.tvrtka.id}/place`} /></div>
    </form>
  );
}
