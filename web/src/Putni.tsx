import { useState } from "react";
import type { Dopuna } from "../../src/dopune.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Stavka } from "../../src/knjige.ts";
import {
  INOZEMNE, ispisiSate, type IzracunPuta, izracunajPut, type KontaPutnih, NAZIVI_KONTA_PUTNIH, type ObracunPuta, POCETNE, type PodaciNaloga, type PostavkePutnih, type PutniNalog, TROSKOVI_PUTA, type TrosakPuta, type VrstaTroska, VOZILA, type Vozilo,
} from "../../src/putni.ts";
import type { Postavke } from "../../src/racuni.ts";
import { ZADANA_PUTNIH } from "../../src/zadanaKonta.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Datum, Greska, Ikona, Iznos, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { type Kontekst, Stavke, uIzbor, OUobicajenima, uobicajena } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { izvorno, tr } from "./jezik.ts";
import { danas, datum, odgovara } from "./oblik.ts";
import { iznosPolja } from "./Place.tsx";
import { polja } from "./Prijava.tsx";
import { usePamti, vratiSeNa, zamijeni } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
interface OsobaNaloga { sifra: string; ime: string; radnoMjesto?: string }
interface Redak { id: string; oznaka: string | null; radnik: OsobaNaloga; odrediste: string; svrha: string; od: string; do: string; predlozio: string; odAgenta: boolean; imaObracun: boolean; trosak: number | null; temeljnica: string | null; ponisten: string | null }
interface Pregled extends Omit<PutniNalog, "proknjizeno"> { radnik: OsobaNaloga; izracun: IzracunPuta | null; stavke: Stavka[] | null; kilometar: number }

const ili = (t: string | undefined) => t?.trim() || undefined;
const vrijeme = (t: string) => `${datum(t)} ${t.slice(11)}`;
const odDo = (a: string, b: string) => (a === b ? datum(a) : `${datum(a)} – ${datum(b)}`);
const Stanje = ({ r }: { r: Pick<Redak, "oznaka" | "temeljnica" | "ponisten" | "imaObracun" | "odAgenta" | "predlozio"> }) =>
  r.ponisten ? <span className="mut">{tr("Poništen")}</span> : r.temeljnica ? <>{tr`Temeljnica ${r.temeljnica}`}</> : !r.oznaka ? <span className="istaknuto">{tr("Čeka izdavanje")}{r.odAgenta && `, ${r.predlozio}`}</span> : r.imaObracun ? <span className="istaknuto">{tr("Čeka knjiženje")}</span> : <>{tr("Izdan")}</>;

export function PutniNalozi({ x }: X) {
  const p = usePodaci<Redak[]>(`${x.api}/putni`), postavke = usePodaci<PostavkePutnih | null>(`${x.api}/putni/postavke`), [trazi, postavi] = usePamti("trazi", ""), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}/putni`;
  const poredak = useRedoslijed((n: Redak) => ({ broj: n.oznaka, radnik: n.radnik.ime, odrediste: n.odrediste, put: n.od, trosak: n.trosak }));
  return (
    <>
      <div className="bar"><h1>{tr("Putni nalozi")}</h1><div className="act bez-ispisa"><input className="trazi" type="search" placeholder={tr("Traži radnika ili mjesto")} aria-label={tr("Traži putni nalog")} value={trazi} onChange={(e) => postavi(e.target.value)} />
        {smije && <a className="iko" href={`${put}/postavke`} aria-label={tr("Konta i iznosi")}><Ikona ime="postavke" /><span className="tip" aria-hidden="true">{tr("Konta i iznosi")}</span></a>}<Ispis x={x} />{smije && <Veza ikona="nova" className="go" naziv={tr("Novi nalog")} href={`${put}/novi`} />}</div></div>
      {postavke.podaci === null && <p className="pitanje razmak">{tr("Prije prvog knjiženja odaberite")} <a href={`${put}/postavke`}>{tr("konta za putne naloge")}</a>.</p>}
      <Ucitano p={p}>{(svi) => {
        const r = svi.filter((n) => odgovara(`${n.oznaka ?? ""} ${n.radnik.ime} ${n.odrediste} ${n.svrha}`, trazi));
        return !r.length ? <p className="mut">{svi.length ? tr("Nema takvog naloga.") : tr("Još nema putnih naloga.")}</p> : (
          <table className="stack"><thead><tr><Stupac r={poredak} po="broj">{tr("Broj")}</Stupac><Stupac r={poredak} po="radnik">{tr("Radnik")}</Stupac><Stupac r={poredak} po="odrediste">{tr("Odredište")}</Stupac><Stupac r={poredak} po="put">{tr("Put")}</Stupac><th>{tr("Stanje")}</th><Stupac r={poredak} po="trosak" n>{tr("Trošak")}</Stupac></tr></thead>
            <tbody>{poredak.slozi(r).map((n) => <tr key={n.id}><td data-l={tr("Broj")}><a href={`${put}/${n.id}`}>{n.oznaka ?? tr("Nacrt")}</a></td><td data-l={tr("Radnik")}>{n.radnik.ime}</td><td data-l={tr("Odredište")}>{n.odrediste}<small>{n.svrha}</small></td><td data-l={tr("Put")}>{odDo(n.od, n.do)}</td>
              <td data-l={tr("Stanje")}><Stanje r={n} /></td><Iznos oznaka={tr("Trošak")} c={n.trosak ?? 0} /></tr>)}</tbody></table>);
      }}</Ucitano>
    </>
  );
}

export function DopunaObracuna({ x, d, gotovo }: X & { d: Dopuna; gotovo: () => Promise<void> }) {
  const { nalogId, obracun } = d.podaci as { nalogId: string; obracun: Partial<ObracunPuta> };
  const p = usePodaci<Pregled>(`${x.api}/putni/nalozi/${nalogId}`), postavke = usePodaci<PostavkePutnih | null>(`${x.api}/putni/postavke`);
  return <Ucitano p={{ ...p, podaci: postavke.podaci === undefined ? undefined : p.podaci, greska: p.greska ?? postavke.greska }}>{(n) => (
    <><p className="mut">{n.radnik.ime}, {n.nalog.odrediste}, {odDo(n.nalog.od, n.nalog.do)}</p><UnosObracuna x={x} d={{ ...n, obracun: obracun as ObracunPuta }} postavke={postavke.podaci ?? POCETNE} gotovo={gotovo} /></>)}</Ucitano>;
}

export function UnosNaloga({ x, p, pocetno, spremljeno, gotovo }: X & { p?: Pregled; pocetno?: { radnik?: string; nalog?: Partial<PodaciNaloga> }; spremljeno?: (id: string) => Promise<void>; gotovo?: () => void }) {
  const radnici = usePodaci<(OsobaNaloga & { id: string })[]>(`${x.api}/putni/radnici`), s = useSlanje(), n: Partial<PodaciNaloga> | undefined = p?.nalog ?? pocetno?.nalog, [odabran, odaberi] = useState(p?.radnikId ?? ""), [vozilo, postavi] = useState<Vozilo>(n?.vozilo ?? "privatni"), [d, promijeni] = useState({ od: n?.od ?? "", do: n?.do ?? "" }), put = `#/t/${x.tvrtka.id}/putni`;
  return (
    <>
      {!p && !pocetno && <><div className="bar"><h1>{tr("Novi putni nalog")}</h1></div></>}
      <Ucitano p={radnici}>{(r) => { const radnikId = odabran || (r.find((y) => y.sifra === pocetno?.radnik)?.id ?? ""); return !r.length ? <p>{tr("Prvo dodajte")} <a href={`#/t/${x.tvrtka.id}/osobe/novi`}>{tr("radnika")}</a>.</p> : (
        <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => {
          if (!radnikId) throw new Error(tr("Odaberite radnika."));
          const nalog: PodaciNaloga = { datum: f.datum!, odrediste: f.odrediste!, svrha: f.svrha!, ...d, vozilo, automobil: ili(f.automobil), predujam: iznosPolja(f.predujam, tr("Predujam")), napomena: ili(f.napomena) };
          const { id } = await posalji<{ id: string }>(`${x.api}/putni`, { id: p?.id, radnikId, nalog });
          if (spremljeno) await spremljeno(id); else if (gotovo) gotovo(); else zamijeni(`${put}/${id}`);
        }); }}>
          <div className="two"><Izbor obavezno naziv={tr("Radnik")} mogucnosti={r.map((y) => ({ id: y.id, naziv: `${y.ime}, ${y.sifra}` }))} vrijednost={radnikId} promijeni={odaberi} /><Upis naziv={tr("Odredište")} izvor={`${x.api}/prijedlozi/odrediste`} name="odrediste" defaultValue={n?.odrediste} maxLength={200} required /></div>
          <Upis naziv={tr("Svrha puta")} izvor={`${x.api}/prijedlozi/svrha-puta`} name="svrha" defaultValue={n?.svrha} maxLength={500} required />
          <div className="cetiri"><Polje naziv={tr("Polazak")} type="date" value={d.od} onChange={(e) => promijeni({ od: e.target.value, do: d.do && d.do >= e.target.value ? d.do : e.target.value })} required /><Polje naziv={tr("Povratak")} type="date" value={d.do} min={d.od} onChange={(e) => promijeni({ ...d, do: e.target.value })} required />
            <Polje naziv={tr("Nalog izdan")} name="datum" type="date" key={n?.datum ? "" : d.od} defaultValue={n?.datum ?? (d.od && d.od < danas() ? d.od : danas())} max={d.od} required /><Polje naziv={tr("Predujam")} name="predujam" className="desno" inputMode="decimal" defaultValue={n?.predujam ? ispisi(n.predujam) : ""} /></div>
          <div className="seg">{Object.entries(VOZILA).map(([v, ime]) => <button key={v} type="button" aria-pressed={vozilo === v} onClick={() => postavi(v as Vozilo)}>{tr(ime)}</button>)}</div>
          {(vozilo === "privatni" || vozilo === "sluzbeni") && <Upis naziv={tr("Marka i registracija")} izvor={`${x.api}/prijedlozi/automobil`} name="automobil" defaultValue={n?.automobil} maxLength={100} required={vozilo === "privatni"} />}
          <Polje naziv={tr("Napomena")} name="napomena" defaultValue={n?.napomena} maxLength={1000} />
          <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi nacrt")}</button>{pocetno ? null : gotovo ? <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={gotovo} /> : <Veza ikona="prekini" naziv={tr("Odustani")} href={put} />}</div>
        </form>); }}</Ucitano>
    </>
  );
}

export function EkranPutnog({ x, id }: X & { id: string }) {
  const p = usePodaci<Pregled>(`${x.api}/putni/nalozi/${id}`), postavke = usePodaci<PostavkePutnih | null>(`${x.api}/putni/postavke`), s = useSlanje(), [otvoreno, otvori] = useState<"nalog" | "obracun" | "ponisti" | null>(null);
  const smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}/putni`, nazivi = new Map(x.konta.map((k) => [k.broj, k.naziv])), sve = { ...p, podaci: p.podaci && postavke.podaci !== undefined ? { d: p.podaci, k: postavke.podaci } : undefined, greska: p.greska ?? postavke.greska };
  const radi = (radnja: string, tijelo?: object) => s.salji(async () => { await posalji(`${x.api}/putni/nalozi/${id}/${radnja}`, tijelo); otvori(null); p.osvjezi(); x.osvjezi(); });
  return (
    <>
      <Ucitano p={sve}>{({ d, k }) => {
        const n = d.nalog, i = d.izracun, mijenja = smije && !d.temeljnica && !d.ponisten, unos = mijenja && (otvoreno === "obracun" || (!!d.oznaka && !d.obracun && n.do <= danas() && otvoreno !== "ponisti"));
        return (
          <>
            <div className="bez-ispisa">
              <div className="bar"><h1>{d.oznaka ? tr`Putni nalog ${d.oznaka}` : tr("Nacrt putnog naloga")}</h1><div className="act">
                {d.ponisten && <span className="mut">{tr("Poništen")}: {d.ponisten}</span>}
                {mijenja && !d.oznaka && <><Radnja ikona="postavke" naziv={tr("Izmijeni nalog")} aria-expanded={otvoreno === "nalog"} onClick={() => otvori(otvoreno === "nalog" ? null : "nalog")} />
                  <Radnja ikona="prekini" naziv={tr("Obriši nacrt")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/putni/nalozi/${id}/obrisi`); vratiSeNa(put); })} /></>}
                {mijenja && d.oznaka && <Radnja ikona="storno" naziv={tr("Poništi nalog")} aria-expanded={otvoreno === "ponisti"} onClick={() => otvori(otvoreno === "ponisti" ? null : "ponisti")} />}
                <Ispis x={x} />
                {mijenja && !d.oznaka && <button type="button" className="go" disabled={s.zauzet} onClick={() => radi("izdaj", { verzija: d.verzija })}>{tr("Izdaj nalog")}</button>}
                {d.temeljnica && i!.ukupnoNeoporezivo > 0 && <a className="gumb go" href={`#/t/${x.tvrtka.id}/place/joppd:${d.obracun!.datumIsplate}`}>{tr("JOPPD")}</a>}</div></div>
              {!d.oznaka && <p className="mut razmak">{tr("Nacrt,")} {d.odAgenta ? tr`predložio ${d.predlozio}` : tr`spremio korisnik ${d.predlozio}`}{tr(". Broj dobiva kad ga izdate.")}</p>}
              <Greska>{s.greska}</Greska>
              {otvoreno === "ponisti" && <form className="obrazac" onSubmit={(e) => { const f = polja(e); radi("ponisti", { razlog: f.razlog }); }}><Polje naziv={tr("Zašto se poništava")} name="razlog" maxLength={300} autoFocus required /><div className="act"><button className="go" disabled={s.zauzet}>{tr("Poništi nalog")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(null)} /></div></form>}
              {otvoreno === "nalog" ? <UnosNaloga x={x} p={d} gotovo={() => { otvori(null); p.osvjezi(); }} /> : (
                <ul className="redovi razmak">{([[tr("Radnik"), `${d.radnik.ime}, ${d.radnik.sifra}`], [tr("Odredište"), n.odrediste], [tr("Svrha puta"), n.svrha], [tr("Predviđeno"), odDo(n.od, n.do)], [tr("Prijevoz"), `${tr(VOZILA[n.vozilo])}${n.automobil ? `, ${n.automobil}` : ""}`], [tr("Predujam"), n.predujam ? ispisi(n.predujam) : ""], [tr("Izdano"), d.izdao ? `${datum(n.datum)}, ${d.izdao}` : ""], [tr("Napomena"), n.napomena ?? ""]] as const)
                  .filter(([, v]) => v).map(([naziv, v]) => <li key={naziv}><span className="mut">{naziv}</span><span>{v}</span></li>)}</ul>)}
              {unos ? <UnosObracuna x={x} d={d} postavke={k ?? POCETNE} odustani={d.obracun ? () => otvori(null) : undefined} gotovo={() => { otvori(null); p.osvjezi(); }} /> : i && (
                <>
                  <div className="uredu razmak-gore razmak"><h2>{tr("Obračun")}</h2>{mijenja && <Radnja ikona="postavke" naziv={tr("Izmijeni obračun")} onClick={() => otvori("obracun")} />}</div>
                  <Zbroj i={i} predujam={d.obracun!.predujam} />
                  <ul className="redovi razmak"><li><span className="mut">{tr("Put")}</span><span>{vrijeme(d.obracun!.polazak)} – {vrijeme(d.obracun!.povratak)}, {tr`${ispisiSate(i.sati)} sati`}</span></li>
                    {i.dnevnice.map((r, j) => <li key={j}><span>{r.drzava ? tr`Dnevnica, ${tr(r.drzava)}` : tr("Dnevnica u zemlji")}{r.pola && `, ${tr("pola")}`}{r.obroka > 0 && <span className="mut">, {tr`osigurano obroka: ${r.obroka}`}</span>}</span><span>{ispisi(r.iznos)}</span></li>)}
                    {d.obracun!.automobil && <li><span>{tr`Privatni automobil, ${d.obracun!.automobil.kilometara} km`}<span className="mut">, {d.obracun!.automobil.relacija}</span></span><span>{ispisi(i.ukupnoKilometri)}</span></li>}
                    {d.obracun!.troskovi.map((t, j) => <li key={`t${j}`}><span>{tr(TROSKOVI_PUTA[t.vrsta])}, {t.opis}{t.platio === "tvrtka" && <span className="mut">, {tr("platila tvrtka")}</span>}</span><span className={t.platio === "tvrtka" ? "mut" : ""}>{ispisi(t.iznos)}</span></li>)}</ul>
                  {i.upozorenja.map((u) => <p key={u} className="istaknuto">{tr(u)}</p>)}
                  {d.obracun!.izvjesce && <><h2 className="razmak-gore">{tr("Izvješće s puta")}</h2><p style={{ whiteSpace: "pre-wrap" }}>{d.obracun!.izvjesce}</p></>}
                  <h2 className="razmak-gore">{tr("Knjiženje")}{d.temeljnica && tr`, temeljnica ${d.temeljnica}`}</h2>
                  {d.stavke ? <Stavke stavke={d.stavke} nazivi={nazivi} /> : <p className="mut">{tr("Prvo odaberite")} <a href={`${put}/postavke`}>{tr("konta za putne naloge")}</a>.</p>}
                  {mijenja && d.oznaka && d.stavke && d.stavke.length > 0 && <div className="act razmak-gore"><button type="button" className="go" disabled={s.zauzet || !d.obracun!.izvjesce} onClick={() => radi("proknjizi", { verzija: d.verzija, zaIsplatu: i.zaIsplatu })}>{tr("Proknjiži obračun")}</button><span className="mut">{tr`Datum knjiženja je ${datum(d.obracun!.datum)}`}</span></div>}
                  {mijenja && !d.oznaka && <p className="mut razmak-gore">{tr("Prvo izdajte nalog, a zatim proknjižite obračun.")}</p>}
                </>)}
              {mijenja && !unos && !d.obracun && d.oznaka && <div className="act"><button type="button" onClick={() => otvori("obracun")}>{tr("Upiši obračun")}</button></div>}
            </div>
            <IspisNaloga x={x} d={d} />
          </>
        );
      }}</Ucitano>
    </>
  );
}

const Zbroj = ({ i, predujam }: { i: IzracunPuta; predujam: number }) => (
  <div className="brojke">{([[tr("dnevnice"), i.ukupnoDnevnice], [tr("kilometri"), i.ukupnoKilometri], [tr("računi radnika"), i.ukupnoTroskovi], [tr("predujam"), predujam], [i.zaIsplatu < 0 ? tr("radnik vraća") : tr("za isplatu"), Math.abs(i.zaIsplatu)]] as const).filter(([, c], j) => c || j === 4).map(([n, c]) => <div key={n}><strong>{ispisi(c)}</strong>{n}</div>)}</div>);

interface RedTroska { vrsta: VrstaTroska; opis: string; iznos: string; platio: TrosakPuta["platio"] }
const VRIJEME = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;

function UnosObracuna({ x, d, postavke, odustani, gotovo }: X & { d: Pregled; postavke: Pick<PostavkePutnih, "dnevnica" | "kilometar">; odustani?: () => void; gotovo: () => void | Promise<void> }) {
  const o = d.obracun, n = d.nalog, s = useSlanje(), [p, postavi] = useState({
    datum: o?.datum ?? (n.do > danas() ? n.do : danas()), datumIsplate: o?.datumIsplate ?? (n.do > danas() ? n.do : danas()), polazak: o ? o.polazak ?? "" : `${n.od}T08:00`, povratak: o ? o.povratak ?? "" : `${n.do}T18:00`, granica: o?.granica ?? "", tecaj: o?.tecajUsd ? ispisi(o.tecajUsd, 4) : "", udaljeno: o?.udaljeno ?? true,
    brojiloOd: String(o?.automobil?.brojiloOd ?? ""), brojiloDo: String(o?.automobil?.brojiloDo ?? ""), kilometara: String(o?.automobil?.kilometara ?? ""), relacija: o?.automobil?.relacija ?? "", predujam: ispisi(o?.predujam ?? n.predujam), izvjesce: o?.izvjesce ?? "",
  });
  const [drzave, postaviDrzave] = useState(o?.drzave ?? []), [obroci, postaviObroke] = useState(o?.obroci ?? []), [troskovi, postaviTroskove] = useState<RedTroska[]>(o?.troskovi?.map((t) => ({ ...t, iznos: ispisi(t.iznos) })) ?? []);
  const upisi = (k: keyof typeof p) => ({ value: p[k] as string, onChange: (e: { target: { value: string } }) => postavi({ ...p, [k]: e.target.value }) });
  const drzava = (i: number, u: Partial<ObracunPuta["drzave"][number]> | null) => postaviDrzave(u ? drzave.map((y, j) => (j === i ? { ...y, ...u } : y)) : drzave.filter((_, j) => j !== i));
  const trosak = (i: number, u: Partial<RedTroska> | null) => postaviTroskove(u ? troskovi.map((y, j) => (j === i ? { ...y, ...u } : y)) : troskovi.filter((_, j) => j !== i));
  const dolari = drzave.some((y) => INOZEMNE[y.drzava]?.valuta === "USD"), privatni = n.vozilo === "privatni";
  const sastavi = (): ObracunPuta => {
    if (drzave.some((y) => !y.drzava || !VRIJEME.test(y.od))) throw new Error(tr("Za svaku državu odaberite naziv i upišite kad je radnik u nju ušao."));
    if (!VRIJEME.test(p.polazak) || !VRIJEME.test(p.povratak)) throw new Error(tr("Upišite vrijeme polaska i povratka."));
    return {
      datum: p.datum, datumIsplate: p.datumIsplate, polazak: p.polazak, povratak: p.povratak, drzave, granica: drzave.length ? ili(p.granica) : undefined, tecajUsd: dolari && p.tecaj ? iznosPolja(p.tecaj, tr("Tečaj"), 4) : undefined, udaljeno: p.udaljeno, obroci,
      automobil: privatni && p.kilometara ? { brojiloOd: Number(p.brojiloOd), brojiloDo: Number(p.brojiloDo), kilometara: Number(p.kilometara), relacija: p.relacija } : undefined,
      troskovi: troskovi.map((t) => ({ ...t, iznos: iznosPolja(t.iznos, tr("Iznos računa")) })), predujam: iznosPolja(p.predujam, tr("Predujam")), izvjesce: p.izvjesce,
    };
  };
  let i: IzracunPuta | null = null, zasto = "";
  try { i = izracunajPut(sastavi(), n.vozilo, postavke); } catch (e) { zasto = (e as Error).message; }
  const obrok = (j: number, koliko: number) => postaviObroke(i!.dnevnice.map((_, k) => (k === j ? koliko : obroci[k] ?? 0)));
  return (
    <form className="obrazac razmak-gore" onSubmit={(e) => { e.preventDefault(); s.salji(async () => { if (!i) throw new Error(tr(zasto)); await posalji(`${x.api}/putni/nalozi/${d.id}/obracun`, { obracun: { ...sastavi(), obroci: i.dnevnice.map((r) => r.obroka) } }); await gotovo(); }); }}>
      <h2>{tr("Obračun")}</h2>
      <div className="two"><Polje naziv={tr("Polazak")} type="datetime-local" {...upisi("polazak")} required /><Polje naziv={tr("Povratak")} type="datetime-local" {...upisi("povratak")} min={p.polazak} required /></div>
      <div className="uredu"><span>{tr("Strane države")}</span><Radnja ikona="nova" naziv={tr("Dodaj državu")} onClick={() => postaviDrzave([...drzave, { drzava: "", od: "" }])} /></div>
      {drzave.map((y, j) => <div className="dio" key={j}><Izbor obavezno naziv={tr("Država")} mogucnosti={Object.keys(INOZEMNE).map((id) => ({ id, naziv: tr(id) }))} vrijednost={y.drzava} promijeni={(v) => drzava(j, { drzava: v })} />
        <label className="rastegni"><span className="naslov">{j ? tr("Ulazak u državu") : tr("Prelazak hrvatske granice")}</span><Datum naziv={j ? tr("Ulazak u državu") : tr("Prelazak hrvatske granice")} vrsta="datetime-local" value={y.od} onChange={(e) => drzava(j, { od: e.target.value })} required /></label><Radnja ikona="prekini" naziv={tr("Ukloni državu")} className="krajnji" onClick={() => drzava(j, null)} /></div>)}
      {drzave.length > 0 && <><div className="two"><Polje naziv={tr("Povratak preko hrvatske granice")} type="datetime-local" {...upisi("granica")} required />{dolari && <Polje naziv={tr("Dolara za jedan euro")} className="desno" inputMode="decimal" placeholder="1,1650" {...upisi("tecaj")} required />}</div>
        <p className="mut">{tr("Vremena upišite po hrvatskom vremenu. Zrakoplovom put u inozemstvo počinje dva sata prije polijetanja iz Hrvatske.")}</p></>}
      <label className="kvacica"><input type="checkbox" checked={p.udaljeno} onChange={(e) => postavi({ ...p, udaljeno: e.target.checked })} /> {tr("Odredište je udaljeno barem 30 km")}</label>
      {i && i.dnevnice.length > 0 && <><span className="naslov">{tr("Osigurani ručak i večera po dnevnici")}</span><ul className="redovi">{i.dnevnice.map((r, j) => (
        <li key={j}><span>{r.drzava ? tr(r.drzava) : tr("U zemlji")}{r.pola && `, ${tr("pola")}`}</span><span className="act"><span className="seg">{[0, 1, 2].map((k) => <button key={k} type="button" aria-label={tr`Obroka: ${k}`} aria-pressed={r.obroka === k} onClick={() => obrok(j, k)}>{k}</button>)}</span>{ispisi(r.iznos)}</span></li>))}</ul></>}
      {privatni && <div className="cetiri"><Polje naziv={tr("Brojilo na polasku")} type="number" min={0} {...upisi("brojiloOd")} /><Polje naziv={tr("Brojilo na povratku")} type="number" min={0} {...upisi("brojiloDo")} />
        <Polje naziv={tr("Službenih kilometara")} type="number" min={1} {...upisi("kilometara")} placeholder={Number(p.brojiloDo) > Number(p.brojiloOd) ? String(Number(p.brojiloDo) - Number(p.brojiloOd)) : ""} /></div>}
      {privatni && <Upis naziv={tr("Relacija")} izvor={`${x.api}/prijedlozi/relacija`} maxLength={300} {...upisi("relacija")} required={!!p.kilometara} />}
      <div className="uredu"><span>{tr("Računi s puta")}</span><Radnja ikona="nova" naziv={tr("Dodaj račun")} onClick={() => postaviTroskove([...troskovi, { vrsta: "prijevoz", opis: "", iznos: "", platio: "radnik" }])} /></div>
      {troskovi.map((t, j) => <div className="dio uzi" key={j}><Izbor naziv={tr("Vrsta")} mogucnosti={Object.entries(TROSKOVI_PUTA).map(([id, v]) => ({ id, naziv: tr(v) }))} vrijednost={t.vrsta} promijeni={(v) => trosak(j, { vrsta: v as VrstaTroska })} />
        <Upis rastegni naziv={tr("Opis")} izvor={`${x.api}/prijedlozi/trosak-puta`} value={t.opis} maxLength={300} onChange={(e) => trosak(j, { opis: e.target.value })} required /><Polje naziv={tr("Iznos")} className="desno" inputMode="decimal" value={t.iznos} aria-invalid={procitaj(t.iznos) === null} onChange={(e) => trosak(j, { iznos: e.target.value })} required />
        <Radnja ikona="partneri" naziv={tr("Platila tvrtka")} aria-pressed={t.platio === "tvrtka"} className="krajnji" onClick={() => trosak(j, { platio: t.platio === "tvrtka" ? "radnik" : "tvrtka" })} /><Radnja ikona="prekini" naziv={tr("Ukloni račun")} className="krajnji" onClick={() => trosak(j, null)} /></div>)}
      {troskovi.some((t) => t.platio === "tvrtka") && <p className="mut">{tr("Označeni račun platila je tvrtka i knjiži se u Ulaznim računima ili Izvodima. Ovdje se samo navodi.")}</p>}
      <label><span className="naslov">{tr("Izvješće s puta")}</span><textarea rows={3} maxLength={5000} {...upisi("izvjesce")} /></label>
      <div className="cetiri"><Polje naziv={tr("Isplaćeni predujam")} className="desno" inputMode="decimal" {...upisi("predujam")} /><Polje naziv={tr("Datum obračuna")} type="date" min={p.povratak.slice(0, 10)} {...upisi("datum")} required /><Polje naziv={tr("Datum isplate")} type="date" {...upisi("datumIsplate")} required /></div>
      {i ? <Zbroj i={i} predujam={procitaj(p.predujam) ?? 0} /> : <p className="mut" role="status">{tr(zasto)}</p>}
      <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi obračun")}</button>{odustani && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} />}</div>
    </form>
  );
}

function IspisNaloga({ x, d }: X & { d: Pregled }) {
  const t = usePodaci<Postavke | null>(`${x.api}/postavke`), n = d.nalog, o = d.obracun, i = d.izracun, p = izvorno;
  const Red = ({ naziv, v }: { naziv: string; v?: string | false }) => (v ? <tr><td>{naziv}</td><td>{v}</td></tr> : null);
  return (
    <article className="isprava samo-ispis">
      <p className="razmak">{t.podaci?.naziv ?? x.tvrtka.naziv}{t.podaci && <>, {t.podaci.adresa}, {t.podaci.postanskiBroj} {t.podaci.mjesto}, OIB {t.podaci.oib}</>}</p>
      <h1>Putni nalog {d.oznaka ?? "(nacrt)"}{d.ponisten && ", poništen"}</h1>
      <table className="razmak"><tbody>
        <Red naziv="Datum izdavanja" v={datum(n.datum)} /><Red naziv="Radnik" v={`${d.radnik.ime}${d.radnik.radnoMjesto ? `, ${d.radnik.radnoMjesto}` : ""}`} /><Red naziv="Odredište" v={n.odrediste} /><Red naziv="Svrha puta" v={n.svrha} /><Red naziv="Predviđeno trajanje" v={odDo(n.od, n.do)} />
        <Red naziv="Prijevoz" v={`${VOZILA[n.vozilo]}${n.automobil ? `, ${n.automobil}` : ""}`} /><Red naziv="Odobreni predujam" v={n.predujam > 0 && `${ispisi(n.predujam)} EUR`} /><Red naziv="Napomena" v={n.napomena} /></tbody></table>
      <div className="potpisi"><p>Nalogodavac</p><p>Radnik</p></div>
      {o && i && <>
        <h2 className="razmak-gore">Obračun na dan {datum(o.datum)}</h2>
        <table className="razmak"><tbody>
          <Red naziv="Polazak i povratak" v={`${vrijeme(o.polazak)} – ${vrijeme(o.povratak)}, ${ispisiSate(i.sati)} sati`} />
          {o.drzave.map((y, j) => <Red key={j} naziv={j ? "Ulazak u državu" : "Prelazak hrvatske granice"} v={`${vrijeme(y.od)}, ${y.drzava}`} />)}<Red naziv="Povratak preko hrvatske granice" v={o.granica && vrijeme(o.granica)} /><Red naziv="Tečaj" v={o.tecajUsd !== undefined && `1 EUR = ${ispisi(o.tecajUsd, 4)} USD`} />
          <Red naziv="Privatni automobil" v={o.automobil && `${o.automobil.relacija}, brojilo ${o.automobil.brojiloOd} do ${o.automobil.brojiloDo}`} /></tbody></table>
        <table><thead><tr><th>Naknada ili trošak</th><th className="n">EUR</th></tr></thead><tbody>
          {i.dnevnice.map((r, j) => <tr key={j}><td>{r.pola ? "Pola dnevnice" : "Dnevnica"}, {r.drzava ?? "Hrvatska"}, {ispisi(r.osnovica)}{r.obroka > 0 && `, umanjeno ${r.obroka * 30} % zbog osiguranih obroka`}</td><Iznos c={r.iznos} nula /></tr>)}
          {o.automobil && <tr><td>{o.automobil.kilometara} km privatnim automobilom po {ispisi(Math.round(i.ukupnoKilometri / o.automobil.kilometara))}</td><Iznos c={i.ukupnoKilometri} /></tr>}
          {o.troskovi.map((y, j) => <tr key={`t${j}`}><td>{TROSKOVI_PUTA[y.vrsta]}, {y.opis}{y.platio === "tvrtka" && `, platila tvrtka ${ispisi(y.iznos)}`}</td><Iznos c={y.platio === "tvrtka" ? 0 : y.iznos} /></tr>)}</tbody>
          <tfoot><tr><td>Ukupno</td><Iznos c={i.trosak} nula /></tr>{o.predujam > 0 && <tr><td>Primljeni predujam</td><Iznos c={o.predujam} /></tr>}<tr><td>{i.zaIsplatu < 0 ? "Radnik vraća" : "Za isplatu radniku"}</td><Iznos c={Math.abs(i.zaIsplatu)} nula /></tr></tfoot></table>
        {o.izvjesce && <><h2 className="razmak-gore">Izvješće s puta</h2><p style={{ whiteSpace: "pre-wrap" }}>{o.izvjesce}</p></>}
        <p className="razmak-gore">{p`Prilozi: ${o.troskovi.length}`}</p>
        <div className="potpisi"><p>Radnik</p><p>Obračun odobrio</p></div></>}
    </article>
  );
}

export function PostavkePutnihNaloga({ x }: X) {
  const p = usePodaci<PostavkePutnih | null>(`${x.api}/putni/postavke`), put = `#/t/${x.tvrtka.id}/putni`;
  return (
    <>
      <div className="bar"><h1>{tr("Konta i iznosi za putne naloge")}</h1></div>
      <Ucitano p={p}>{(d) => <ObrazacPostavki x={x} staro={d} put={put} />}</Ucitano>
    </>
  );
}

function ObrazacPostavki({ x, staro, put }: X & { staro: PostavkePutnih | null; put: string }) {
  const s = useSlanje(), [k, promijeni] = useState<Partial<KontaPutnih>>(staro?.konta ?? uobicajena(x, ZADANA_PUTNIH)), v = staro ?? POCETNE, kljucevi = Object.keys(NAZIVI_KONTA_PUTNIH) as (keyof KontaPutnih)[];
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => { await posalji(`${x.api}/putni/postavke`, { konta: k, dnevnica: iznosPolja(f.dnevnica, tr("Dnevnicu")), kilometar: iznosPolja(f.kilometar, tr("Naknadu po kilometru")) }); vratiSeNa(put); }); }}>
      <OUobicajenima x={x} nova={!staro} />
      <div className="two">{kljucevi.map((id) => <Izbor obavezno key={id} naziv={tr(NAZIVI_KONTA_PUTNIH[id])} vrijednost={k[id] ?? ""} mogucnosti={uIzbor(x.konta)} promijeni={(y) => promijeni({ ...k, [id]: y })} />)}</div>
      <div className="cetiri"><Polje naziv={tr("Dnevnica u zemlji")} name="dnevnica" className="desno" inputMode="decimal" defaultValue={ispisi(v.dnevnica)} required /><Polje naziv={tr("Naknada po kilometru")} name="kilometar" className="desno" inputMode="decimal" defaultValue={ispisi(v.kilometar)} required /></div>
      <p className="mut">{tr("Neoporezivo je najviše 30,00 za dnevnicu u zemlji i 0,50 po kilometru. Inozemne dnevnice Aldo računa prema važećoj odluci.")}</p>
      <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Veza ikona="prekini" naziv={tr("Odustani")} href={put} /></div>
    </form>
  );
}
