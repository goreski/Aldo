import { useRef, useState } from "react";
import type { Dokument, Temeljnica } from "../../src/knjige.ts";
import { posalji, posaljiDatoteku, usePodaci, useSlanje } from "./api.ts";
import { Izvornik, VRSTA } from "./Dokumenti.tsx";
import { Greska, Ikona, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { kada } from "./oblik.ts";

export async function spremiDatoteke(x: Kontekst, datoteke: File[]): Promise<string[]> {
  const id: string[] = [];
  for (const d of datoteke) id.push((await posaljiDatoteku<{ dokumentId: string }>(`${x.api}/dokumenti`, d)).dokumentId);
  return id;
}

export function OdabirDatoteka({ odabrano, disabled }: { odabrano: (d: File[]) => void; disabled?: boolean }) {
  const polje = useRef<HTMLInputElement>(null);
  return <><input ref={polje} type="file" multiple hidden onChange={(e) => { const d = [...(e.target.files ?? [])]; e.target.value = ""; if (d.length) odabrano(d); }} />
    <Radnja ikona="prilog" naziv={tr("Priloži dokument")} disabled={disabled} onClick={() => polje.current?.click()} /></>;
}

export const ImaDokument = ({ t }: { t: Temeljnica }) => (t.dokumentId || t.prilozi.length ? <span className="ima-dokument bez-ispisa" role="img" aria-label={tr("Ima dokument")} title={tr("Ima dokument")}><Ikona ime="prilog" /></span> : null);

export function PriloziTemeljnice({ x, t, promjena }: { x: Kontekst; t: Temeljnica; promjena: () => void }) {
  const s = useSlanje(), [bira, biraj] = useState(false), smije = x.tvrtka.razina === "knjizi", put = `${x.api}/temeljnice/${t.id}/prilozi`;
  if (!smije && !t.prilozi.length) return null;
  const vezi = (id: string[]) => s.salji(async () => { await vezano(id); });
  const vezano = async (id: string[]) => {
    const ima = new Set([t.dokumentId, ...t.prilozi.map((d) => d.id)]);
    try { for (const dokumentId of new Set(id)) if (!ima.has(dokumentId)) await posalji(put, { dokumentId }); } finally { promjena(); }
    biraj(false);
  };
  return (
    <div className="dokumenti-temeljnice">
      <strong>{tr("Dokumenti")}</strong>
      {t.prilozi.length > 0 && <ul>{t.prilozi.map((d) => (
        <li key={d.id}><Izvornik x={x} id={d.id} naziv={d.naziv} />
          {smije && <button type="button" className="ukloni bez-ispisa" disabled={s.zauzet} aria-label={tr`Makni ${d.naziv}`} title={tr("Makni s temeljnice, dokument ostaje u Aldu")} onClick={() => s.salji(async () => { await posalji(`${put}/makni`, { dokumentId: d.id }); promjena(); })}>×</button>}</li>))}</ul>}
      {smije && <div className="act bez-ispisa">
        <OdabirDatoteka disabled={s.zauzet} odabrano={(d) => s.salji(async () => { await vezano(await spremiDatoteke(x, d)); })} />
        <Radnja ikona="dokumenti" naziv={tr("Odaberi spremljeni dokument")} aria-expanded={bira} disabled={s.zauzet} onClick={() => biraj(!bira)} /></div>}
      {bira && <Spremljeni x={x} osim={[t.dokumentId, ...t.prilozi.map((d) => d.id)]} odaberi={(id) => { void vezi([id]); }} />}
      <Greska>{s.greska}</Greska>
    </div>
  );
}

export function Spremljeni({ x, osim, odaberi }: { x: Kontekst; osim: (string | null)[]; odaberi: (id: string) => void }) {
  return <div className="spremljeni bez-ispisa"><Ucitano p={usePodaci<Dokument[]>(`${x.api}/dokumenti`)}>{(svi) => {
    const slobodni = svi.filter((d) => !osim.includes(d.id));
    return slobodni.length ? <Izbor naziv={tr("Spremljeni dokument")} vrijednost="" prazno={tr("Odaberite dokument")} promijeni={odaberi} mogucnosti={slobodni.map((d) => ({ id: d.id, naziv: d.naziv, opis: `${VRSTA[d.vrsta]}, ${kada(d.kada)}` }))} />
      : <p className="mut">{tr("Nema drugih spremljenih dokumenata.")}</p>;
  }}</Ucitano></div>;
}

export const OdabraneDatoteke = ({ datoteke, promijeni }: { datoteke: File[]; promijeni: (d: File[]) => void }) => (
  <div className="odabrane">
    <OdabirDatoteka odabrano={(d) => promijeni([...datoteke, ...d])} />
    {datoteke.length ? <ul className="prilozi">{datoteke.map((d, i) => <li key={i}>{d.name}<button type="button" aria-label={tr`Makni ${d.name}`} onClick={() => promijeni(datoteke.filter((_, j) => j !== i))}>×</button></li>)}</ul>
      : <span className="mut">{tr("Uz temeljnicu možete priložiti odluku, ugovor ili drugi dokument.")}</span>}
  </div>
);

export function PrilozeniDokumenti({ x, id }: { x: Kontekst; id: string[] }) {
  return <Ucitano p={usePodaci<Dokument[]>(`${x.api}/dokumenti`)}>{(svi) => (
    <div className="dokumenti-temeljnice"><strong>{tr("Dokumenti")}</strong><ul>{svi.filter((d) => id.includes(d.id)).map((d) => <li key={d.id}><Izvornik x={x} id={d.id} naziv={d.naziv} /></li>)}</ul></div>)}</Ucitano>;
}
