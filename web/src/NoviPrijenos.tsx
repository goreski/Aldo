import { useEffect, useRef, useState } from "react";
import { POLJA_TABLICA, potpun, VRSTE_TABLICA, type VrstaTablice } from "../../src/uvoz/poljaTablica.ts";
import type { ProcitanaTablica } from "../../src/uvoz/programi/predlozi.ts";
import type { StanjePrijenosa, ZaPregled } from "../../src/server/prijenosi.ts";
import { dohvati, posalji, posaljiDio, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja } from "./dijelovi.tsx";
import { Izbor } from "./Izbor.tsx";
import { mnozina, tr, trPoruka } from "./jezik.ts";
import { datum } from "./oblik.ts";
import { polja } from "./Prijava.tsx";

interface Odabrana { put: string; datoteka: File }
type Opis = ProcitanaTablica["opis"];
const poruka = (t: string) => t.split("\n").map((r, i) => {
  const m = /^(.+), redak (\d+): (.+)$/.exec(r);
  return <span key={i} className="redak">{m ? `${tr`${m[1]!}, redak ${m[2]!}`}: ${trPoruka(m[3]!)}` : trPoruka(r)}</span>;
});

async function izStabla(e: FileSystemEntry, iznad = ""): Promise<Odabrana[]> {
  if (e.isFile) return [{ put: iznad + e.name, datoteka: await new Promise<File>((r, x) => (e as FileSystemFileEntry).file(r, x)) }];
  const citac = (e as FileSystemDirectoryEntry).createReader(), sve: Odabrana[] = [];
  for (let dio: FileSystemEntry[]; (dio = await new Promise<FileSystemEntry[]>((r, x) => citac.readEntries(r, x))).length;) for (const d of dio) sve.push(...await izStabla(d, `${iznad}${e.name}/`));
  return sve;
}
const izOdabira = (f: FileList | null): Odabrana[] => [...(f ?? [])].map((datoteka) => ({ put: datoteka.webkitRelativePath || datoteka.name, datoteka }));

export function NoviPrijenos({ promjena }: { promjena: () => void }) {
  const [p, postavi] = useState<StanjePrijenosa | null>(), s = useSlanje(), [nad, nadji] = useState(false), [slanje, broji] = useState<{ n: number; od: number } | null>(null);
  const datoteke = useRef<Odabrana[]>([]), upisano = useRef<Klijent>({}), mapa = useRef<HTMLInputElement>(null), odabir = useRef<HTMLInputElement>(null), traje = p?.tijek != null, preneseno = p?.ishod && "tvrtkaId" in p.ishod ? p.ishod.tvrtkaId : null;

  useEffect(() => void s.salji(async () => {
    const x = await dohvati<StanjePrijenosa | null>("/uvoz");
    postavi(x && !x.salji.length ? x : null);
  }), []);
  useEffect(() => {
    if (!traje) return;
    const sat = setInterval(() => void dohvati<StanjePrijenosa | null>("/uvoz").then(postavi, () => {}), 1000);
    return () => clearInterval(sat);
  }, [traje]);
  useEffect(() => { if (preneseno) promjena(); }, [preneseno]);

  const nastavi = async (x: StanjePrijenosa, u: ZaPregled = {}) => {
    try {
      do {
        for (const [i, n] of x.salji.entries()) {
          broji({ n: i + 1, od: x.salji.length });
          await posaljiDio(`/uvoz/${x.id}/datoteka?n=${n}`, datoteke.current[n]!.datoteka);
        }
        broji(null);
        x = await posalji<StanjePrijenosa>(`/uvoz/${x.id}/pregled`, u);
        u = {};
        postavi(x);
      } while (x.salji.length);
    } finally { broji(null); }
  };
  const dodaj = (nove: Odabrana[]) => nove.length && s.salji(async () => {
    const ime = (d: Odabrana) => d.datoteka.name.toLowerCase();
    const prije = p?.program === "tablice" ? datoteke.current.filter((d) => !nove.some((n) => ime(n) === ime(d))) : [], sve = [...prije, ...nove];
    const x = await posalji<StanjePrijenosa>("/uvoz", { datoteke: sve.map((d) => ({ put: d.put, velicina: d.datoteka.size })) });
    datoteke.current = sve;
    await nastavi(x, x.program === "tablice" && p?.tablice ? { tablice: p.tablice.map((t) => t.opis) } : {});
  });
  const pregledaj = (u: ZaPregled) => s.salji(() => nastavi(p!, u));
  const ispocetka = () => s.salji(async () => { if (p) await posalji(`/uvoz/${p.id}/odustani`); datoteke.current = []; upisano.current = {}; postavi(null); });

  const naslov = <h1>{tr("Prijenos iz drugog programa")}</h1>;
  if (p === undefined) return <>{naslov}{s.greska ? <Greska>{s.greska}</Greska> : <p className="mut" aria-busy="true">{tr("Učitavam")}</p>}</>;
  if (p && traje) return (
    <>{naslov}
      <div className="razmak-gore" role="status"><p>{tr`Prenosim knjige: ${Math.floor(p.tijek! * 100)} %`}</p><progress max={1} value={p.tijek!} aria-label={tr("Napredak prijenosa")} />
        <p className="mut">{tr("Možete raditi nešto drugo. Klijent će se pojaviti na popisu kad se salda provjere.")}</p></div></>);
  if (p && preneseno) return (
    <>{naslov}
      <div className="dobro razmak-gore" role="status"><p>{p.program === "aldo" ? tr("Klijent je vraćen, a njegovi podaci slažu se s izvozom.") : tr("Knjige su prenesene i slažu se sa starim programom.")}</p></div>
      <div className="act"><a className="gumb go" href={p.program === "aldo" ? `#/t/${preneseno}` : `#/t/${preneseno}/prijenos`}>{tr("Otvori klijenta")}</a><button type="button" disabled={s.zauzet} onClick={ispocetka}>{tr("Prenesi još jednog")}</button></div></>);

  const razlike = p?.ishod && "razlike" in p.ishod ? p.ishod : null, tablice = p?.tablice, zatvoreno = !!p && p.program !== "tablice";
  return (
    <>
      <div className="bar">{naslov}{p && <div className="act"><Radnja ikona="prekini" naziv={tr("Počni ispočetka")} disabled={s.zauzet} onClick={ispocetka} /></div>}</div>
      {!p && <p className="razmak">{tr("Aldo sam prepozna podatke, prenese ih kao novog klijenta i usporedi salda sa starim programom. Ako se nešto ne slaže, ne sprema ništa. Stari program se ne mijenja.")}</p>}
      {!zatvoreno && <div className={nad ? "pusti nad" : "pusti"} onDragOver={(e) => { e.preventDefault(); nadji(true); }} onDragLeave={() => nadji(false)} onDrop={(e) => {
        e.preventDefault();
        nadji(false);
        const stabla = [...e.dataTransfer.items].flatMap((i) => i.webkitGetAsEntry() ?? []);
        void Promise.all(stabla.map((x) => izStabla(x))).then((d) => void dodaj(d.flat()));
      }}>
        <p className="razmak">{p ? tr("Povucite ovamo još tablica ako nešto nedostaje.") : tr("Povucite ovamo mapu ili tablice iz starog programa, ili izvoz iz Alda.")}</p>
        <input ref={mapa} type="file" hidden {...{ webkitdirectory: "" }} onChange={(e) => { dodaj(izOdabira(e.target.files)); e.target.value = ""; }} />
        <input ref={odabir} type="file" hidden multiple accept=".zip,.xlsx,.xls,.csv,.tsv,.txt,.dbf" onChange={(e) => { dodaj(izOdabira(e.target.files)); e.target.value = ""; }} />
        <div className="act sredina">
          <button type="button" className={p ? undefined : "go"} disabled={s.zauzet} onClick={() => mapa.current!.click()}>{tr("Odaberi mapu")}</button>
          <button type="button" disabled={s.zauzet} onClick={() => odabir.current!.click()}>{tr("Odaberi datoteke")}</button>
        </div>
      </div>}
      {!p && <dl className="opis">
        <dt>iPOS</dt><dd>{tr("Mapa DATA, najčešće C:\\Ipos\\DATA. Zatvorite iPOS prije odabira. Prenose se sve godine, računi, partneri, PDV, JOPPD i imovina.")}</dd>
        <dt>Aldo</dt><dd>{tr("Datoteka aldo-izvoz, onakva kakva je preuzeta. Vraća se cijeli klijent: knjige, računi, plaće i dokumenti.")}</dd>
        <dt>{tr("Drugi program")}</dt><dd>{tr("Glavna knjiga i bruto bilanca izvezene u Excel, CSV ili DBF. Dodajte i kontni plan i partnere ako ih program može izvesti.")}</dd>
      </dl>}
      {s.zauzet && <p className="mut" role="status" aria-busy="true">{slanje ? tr`Šaljem datoteku ${slanje.n} od ${slanje.od}` : tr("Čitam podatke")}</p>}
      <Greska>{s.greska}</Greska>
      {p?.tvrtke && !s.zauzet && <div className="obrazac"><Izbor naziv={tr("Koju tvrtku prenosite?")} vrijednost={p.tvrtka ?? ""} promijeni={(tvrtka) => pregledaj({ tvrtka })} mogucnosti={p.tvrtke.map((t) => ({ id: t.oznaka, naziv: t.naziv, opis: t.oib ? `${tr("OIB")} ${t.oib}` : t.oznaka }))} /></div>}
      {tablice && <Tablice key={JSON.stringify(tablice)} tablice={tablice} zauzet={s.zauzet} model={!!p.model && (!!p.greska || !tablice.every((t) => t.opis.vrsta && potpun(t.opis)))} primijeni={(t) => pregledaj({ tablice: t })} prepoznaj={() => pregledaj({ model: true })} />}
      {p?.greska && !s.zauzet && <div className="pitanje razmak stackv" role="alert"><p className="greska">{poruka(p.greska)}</p></div>}
      {razlike && !s.zauzet && <section className="pitanje razmak" role="alert">
        <p>{tr("Prenesene knjige ne slažu se sa starim programom, pa ništa nije spremljeno.")}</p>
        <ul className="redovi">{razlike.razlike.map((r) => <li key={r}>{trPoruka(r)}</li>)}</ul>
        {razlike.ukupno > razlike.razlike.length && <p className="mut">{tr`I još ${razlike.ukupno - razlike.razlike.length}.`}</p>}
        <p>{p?.program === "tablice" ? tr("Najčešće nedostaje dio glavne knjige, bruto bilanca je na drugi dan ili se početno stanje ponavlja svake godine.") : p?.program === "aldo" ? tr("Napravite novi izvoz i pokušajte ponovno.") : tr("Provjerite je li stari program bio zatvoren i jesu li sve godine u odabranoj mapi.")}</p>
      </section>}
      {p?.sazetak && !s.zauzet && <Potvrda key={p.id + p.tvrtka} p={p} upisano={upisano.current} prenesi={async (u) => { upisano.current = u; postavi(await posalji<StanjePrijenosa>(`/uvoz/${p.id}/pokreni`, u)); }} />}
    </>
  );
}

interface Klijent { naziv?: string; oib?: string; program?: string }

function Potvrda({ p, upisano, prenesi }: { p: StanjePrijenosa; upisano: Klijent; prenesi: (u: Klijent) => Promise<void> }) {
  const z = p.sazetak!, s = useSlanje(), tvrtka = p.tvrtke?.find((t) => t.oznaka === p.tvrtka);
  const uz = [z.racuna > 0 && tr`Računi: ${z.racuna}`, z.dokumenata > 0 && tr`Dokumenti: ${z.dokumenata}`, z.pdv > 0 && tr`Prijave PDV-a: ${z.pdv}`, z.joppd > 0 && tr`Izvješća JOPPD: ${z.joppd}`, z.sredstava > 0 && tr`Dugotrajna imovina: ${z.sredstava}`].filter(Boolean).join(", ");
  return (
    <form className="obrazac" onSubmit={(e) => { const u = polja(e); s.salji(() => prenesi({ naziv: u.naziv, oib: u.oib || undefined, program: u.program || undefined })); }}>
      <h2>{tr("Spremno za prijenos")}</h2>
      <dl className="opis">
        {z.od && z.do && <><dt>{tr("Razdoblje")}</dt><dd>{datum(z.od)} – {datum(z.do)}</dd></>}
        <dt>{tr("Knjiženja")}</dt><dd>{mnozina(z.temeljnica, "temeljnica", "temeljnice", "temeljnica")}</dd>
        <dt>{tr("Konta i partneri")}</dt><dd>{mnozina(z.konta, "konto", "konta", "konta")}, {mnozina(z.partnera, "partner", "partnera", "partnera")}</dd>
        {uz && <><dt>{tr("Uz knjige")}</dt><dd>{uz}</dd></>}
        {z.provjera.length > 0 && <><dt>{tr("Usporedba salda na dan")}</dt><dd>{z.provjera.map(datum).join(", ")}</dd></>}
      </dl>
      {z.napomene.length > 0 && <details open={p.program === "aldo"}><summary>{tr`Napomene (${z.napomene.length})`}</summary><ul className="redovi">{z.napomene.map((n) => <li key={n}>{trPoruka(n)}</li>)}</ul></details>}
      <div className="two">
        <Polje naziv={tr("Naziv klijenta")} name="naziv" defaultValue={upisano.naziv ?? z.naziv ?? tvrtka?.naziv} maxLength={200} required />
        <Polje naziv={tr("OIB")} name="oib" defaultValue={upisano.oib ?? z.oib ?? tvrtka?.oib} inputMode="numeric" pattern="\d{11}" title={tr("OIB ima 11 znamenki")} />
        {p.program === "tablice" && <Polje naziv={tr("Naziv starog programa, neobavezno")} name="program" defaultValue={upisano.program} maxLength={60} />}
      </div>
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet}>{p.program === "aldo" ? tr("Vrati klijenta") : tr("Prenesi knjige")}</button>
    </form>
  );
}

function Tablice({ tablice, zauzet, model, primijeni, prepoznaj }: { tablice: ProcitanaTablica[]; zauzet: boolean; model: boolean; primijeni: (t: Opis[]) => void; prepoznaj: () => void }) {
  const [opisi, postavi] = useState(tablice.map((t) => t.opis)), [otvorene, otvori] = useState<number[]>([]);
  const promijeni = (i: number, dio: Partial<Opis>) => opisi.map((o, j) => (i === j ? { ...o, ...dio } : o)), izmijenjeno = opisi.some((o, i) => o !== tablice[i]!.opis);
  const naziv = (t: ProcitanaTablica) => (tablice.filter((y) => y.opis.datoteka === t.opis.datoteka).length > 1 ? `${t.opis.datoteka}, ${t.opis.list}` : t.opis.datoteka);
  return (
    <section className="razmak">
      <h2>{tr("Prepoznate tablice")}</h2>
      {model && <div className="pitanje act razmak"><span>{tr("Umjetna inteligencija može prepoznati stupce umjesto vas. Modelu se šalje prvih 8 redaka svake tablice.")}</span><button type="button" className="go" disabled={zauzet} onClick={prepoznaj}>{tr("Prepoznaj stupce")}</button></div>}
      <ul className="redovi">{tablice.map((t, i) => {
        const o = opisi[i]!, gotovo = potpun(o), otvoreno = !!o.vrsta && (!gotovo || otvorene.includes(i));
        return (
          <li key={i} className="tablica-prijenosa">
            <span>{naziv(t)}{!gotovo && <small className="istaknuto">{tr("Odaberite stupce koji nedostaju")}</small>}</span>
            <div className="act">
              <Izbor skriNaziv naziv={tr`Što je u tablici ${naziv(t)}`} vrijednost={o.vrsta ?? "ne"} mogucnosti={[...Object.entries(VRSTE_TABLICA).map(([id, n]) => ({ id, naziv: tr(n) })), { id: "ne", naziv: tr("Ne prenosi se") }]}
                promijeni={(v) => { if (v !== (o.vrsta ?? "ne")) primijeni(promijeni(i, { vrsta: v === "ne" ? null : (v as VrstaTablice), stupci: {}, naDan: undefined })); }} />
              {o.vrsta && gotovo && <Radnja ikona="postavke" naziv={tr("Stupci")} aria-expanded={otvoreno} onClick={() => otvori(otvoreno ? otvorene.filter((y) => y !== i) : [...otvorene, i])} />}
            </div>
            {otvoreno && <div className="two">
              {o.vrsta === "salda" && <Polje naziv={tr("Bruto bilanca je na dan")} type="date" value={o.naDan ?? ""} onChange={(e) => postavi(promijeni(i, { naDan: e.target.value || undefined }))} />}
              {Object.entries(POLJA_TABLICA[o.vrsta!]).map(([polje, n]) => (
                <Izbor key={polje} naziv={tr(n)} vrijednost={o.stupci[polje] ?? ""} prazno={tr("Nema")} promijeni={(v) => { const { [polje]: _, ...ostali } = o.stupci; postavi(promijeni(i, { stupci: v ? { ...ostali, [polje]: v } : ostali })); }}
                  mogucnosti={[{ id: "", naziv: tr("Nema") }, ...t.stupci.map((y) => ({ id: y.slovo, naziv: y.naziv || tr`Stupac ${y.slovo}`, opis: y.primjer && tr`na primjer ${y.primjer}` }))]} />))}
            </div>}
          </li>);
      })}</ul>
      {izmijenjeno && <button type="button" className="go razmak-gore" disabled={zauzet} onClick={() => primijeni(opisi)}>{tr("Provjeri")}</button>}
    </section>
  );
}
