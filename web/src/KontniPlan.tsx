import { useState } from "react";
import type { IshodPlana } from "../../src/kontniPlan.ts";
import type { Konto } from "../../src/knjige.ts";
import { posalji, uBase64, upit, usePodaci, useSlanje } from "./api.ts";
import { Godine, Greska, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { mnozina, tr } from "./jezik.ts";
import { odgovara } from "./oblik.ts";
import { usePamti } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
interface Skupine { skupine: Konto[]; planovi: { id: string; naziv: string }[] }
type Izvor = { plan: string } | { datoteka: { naziv: string; sadrzaj: string } };

const NAJVISE = 2000;
const konta = (n: number) => mnozina(n, "konto", "konta", "konta");

export function procitajKonta(tekst: string): Konto[] {
  return tekst.split(/\r?\n/).map((r) => r.trim()).filter(Boolean).map((r, i) => {
    const m = /^"?(\d{3,8})"?[\s;,]+"?(.+?)"?[;,\s]*$/.exec(r);
    if (!m) throw new Error(tr`${i + 1}. red nije ispravan: ${r.slice(0, 60)}`);
    return { broj: m[1]!, naziv: m[2]! };
  });
}

function UcitajPlan({ x, planovi, gotovo }: X & { planovi: Skupine["planovi"]; gotovo: (dodano: number) => void }) {
  const [p, postavi] = useState<{ izvor: Izvor; naziv: string; ishod: IshodPlana } | null>(null), s = useSlanje();
  const zovi = (izvor: Izvor, samoPregled: boolean) => posalji<IshodPlana>(`${x.api}/konta/plan`, { ...izvor, samoPregled });
  const pregledaj = (izvor: Izvor, naziv: string) => s.salji(async () => postavi({ izvor, naziv, ishod: await zovi(izvor, true) }));
  const izDatoteke = (f: File | undefined) => { if (f) s.salji(async () => {
    const izvor = { datoteka: { naziv: f.name, sadrzaj: uBase64(new Uint8Array(await f.arrayBuffer())) } };
    postavi({ izvor, naziv: f.name, ishod: await zovi(izvor, true) });
  }); };
  if (!p) return (
    <div className="obrazac">
      {planovi.map((g) => (
        <div key={g.id} className="stackv">
          <p>{tr("Aldov kontni plan za poduzetnike ima sve razrede, skupine i konta, od temeljnog kapitala do izvanbilančnih zapisa. Konta su već raspoređena u bilancu i račun dobiti i gubitka.")}</p>
          <button className="go" type="button" disabled={s.zauzet} onClick={() => pregledaj({ plan: g.id }, tr(g.naziv))}>{tr("Pregledaj gotov plan")}</button>
        </div>))}
      <div className="pusti">
        <label>{s.zauzet ? tr("Učitavam") : tr("Ili odaberite datoteku s planom koji već koristite (.xlsx, .csv ili .dbf). Prvi stupac je broj konta, a drugi naziv.")}<br />
          <input type="file" accept=".xlsx,.csv,.txt,.dbf" disabled={s.zauzet} onChange={(e) => { izDatoteke(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      <Greska>{s.greska}</Greska>
    </div>);
  const { novih, postojecih, razliciti, upozorenja, redovi } = p.ishod;
  return (
    <div className="obrazac">
      <h2>{p.naziv}</h2>
      <p>{novih ? tr`Novo: ${konta(novih)}.` : tr("Klijent već ima sva konta iz ovog plana.")}{postojecih > 0 && novih > 0 && <> {tr`Već postoji: ${konta(postojecih)}. Ona i njihova knjiženja ostaju kakva jesu.`}</>}</p>
      {upozorenja.map((u) => <p key={u} className="istaknuto">{tr(u)}</p>)}
      {razliciti.length > 0 && (
        <details open={razliciti.length <= 10}>
          <summary>{tr`Isti broj, drukčiji naziv: ${konta(razliciti.length)}`}</summary>
          <p className="mut">{tr("Ostaje sadašnji naziv. Ako konto kod vas znači nešto drugo nego u planu, provjerite odgovara li vam ovaj plan.")}</p>
          <table className="stack">
            <thead><tr><th>{tr("Broj")}</th><th>{tr("Sadašnji naziv")}</th><th>{tr("U planu")}</th></tr></thead>
            <tbody>{razliciti.map((r) => <tr key={r.broj}><td data-l={tr("Broj")}>{r.broj}</td><td data-l={tr("Sadašnji naziv")}>{r.naziv}</td><td data-l={tr("U planu")}>{r.uPlanu}</td></tr>)}</tbody>
          </table>
        </details>)}
      <details>
        <summary>{tr("Pokaži sva konta plana")}</summary>
        <table className="plan"><tbody>{redovi.map((r) => r.skupina ? <Skupina key={`s${r.broj}`} k={r} /> : <tr key={r.broj}><td>{r.broj}</td><td>{r.naziv}{r.postoji && <small>{tr("Već postoji")}</small>}</td></tr>)}</tbody></table>
      </details>
      <Greska>{s.greska}</Greska>
      <div className="act">
        <button className="go" type="button" disabled={s.zauzet || !redovi.length} onClick={() => s.salji(async () => gotovo((await zovi(p.izvor, false)).novih))}>{novih ? tr("Dodaj konta iz plana") : tr("Dodaj nazive skupina")}</button>
        <Radnja ikona="prekini" naziv={tr("Odustani")} disabled={s.zauzet} onClick={() => postavi(null)} />
      </div>
    </div>);
}

const Skupina = ({ k }: { k: Konto }) => <tr className={`skupina r${Math.min(k.broj.length, 3)}`}><th scope="row">{k.broj}</th><th scope="rowgroup">{k.naziv}</th></tr>;

export function KontniPlan({ x }: X) {
  const [trazi, postavi] = usePamti("trazi", ""), [otvoreno, otvori] = useState<"plan" | "unos" | null>(x.konta.length ? null : "plan"), [tekst, upisi] = useState(""), [dodano, zapamti] = useState<number | null>(null), s = useSlanje();
  const sk = usePodaci<Skupine>(`${x.api}/konta/skupine`), skupine = sk.podaci?.skupine ?? [];
  const [godina, uGodini] = usePamti<number | null>("godina", null), promet = usePodaci<Konto[]>(godina ? `${x.api}/konta${upit({ godina })}` : null, String(godina)), popis = godina ? promet.podaci ?? [] : x.konta;
  const odaberi = (g: number) => { uGodini(g); x.promijeniRazdoblje({ od: `${g}-01-01`, do: `${g}-12-31` }); };
  const vidljiva = popis.filter((k) => odgovara(`${k.broj} ${k.naziv}`, trazi)), smije = x.tvrtka.razina === "knjizi", poredak = useRedoslijed(({ broj, naziv }: Konto) => ({ broj, naziv }), "broj");
  const prikazana = poredak.slozi(vidljiva).slice(0, NAJVISE), promijeni = (o: "plan" | "unos") => otvori(otvoreno === o ? null : o);
  const naslovi = (i: number) => poredak.red !== "broj" ? [] : skupine.filter((g) => g.broj !== prikazana[i]!.broj && prikazana[i]!.broj.startsWith(g.broj) && !prikazana[i - 1]?.broj.startsWith(g.broj));
  return (
    <>
      <div className="bar">
        <h1>{tr("Kontni plan")}</h1>
        <div className="act">
          {x.konta.length > 0 && <input className="trazi" type="search" placeholder={tr("Traži konto")} aria-label={tr("Traži konto")} value={trazi} onChange={(e) => postavi(e.target.value)} />}
          {smije && <><Radnja ikona="konta" naziv={tr("Učitaj kontni plan")} aria-expanded={otvoreno === "plan"} onClick={() => promijeni("plan")} />
            <Radnja ikona="nova" className="go nova" naziv={tr("Dodaj konta")} aria-expanded={otvoreno === "unos"} onClick={() => promijeni("unos")} /></>}
        </div>
      </div>
      {dodano !== null && <p role="status" className="dobro">{tr`Dodano konta: ${dodano}.`}</p>}
      {smije && otvoreno === "plan" && <UcitajPlan x={x} planovi={sk.podaci?.planovi ?? []} gotovo={(n) => { uGodini(null); zapamti(n); otvori(null); sk.osvjezi(); x.osvjezi(); }} />}
      {smije && otvoreno === "unos" && (
        <form className="obrazac" onSubmit={(e) => {
          e.preventDefault();
          s.salji(async () => {
            const nova = procitajKonta(tekst), ima = new Set(x.konta.map((k) => k.broj));
            for (const k of nova) {
              if (ima.has(k.broj)) throw new Error(tr`Konto ${k.broj} već postoji. Uklonite taj red pa pokušajte ponovno.`);
              ima.add(k.broj);
            }
            await posalji(`${x.api}/konta`, { konta: nova });
            uGodini(null);
            zapamti(nova.length);
            upisi("");
            otvori(null);
            x.osvjezi();
          });
        }}>
          <label><span className="naslov">{tr("Jedan konto u redu, prvo broj pa naziv. Možete zalijepiti dva stupca iz Excela.")}</span>
            <textarea rows={8} value={tekst} placeholder={tr("1000 Žiro račun\n1201 Kupci u zemlji")} onChange={(e) => upisi(e.target.value)} required /></label>
          <Greska>{s.greska}</Greska>
          <button className="go" disabled={s.zauzet}>{tr("Dodaj")}</button>
        </form>
      )}
      {x.konta.length > 0 && x.stanje.prviDatum && (
        <div className="raz bez-ispisa">
          <div className="seg" role="group" aria-label={tr("Prikaz")}>
            <button type="button" aria-pressed={!godina} onClick={() => uGodini(null)}>{tr("Sva konta")}</button>
            <button type="button" aria-pressed={!!godina} onClick={() => { if (!godina) odaberi(Number(x.razdoblje.do.slice(0, 4))); }}>{tr("S prometom")}</button>
          </div>
          {godina && <Godine prvi={x.stanje.prviDatum} godina={godina} odaberi={odaberi} />}
        </div>)}
      {x.konta.length > 0 && (godina && !promet.podaci ? <Ucitano p={promet}>{() => null}</Ucitano> : vidljiva.length ? (
        <table className="plan">
          <thead><tr><Stupac r={poredak} po="broj">{tr("Broj")}</Stupac><Stupac r={poredak} po="naziv">{tr("Naziv")}</Stupac></tr></thead>
          <tbody>{prikazana.flatMap((k, i) => [...naslovi(i).map((g) => <Skupina key={`s${g.broj}`} k={g} />), <tr key={k.broj}><td>{k.broj}</td><td><a href={`#/t/${x.tvrtka.id}/kartica/${k.broj}`}>{k.naziv}</a></td></tr>])}</tbody>
        </table>
      ) : <p className="mut">{!godina ? tr("Nema takvog konta.") : popis.length ? tr`Među kontima s prometom u ${godina}. nema takvog konta.` : tr`U ${godina}. nema konta s prometom.`}</p>)}
      {vidljiva.length > NAJVISE && <p className="mut">{tr`Prikazano je prvih ${NAJVISE} od ${vidljiva.length}. Suzite pretragu.`}</p>}
      {!x.konta.length && !smije && <p className="mut">{tr("Kontni plan još nije unesen.")}</p>}
    </>
  );
}
