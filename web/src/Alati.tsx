import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { ispisi } from "../../src/iznos.ts";
import type { Centi, Konto, Partner, RedBilance } from "../../src/knjige.ts";
import type { Modul } from "../../src/moduli.ts";
import { type Stopa, STOPE } from "../../src/racuni.ts";
import type { Tvrtka } from "../../src/ured.ts";
import { upit, usePodaci } from "./api.ts";
import { Ikona, Radnja, Ucitano } from "./dijelovi.tsx";
import { izracunaj, uCente } from "./kalkulator.ts";
import { nadji } from "./oblik.ts";
import { poglavljeEkrana } from "./upute.ts";
import Upute from "./Upute.tsx";
import { tr } from "./jezik.ts";

interface T { tvrtka: Tvrtka }
const NAJVISE = 100;

function useKopiranje() {
  const [sto, zapamti] = useState<string | null>(null), sat = useRef(0);
  useEffect(() => () => clearTimeout(sat.current), []);
  const kopiraj = async (kljuc: string, t: string) => {
    if (navigator.clipboard) await navigator.clipboard.writeText(t);
    else {
      const p = document.createElement("textarea"), prije = document.activeElement as HTMLElement | null;
      p.value = t;
      document.body.append(p);
      p.select();
      document.execCommand("copy");
      p.remove();
      prije?.focus();
    }
    zapamti(kljuc);
    clearTimeout(sat.current);
    sat.current = window.setTimeout(() => zapamti(null), 1500);
  };
  return { sto, kopiraj };
}
type Kopiranje = ReturnType<typeof useKopiranje>;

function useStrelice(upis: string) {
  const [odabran, oznaci] = useState<string | null>(null), kopiran = useRef<string | null>(null);
  return (kljucevi: string[], uzmi: (kljuc: string) => void, prvi = kljucevi[0]) => {
    const na = odabran !== null && kljucevi.includes(odabran) ? odabran : upis.trim() ? prvi ?? null : null;
    const tipka = (e: KeyboardEvent) => {
      const pomak = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
      if (pomak) {
        const i = Math.max(0, Math.min(kljucevi.length - 1, (na === null ? -1 : kljucevi.indexOf(na)) + pomak));
        if (kljucevi[i] === undefined) return;
        oznaci(kljucevi[i]);
        kopiran.current = null;
        document.getElementById(idRetka(kljucevi[i]))?.scrollIntoView({ block: "nearest" });
      } else if (na !== null && (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey && kopiran.current !== na))) {
        uzmi(na);
        kopiran.current = na;
      } else return;
      e.preventDefault();
    };
    return { na, tipka, oznaci: (kljuc: string | null) => { oznaci(kljuc); kopiran.current = null; } };
  };
}
const idRetka = (kljuc: string) => `traka-${kljuc}`;

const Podatak = ({ k, naziv, t, ispis = t, id, na }: { k: Kopiranje; naziv: string; t: string; ispis?: string; id?: string; na?: boolean }) => (
  <button type="button" id={id} className={`podatak ${na ? "na" : ""}`} title={tr("Kopiraj")} onClick={() => k.kopiraj(naziv, t)}><small>{naziv}</small><span>{ispis}</span><small role="status">{k.sto === naziv && tr("Kopirano")}</small></button>);

const Trazi = ({ naziv, upis, promijeni, na, tipka }: { naziv: string; upis: string; promijeni: (t: string) => void; na: string | null; tipka: (e: KeyboardEvent) => void }) => (
  <input type="search" autoFocus autoComplete="off" aria-activedescendant={na === null ? undefined : idRetka(na)} onKeyDown={tipka} placeholder={naziv} aria-label={naziv} value={upis} onChange={(e) => promijeni(e.target.value)} />);
const Ostalo = ({ svih }: { svih: number }) => svih > NAJVISE && <p className="mut">{tr`Prikazano je prvih ${NAJVISE} od ${svih}. Upišite još koje slovo.`}</p>;

export function Konta({ tvrtka }: T) {
  const g = new Date().getFullYear(), smijeSaldo = !tvrtka.nedostupni.includes("financijsko"), k = useKopiranje(), [upis, trazi] = useState(""), strelice = useStrelice(upis);
  const p = usePodaci<Konto[]>(`/tvrtke/${tvrtka.id}/konta`), b = usePodaci<RedBilance[]>(smijeSaldo ? `/tvrtke/${tvrtka.id}/bruto-bilanca${upit({ od: `${g}-01-01`, do: `${g}-12-31` })}` : null);
  const saldo = new Map<string, Centi>(b.podaci?.map((r) => [r.konto, r.saldo]));
  return <Ucitano p={p}>{(svi) => {
    const r = nadji(svi, (x) => `${x.broj} ${x.naziv}`, upis), { na, tipka, oznaci } = strelice(r.slice(0, NAJVISE).map((x) => x.broj), (broj) => k.kopiraj(broj, broj));
    return <>
      <Trazi naziv={tr("Traži konto")} upis={upis} promijeni={(t) => { trazi(t); oznaci(null); }} na={na} tipka={tipka} />
      <p className="mut sitno-slovo">{smijeSaldo ? tr`Klik ili Tab kopira broj konta. Saldo je za ${g}. godinu.` : tr("Klik ili Tab kopira broj konta.")}</p>
      {!r.length ? <p className="mut">{svi.length ? tr("Nema takvog konta.") : tr("Lista je prazna.")}</p> : <ul>{r.slice(0, NAJVISE).map((x) => (
        <li key={x.broj}><button type="button" id={idRetka(x.broj)} className={`redak ${na === x.broj ? "na" : ""}`} title={tr("Kopiraj broj")} onClick={() => k.kopiraj(x.broj, x.broj)}><b>{x.broj}</b><span>{x.naziv}</span><span className="n" role="status">{k.sto === x.broj ? tr("Kopirano") : saldo.get(x.broj) ? ispisi(saldo.get(x.broj)!) : ""}</span></button>
          {smijeSaldo && <NovaKartica h={`#/t/${tvrtka.id}/kartica/${x.broj}`} naziv={tr("Kartica u novom prozoru")} ikona="kartica" />}</li>))}</ul>}
      <Ostalo svih={r.length} />
    </>;
  }}</Ucitano>;
}

const NovaKartica = ({ h, naziv, ikona }: { h: string; naziv: string; ikona: "kartica" }) => (
  <a className="iko krajnji" href={h} target="_blank" rel="noreferrer" aria-label={naziv}><Ikona ime={ikona} /><span className="tip" aria-hidden="true">{naziv}</span></a>);

export function PartneriAlat({ tvrtka }: T) {
  const p = usePodaci<Partner[]>(`/tvrtke/${tvrtka.id}/partneri`), k = useKopiranje(), [upis, trazi] = useState(""), [id, otvori] = useState<string | null>(null), strelice = useStrelice(upis);
  return <Ucitano p={p}>{(svi) => {
    const r = nadji(svi, (x) => `${x.naziv} ${x.oib ?? ""} ${x.straniPorezniBroj ?? ""} ${x.mjesto ?? ""}`, upis), otvoren = r.length === 1 ? r[0]!.id : id, vidljivi = r.slice(0, NAJVISE);
    const podaci = (x: Partner) => ([["naziv", tr("Naziv"), x.naziv], ["oib", tr("OIB"), x.oib ?? x.straniPorezniBroj], ["adresa", tr("Adresa"), [x.adresa, [x.postanskiBroj, x.mjesto].filter(Boolean).join(" ")].filter(Boolean).join(", ")], ["iban", tr("IBAN"), x.iban], ["email", tr("E-adresa"), x.email]] as const).filter((d): d is typeof d & { 2: string } => !!d[2]);
    const { na, tipka, oznaci } = strelice(vidljivi.flatMap((x) => [x.id, ...(x.id === otvoren ? podaci(x).map(([d]) => `${x.id}/${d}`) : [])]), (kljuc) => {
      const [partner, dio] = kljuc.split("/"), d = dio && podaci(vidljivi.find((x) => x.id === partner)!).find(([y]) => y === dio);
      if (d) return void k.kopiraj(d[1], d[2]);
      otvori(partner!);
      oznaci(`${partner}/naziv`);
    }, r.length === 1 ? `${r[0]!.id}/naziv` : undefined);
    return <>
      <Trazi naziv={tr("Traži naziv, OIB ili mjesto")} upis={upis} promijeni={(t) => { trazi(t); oznaci(null); }} na={na} tipka={tipka} />
      {!r.length ? <p className="mut">{svi.length ? tr("Nema takvog partnera.") : tr("Još nema partnera.")}</p> : <ul>{vidljivi.map((x) => (
        <li key={x.id}><button type="button" id={idRetka(x.id)} className={`redak ${na === x.id ? "na" : ""}`} aria-expanded={otvoren === x.id} onClick={() => otvori(otvoren === x.id ? null : x.id)}><span>{x.naziv}</span>{otvoren !== x.id && <span className="n">{x.oib}</span>}</button>
          <NovaKartica h={`#/t/${tvrtka.id}/partneri/${x.id}`} naziv={tr("Kartica u novom prozoru")} ikona="kartica" />
          {otvoren === x.id && <div className="podaci">{podaci(x).map(([d, n, t]) => <Podatak key={d} id={idRetka(`${x.id}/${d}`)} na={na === `${x.id}/${d}`} k={k} naziv={n} t={t} />)}</div>}</li>))}</ul>}
      <Ostalo svih={r.length} />
    </>;
  }}</Ucitano>;
}

let traka: { izraz: string; c: Centi }[] = [];
let zadnjiIzraz = "", zadnjaStopa: Stopa = 25;
const upisivo = (c: Centi) => (c / 100).toFixed(2).replace(".", ",");

export function Kalkulator() {
  const [izraz, upisi] = useState(zadnjiIzraz), [stopa, odaberi] = useState<Stopa>(zadnjaStopa), [ranije, zapisi] = useState(traka), k = useKopiranje();
  zadnjiIzraz = izraz; zadnjaStopa = stopa;
  const v = izracunaj(izraz), c = v === null ? null : uCente(v), osnovica = v === null ? 0 : uCente(v / (1 + stopa / 100));
  const zavrsi = () => {
    if (c === null) return;
    traka = [{ izraz, c }, ...traka].slice(0, 20);
    zapisi(traka);
    upisi(upisivo(c));
  };
  const redak = (naziv: string, c: Centi) => <Podatak k={k} naziv={naziv} t={upisivo(c)} ispis={ispisi(c)} />;
  return <>
    <input autoFocus className="desno" autoComplete="off" spellCheck={false} aria-label={tr("Izraz")} placeholder="(1.200 + 35,50) * 3" value={izraz} aria-invalid={!!izraz.trim() && c === null && !/[-+*/(:×÷−]\s*$/.test(izraz)} onChange={(e) => upisi(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "=") { e.preventDefault(); zavrsi(); } }} />
    <p className="mut sitno-slovo">{tr("Enter zapisuje račun, a klik na iznos ga kopira.")}</p>
    {c !== null && <div className="podaci">
      {redak(tr("Rezultat"), c)}
      <div className="seg" role="group" aria-label={tr("Stopa PDV-a")}>{STOPE.filter((s) => s > 0).map((s) => <button key={s} type="button" aria-pressed={stopa === s} onClick={() => odaberi(s)}>{s} %</button>)}</div>
      {redak(tr("S dodanim PDV-om"), uCente(v! * (1 + stopa / 100)))}
      {redak(tr("Osnovica, ako je PDV već uračunat"), osnovica)}
      {redak(tr("PDV u tom iznosu"), c - osnovica)}
    </div>}
    {ranije.length > 0 && <><div className="uredu"><h3>{tr("Raniji računi")}</h3><Radnja ikona="prekini" naziv={tr("Obriši ranije račune")} className="krajnji" onClick={() => { traka = []; zapisi(traka); }} /></div>
      <ul>{ranije.map((r, i) => <li key={ranije.length - i}><button type="button" className="redak" title={tr("Vrati u izraz")} onClick={() => upisi(r.izraz)}><span>{r.izraz}</span><span className="n">{ispisi(r.c)}</span></button></li>)}</ul></>}
  </>;
}

export function UputeAlat({ ekran, moduli }: { ekran: string; moduli: Modul[] }) {
  const [[poglavlje, naslov], idi] = useState<(string | undefined)[]>(() => [poglavljeEkrana(ekran, moduli)]);
  return (
    <div onClickCapture={(e) => {
      const h = (e.target as Element).closest("a")?.getAttribute("href");
      if (!h?.startsWith("#/upute") || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      idi(h.split("/").slice(2).map(decodeURIComponent));
    }}><Upute poglavlje={poglavlje} naslov={naslov} /></div>
  );
}
