import { useEffect, useRef, useState } from "react";
import type { Dogadjaj, PorukaRazgovora } from "../../src/razgovor.ts";
import { Greska as GreskaServera, posalji, posaljiDatoteku, tok, usePodaci, useSlanje } from "./api.ts";
import { Greska, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { tr } from "./jezik.ts";
import { kada } from "./oblik.ts";
import { Tekst } from "./Tekst.tsx";

interface Razgovori { id: string; naslov: string; promijenjen: string }
type Prilog = { id: string; naziv: string };
type Poruka = Omit<PorukaRazgovora, "kada">;

const PRIJEDLOZI = {
  tvrtka: [tr("Tko nam najviše duguje?"), tr("Usporedi prihode i troškove ove i prošle godine"), tr("Što čeka moju odluku?"), tr("Obradi dokumente koji čekaju")],
  proracunski: [tr("Koliko je plana izvršeno?"), tr("Koje stavke nemaju izvor i aktivnost?"), tr("Što čeka moju odluku?"), tr("Obradi dokumente koji čekaju")],
  pojedinac: [tr("Koliki mi je porez na kapitalnu dobit?"), tr("Hoću li dobiti povrat poreza?"), tr("Obradi dokumente koji čekaju")],
};

export function Razgovor({ x, id, promjena }: { x: Kontekst; id: string | undefined; promjena: () => void }) {
  const popis = usePodaci<Razgovori[]>(`${x.api}/razgovori`), [otvoren, otvori] = useState(false), s = useSlanje();
  const [svoj, zapamti] = useState<string>(), [broj, novi] = useState(0), put = `#/t/${x.tvrtka.id}/razgovor`;
  const obrisi = (r: string) => s.salji(async () => { await posalji(`${x.api}/razgovori/${r}/obrisi`); popis.osvjezi(); if (r === (id ?? svoj)) krenuti(); });
  const krenuti = () => { otvori(false); zapamti(undefined); novi(broj + 1); location.hash = put; };
  return (
    <div className="razgovor">
      <div className="bar">
        <h1>{tr("Razgovor")}</h1>
        <div className="act krajnji">
          {!!popis.podaci?.length && <Radnja ikona="vrijeme" naziv={tr("Prijašnji razgovori")} aria-expanded={otvoren} onClick={() => otvori(!otvoren)} />}
          <Radnja ikona="nova" naziv={tr("Novi razgovor")} onClick={krenuti} />
        </div>
      </div>
      <Greska>{s.greska}</Greska>
      {otvoren && <Ucitano p={popis}>{(r) => (
        <ul className="redovi oznake razmak">{r.map((y) => (
          <li key={y.id}><a className="rastegni" href={`${put}/${y.id}`} aria-current={y.id === (id ?? svoj) ? "page" : undefined} onClick={() => otvori(false)}>{y.naslov}<small>{kada(y.promijenjen)}</small></a>
            <Radnja ikona="prekini" naziv={tr("Obriši razgovor")} disabled={s.zauzet} onClick={() => obrisi(y.id)} /></li>))}
        </ul>)}</Ucitano>}
      {id ? <Spremljen key={id} x={x} id={id} promjena={promjena} />
        : <Tijek key={broj} x={x} prije={[]} promjena={() => { popis.osvjezi(); promjena(); }} otvoren={(r) => { zapamti(r); history.replaceState(history.state, "", `${put}/${r}`); }} />}
    </div>
  );
}

function Spremljen({ x, id, promjena }: { x: Kontekst; id: string; promjena: () => void }) {
  const p = usePodaci<PorukaRazgovora[]>(`${x.api}/razgovori/${id}`);
  return <Ucitano p={p}>{(prije) => <Tijek x={x} id={id} prije={prije} promjena={promjena} />}</Ucitano>;
}

function Tijek({ x, id, prije, promjena, otvoren }: { x: Kontekst; id?: string; prije: Poruka[]; promjena: () => void; otvoren?: (id: string) => void }) {
  const [poruke, postavi] = useState(prije), [greska, javi] = useState<string>(), [prekid, zapamti] = useState<AbortController>(), [prilozi, prilozi_] = useState<Prilog[]>([]), [salje, broji] = useState(0), [nad, nadji] = useState(false);
  const razgovorId = useRef(id), upis = useRef<HTMLTextAreaElement>(null), datoteke = useRef<HTMLInputElement>(null), dno = useRef<HTMLDivElement>(null), tijek = useRef(prekid);
  tijek.current = prekid;
  useEffect(() => () => tijek.current?.abort(), []);
  useEffect(() => { if (poruke.length) dno.current?.scrollIntoView({ block: "end" }); }, [poruke, greska]);
  const smije = x.tvrtka.razina !== "cita";

  const prilozi1 = async (d: FileList | null) => {
    if (!d?.length || !smije) return;
    javi(undefined);
    for (const f of [...d]) {
      broji((n) => n + 1);
      try {
        const o = await posaljiDatoteku<{ dokumentId: string; naziv: string }>(`${x.api}/dokumenti`, f);
        prilozi_((p) => (p.some((y) => y.id === o.dokumentId) ? p : [...p, { id: o.dokumentId, naziv: o.naziv }]));
      } catch (e) { javi((e as Error).message); }
      broji((n) => n - 1);
    }
    upis.current?.focus();
  };

  const posaljiPoruku = async (tekst: string) => {
    if (prekid || salje || (!tekst.trim() && !prilozi.length)) return;
    const a = new AbortController(), prije = poruke, dokumenti = prilozi;
    zapamti(a);
    javi(undefined);
    prilozi_([]);
    postavi([...prije, { tko: "osoba", tekst, dokumenti, podrucja: [] }, { tko: "pomocnik", tekst: "", dokumenti: [], podrucja: [] }]);
    if (upis.current) { upis.current.value = ""; rasti(upis.current); }
    const dopuni = (f: (p: Poruka) => Poruka) => postavi((p) => [...p.slice(0, -1), f(p.at(-1)!)]);
    let novi: string | undefined;
    try {
      await tok<Dogadjaj>(`${x.api}/razgovor`, { razgovorId: razgovorId.current, tekst, dokumentIds: dokumenti.map((d) => d.id) }, a.signal, (d) => {
        if (d.vrsta === "razgovor") { if (!razgovorId.current) novi = d.id; razgovorId.current = d.id; }
        else if (d.vrsta === "tekst") dopuni((p) => ({ ...p, tekst: p.tekst + d.tekst }));
        else if (d.vrsta === "podrucje") dopuni((p) => ({ ...p, podrucja: [...new Set([...p.podrucja, d.naziv])] }));
        else throw new GreskaServera(d.poruka, 200);
      });
    } catch (e) {
      if (!a.signal.aborted) javi((e as Error).message);
      if (e instanceof GreskaServera && e.status !== 200) { postavi(prije); prilozi_(dokumenti); if (upis.current) { upis.current.value = tekst; rasti(upis.current); } }
    }
    if (novi) otvoren?.(novi);
    zapamti(undefined);
    promjena();
    upis.current?.focus();
  };

  return (
    <div className={nad ? "tijek nad" : "tijek"} onDragOver={(e) => { e.preventDefault(); nadji(smije); }} onDragLeave={() => nadji(false)} onDrop={(e) => { e.preventDefault(); nadji(false); void prilozi1(e.dataTransfer.files); }}>
      <div className="poruke" aria-live="polite" aria-busy={!!prekid}>
        {!poruke.length && <div className="pocetak">
          <p className="mut">{smije ? tr("Pitajte o knjigama ovog klijenta ili priložite račun, izvod ili tablicu. Prijedlozi čekaju na ekranu Provjera i knjižite ih samo vi.") : tr("Pitajte o knjigama ovog klijenta.")}</p>
          <div className="odabiri">{PRIJEDLOZI[x.tvrtka.vrsta].filter((_, i) => smije || i < 2).map((t) => <button key={t} type="button" onClick={() => posaljiPoruku(t)}>{t}</button>)}</div>
        </div>}
        {poruke.map((p, i) => p.tko === "osoba" ? <div key={i} className="moje">{p.tekst && <p>{p.tekst}</p>}{p.dokumenti.map((d) => <small key={d.id}>{d.naziv}</small>)}</div> : (
          <div key={i} className="odgovor-modela">
            <Tekst t={p.tekst} />
            {prekid && i === poruke.length - 1 ? <p className="mut radi">{p.podrucja.length ? tr`Gledam: ${p.podrucja.map((y) => tr(y)).join(", ")}` : tr("Razmišljam")}</p>
              : p.podrucja.length > 0 && <p className="mut sitno-slovo">{tr`Pregledano: ${p.podrucja.map((y) => tr(y)).join(", ")}`}</p>}
          </div>))}
        <Greska>{greska}</Greska>
      </div>
      <form className="upis" onSubmit={(e) => { e.preventDefault(); void posaljiPoruku(upis.current!.value); }}>
        {(prilozi.length > 0 || salje > 0) && <ul className="prilozi">{prilozi.map((d) => <li key={d.id}>{d.naziv}<button type="button" aria-label={tr`Makni ${d.naziv}`} title={tr("Makni iz poruke, dokument ostaje u Aldu")} onClick={() => prilozi_(prilozi.filter((y) => y !== d))}>×</button></li>)}{salje > 0 && <li className="mut">{tr("Šaljem")}</li>}</ul>}
        <div>
          {smije && <><input ref={datoteke} type="file" multiple hidden onChange={(e) => { void prilozi1(e.target.files); e.target.value = ""; }} /><Radnja ikona="prilog" naziv={tr("Priloži dokument")} onClick={() => datoteke.current?.click()} /></>}
          <textarea ref={upis} rows={1} maxLength={12_000} autoFocus aria-label={tr("Poruka")} placeholder={tr("Pitajte ili zadajte posao")} onInput={(e) => rasti(e.currentTarget)}
            onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void prilozi1(e.clipboardData.files); } }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void posaljiPoruku(e.currentTarget.value); } }} />
          {prekid ? <Radnja ikona="zaustavi" naziv={tr("Prekini")} onClick={() => prekid.abort()} /> : <Radnja type="submit" ikona="posalji" naziv={tr("Pošalji")} className="salji" disabled={salje > 0} />}
        </div>
      </form>
      <div ref={dno} />
    </div>
  );
}

const rasti = (e: HTMLTextAreaElement) => { e.style.height = "auto"; e.style.height = `${Math.min(e.scrollHeight + 2, 220)}px`; };
