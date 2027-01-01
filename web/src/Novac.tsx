import { Fragment, useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Dio, Nalog, PregledIzvoda, RedBlagajne, RedIzvoda, StavkaIzvoda } from "../../src/izvodi.ts";
import type { Centi, OtvorenaStavka, Partner } from "../../src/knjige.ts";
import type { Postavke } from "../../src/racuni.ts";
import { ZADANA_TVRTKE } from "../../src/zadanaKonta.ts";
import { posalji, posaljiDatoteku, upit, usePodaci, useSlanje } from "./api.ts";
import { Izvornik } from "./Dokumenti.tsx";
import { Greska, Iznos, Naslov, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { type Kontekst, Razdoblja, sutra, uIzbor, uobicajena } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, kada } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { mnozina, tr } from "./jezik.ts";
import { usePamti, vratiSeNa, zamijeni } from "./povratak.ts";
import { poDatumu, Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
const stavki = (n: number) => mnozina(n, "stavka", "stavke", "stavki");
const razdobljeIzvoda = (i: { od: string; do: string }) => (i.od === i.do ? datum(i.do) : tr`${datum(i.od)} do ${datum(i.do)}`);

interface RedDijela { sto: string; partnerId: string; iznos: string }
const racunId = (o: { konto: string; partnerId?: string; veza?: string }) => JSON.stringify([o.konto, o.partnerId, o.veza]);
const praznoDijela = (iznos = ""): RedDijela => ({ sto: "", partnerId: "", iznos });
const uRed = (d: Dio, smjer: number): RedDijela => ({ sto: d.veza ? racunId(d) : d.konto, partnerId: d.partnerId ?? "", iznos: ispisi(smjer * d.iznos) });
const uDio = (r: RedDijela, smjer: number): Dio => {
  const iznos = smjer * (procitaj(r.iznos, 2, true) ?? 0);
  if (!r.sto.startsWith("[")) return { konto: r.sto, partnerId: r.partnerId || undefined, iznos };
  const [konto, partnerId, veza] = JSON.parse(r.sto) as [string, string, string];
  return { konto, partnerId, veza, iznos };
};
const zbrojRedova = (r: RedDijela[]) => r.reduce((a, y) => a + (procitaj(y.iznos, 2, true) ?? 0), 0);
const ispravno = (r: RedDijela[]) => r.every((y) => y.sto && procitaj(y.iznos, 2, true));

function Dijelovi({ x, smjer, redovi, promijeni, ukupno, otvorene, partneri }: X & {
  smjer: number; redovi: RedDijela[]; promijeni: (r: RedDijela[]) => void; ukupno?: Centi; otvorene: OtvorenaStavka[]; partneri: Partner[];
}) {
  const racuni = [...otvorene].sort((a, b) => Number(Math.sign(b.saldo) === smjer) - Number(Math.sign(a.saldo) === smjer));
  const mogucnosti = [...racuni.map((o) => ({ id: racunId(o), naziv: tr`Račun ${o.veza}, ${o.partner}, ${ispisi(smjer * o.saldo)}` })), ...uIzbor(x.konta)];
  for (const r of redovi) if (r.sto && !mogucnosti.some((m) => m.id === r.sto)) mogucnosti.unshift({ id: r.sto, naziv: tr`Račun ${JSON.parse(r.sto)[2]}` });
  const red = (i: number, d: Partial<RedDijela>) => promijeni(redovi.map((r, j) => (i === j ? { ...r, ...d } : r)));
  const odaberi = (i: number, sto: string) => {
    const o = otvorene.find((y) => racunId(y) === sto), otvoreno = o ? smjer * o.saldo : 0, ostalo = ukupno === undefined ? Infinity : ukupno - zbrojRedova(redovi.filter((_, j) => j !== i));
    red(i, { sto, partnerId: "", ...(otvoreno > 0 && ostalo > 0 ? { iznos: ispisi(Math.min(otvoreno, ostalo)) } : {}) });
  };
  const ostalo = ukupno === undefined ? 0 : ukupno - zbrojRedova(redovi);
  return (
    <>
      {redovi.map((r, i) => (
        <fieldset key={i} className="stavka">
          <legend className="skriveno">{i + 1}{tr(". dio")}</legend>
          <div className="dio">
            <Izbor obavezno naziv={tr("Račun ili konto")} vrijednost={r.sto} mogucnosti={mogucnosti} promijeni={(sto) => odaberi(i, sto)} />
            {r.sto && !r.sto.startsWith("[") && <Izbor naziv={tr("Partner")} prazno={tr("Nije potreban")} vrijednost={r.partnerId} mogucnosti={[{ id: "", naziv: tr("Nije potreban") }, ...partneri.map((p) => ({ id: p.id, naziv: p.naziv, opis: p.oib }))]} promijeni={(partnerId) => red(i, { partnerId })} />}
            <Polje naziv={tr("Iznos")} className="desno" inputMode="decimal" value={r.iznos} required aria-invalid={procitaj(r.iznos, 2, true) === null} onChange={(e) => red(i, { iznos: e.target.value })} />
            {redovi.length > 1 && <Radnja ikona="prekini" naziv={tr("Ukloni dio")} className="dolje krajnji" onClick={() => promijeni(redovi.filter((_, j) => j !== i))} />}
          </div>
        </fieldset>))}
      <div className="act"><Radnja ikona="nova" naziv={tr("Podijeli na još jedan račun ili konto")} onClick={() => promijeni([...redovi, praznoDijela(ostalo ? ispisi(ostalo) : "")])} />
        {ostalo !== 0 && <span className="istaknuto">{ostalo > 0 ? tr`Nije raspoređeno ${ispisi(ostalo)}` : tr`Raspoređeno je ${ispisi(-ostalo)} previše`}</span>}</div>
    </>
  );
}

interface IshodUcitavanja { dodani: { id: string; broj: string; vecProknjizeno: number }[]; vecPostoji: number; trebaKonto: string[] }

export function Izvodi({ x }: X) {
  const p = usePodaci<RedIzvoda[]>(`${x.api}/izvodi`), s = useSlanje(), [nad, postavi] = useState(false), [ceka, cekaj] = useState<{ dokumenti: string[]; iban: string } | null>(null), postavke = usePodaci<Postavke | null>(`${x.api}/postavke`), [odabran, odaberi] = useState(""), [poruka, javi] = useState("");
  const poredak = useRedoslijed((i: RedIzvoda) => ({ izvod: i.broj, datum: i.do, racun: i.iban, zavrsno: i.zavrsno }), "-datum");
  const konto = odabran || (p.podaci?.length === 0 ? postavke.podaci?.konta.banka ?? uobicajena(x, ZADANA_TVRTKE).banka ?? "" : "");
  const ucitaj = async (dokumenti: string[], prvi?: string) => {
    let dodano = 0, postoji = 0, uKnjigama = 0, k = prvi;
    for (const [i, dokumentId] of dokumenti.entries()) {
      const r = await posalji<IshodUcitavanja>(`${x.api}/izvodi/ucitaj`, { dokumentId, konto: k });
      k = undefined;
      dodano += r.dodani.length;
      postoji += r.vecPostoji;
      uKnjigama += r.dodani.reduce((a, d) => a + d.vecProknjizeno, 0);
      p.osvjezi();
      if (r.trebaKonto[0]) { cekaj({ dokumenti: dokumenti.slice(i), iban: r.trebaKonto[0] }); return; }
    }
    cekaj(null);
    odaberi("");
    javi([dodano && tr`Dodano: ${mnozina(dodano, "izvod", "izvoda", "izvoda")}.`, postoji && tr`Već u Aldu: ${postoji}.`, uKnjigama && tr`Već u knjigama: ${stavki(uKnjigama)}.`].filter(Boolean).join(" "));
  };
  const dodaj = (d: FileList | null) => {
    const datoteke = [...(d ?? [])];
    if (datoteke.length) s.salji(async () => {
      javi("");
      const dokumenti = [];
      for (const f of datoteke) dokumenti.push((await posaljiDatoteku<{ dokumentId: string }>(`${x.api}/dokumenti`, f)).dokumentId);
      await ucitaj(dokumenti);
    });
  };
  return (
    <>
      <h1 className="razmak">{tr("Izvodi")}</h1>
      {ceka ? (
        <form className="obrazac" onSubmit={(e) => { e.preventDefault(); s.salji(() => ucitaj(ceka.dokumenti, konto)); }}>
          <p>{tr`Račun ${ceka.iban} prvi se put pojavljuje. Na kojem se kontu vodi?`}</p>
          <Izbor obavezno naziv={tr("Konto računa u banci")} vrijednost={konto} mogucnosti={uIzbor(x.konta)} promijeni={odaberi} />
          <div className="act"><button className="go" disabled={s.zauzet}>{tr("Učitaj izvod")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => cekaj(null)} /></div>
        </form>
      ) : x.tvrtka.razina !== "cita" && (
        <div className={nad ? "pusti nad" : "pusti"} onDragOver={(e) => { e.preventDefault(); postavi(true); }} onDragLeave={() => postavi(false)} onDrop={(e) => { e.preventDefault(); postavi(false); dodaj(e.dataTransfer.files); }}>
          <label>{s.zauzet ? tr("Učitavam") : tr("Povucite ovamo XML izvode iz internetskog bankarstva (camt.053) ili ih odaberite. Izvod u PDF-u dajte Claudeu.")}<br />
            <input type="file" accept=".xml" multiple disabled={s.zauzet} onChange={(e) => { dodaj(e.target.files); e.target.value = ""; }} /></label>
        </div>)}
      <Greska>{s.greska}</Greska>
      {poruka && <p role="status" className="dobro">{poruka}</p>}
      <Ucitano p={p}>{(d) => !d.length ? <p className="mut">{tr("Još nema izvoda.")}</p> : (
        <table className="stack">
          <thead><tr><Stupac r={poredak} po="izvod">{tr("Izvod")}</Stupac><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="racun">{tr("Račun")}</Stupac><th>{tr("Stanje")}</th><Stupac r={poredak} po="zavrsno" n>{tr("Završno stanje")}</Stupac></tr></thead>
          <tbody>{poredak.slozi(d).map((i) => (
            <tr key={i.id}><td data-l={tr("Izvod")}><a href={`#/t/${x.tvrtka.id}/izvodi/${i.id}`}>{i.broj}</a><small>{stavki(i.stavaka)}</small></td><td data-l={tr("Datum")}>{razdobljeIzvoda(i)}</td><td data-l={tr("Račun")}>{i.iban}<small>{tr("Konto")} {i.konto}</small></td>
              <td data-l={tr("Stanje")}>{i.proknjizeno ? tr("Proknjižen") : i.gotov ? tr("Već u knjigama") : i.bezKonta + i.zaProvjeru ? <span className="istaknuto">{stavki(i.bezKonta + i.zaProvjeru)} {tr("za provjeru")}</span> : tr("Spreman za knjiženje")}</td><Iznos oznaka={tr("Završno")} c={i.zavrsno} nula /></tr>))}</tbody>
        </table>)}</Ucitano>
    </>
  );
}

const nerijesena = (s: StavkaIzvoda) => !s.raspored || s.raspored.provjeri;

export function EkranIzvoda({ x, id }: X & { id: string }) {
  const put = `${x.api}/izvodi/${id}`, p = usePodaci<PregledIzvoda>(put), partneri = usePodaci<Partner[]>(`${x.api}/partneri`), s = useSlanje();
  const [samoNerijesene, filtriraj] = usePamti("samo", false), [otvorena, otvori] = useState<number | null>(null), [pita, upitaj] = useState<"obrisi" | "ponisti" | null>(null);
  const smije = x.tvrtka.razina === "knjizi", osvjezi = () => { p.osvjezi(); x.osvjezi(); };
  const naziv = new Map(x.konta.map((k) => [k.broj, k.naziv])), partner = new Map((partneri.podaci ?? []).map((y) => [y.id, y.naziv]));
  return <Ucitano p={p}>{(i) => {
    const nerijeseno = i.bezKonta + i.zaProvjeru, promet = (smjer: number) => i.stavke.reduce((a, y) => a + (Math.sign(y.iznos) === smjer ? y.iznos : 0), 0), uredi = smije && !i.proknjizeno;
    const vidljive = i.stavke.filter((y) => !samoNerijesene || nerijesena(y) || y.rb === otvorena), zakljuceno = x.stanje.zakljucenoDo !== null && i.od <= x.stanje.zakljucenoDo;
    return (
      <>
        <div className="bar"><h1>{tr("Izvod")} {i.broj}</h1><div className="act bez-ispisa">
          <span className="mut">{i.proknjizeno ? tr("Proknjižen") : i.gotov ? tr("Već u knjigama") : tr("Nije proknjižen")}</span>
          {uredi && i.bezKonta > 0 && <Radnja ikona="osvjezi" naziv={tr("Ponovno predloži stavke bez konta")} onClick={() => s.salji(async () => { await posalji(`${put}/predlozi`); p.osvjezi(); })} />}
          {uredi && <Radnja ikona="prekini" naziv={tr("Obriši izvod")} onClick={() => upitaj("obrisi")} />}
          {smije && i.proknjizeno && <Radnja ikona="storno" naziv={tr("Poništi knjiženje")} onClick={() => upitaj("ponisti")} />}<Ispis x={x} /></div></div>
        <p className="mut razmak">{razdobljeIzvoda(i)}, {i.iban}{tr(", konto")} {i.konto}{i.dokumentId && <>, <Izvornik x={x} id={i.dokumentId} naziv={tr("izvorna datoteka")} /></>}</p>
        {pita === "obrisi" && <div className="dobro act"><span>{tr("Izvod i njegov raspored bit će obrisani. Može se učitati ponovno.")}</span>
          <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${put}/obrisi`); vratiSeNa(`/t/${x.tvrtka.id}/izvodi`); })}>{tr("Obriši")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => upitaj(null)} /></div>}
        {pita === "ponisti" && (
          <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => { await posalji(`${put}/ponisti`, { razlog: f.razlog, datum: f.datum || undefined }); upitaj(null); osvjezi(); }); }}>
            <p>{tr("Temeljnice ovog izvoda bit će stornirane, a izvod se vraća na uređivanje.")}</p>
            <Polje naziv={tr("Razlog")} name="razlog" maxLength={300} autoFocus required />
            {zakljuceno && <Polje naziv={tr("Datum storna, jer je razdoblje zaključeno")} name="datum" type="date" min={sutra(x.stanje.zakljucenoDo!)} defaultValue={danas()} required />}
            <div className="act"><button className="go" disabled={s.zauzet}>{tr("Poništi knjiženje")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => upitaj(null)} /></div>
          </form>)}
        <div className="brojke"><div><strong>{ispisi(i.pocetno)}</strong>{tr("početno stanje")}</div><div><strong>{ispisi(promet(1))}</strong>{tr("priljevi")}</div><div><strong>{ispisi(-promet(-1))}</strong>{tr("odljevi")}</div><div><strong>{ispisi(i.zavrsno)}</strong>{tr("završno stanje")}</div></div>
        {i.upozorenja.length > 0 && <ul className="pitanje upozorenja">{i.upozorenja.map((u) => <li key={u}>{tr(u)}</li>)}</ul>}
        {uredi && i.prepoznato.length > 0 && <div className="pitanje act bez-ispisa"><span>{tr`Već u knjigama: ${stavki(i.prepoznato.length)}. Označite ih, da se ne proknjiže dvaput.`}</span>
          <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${put}/predlozi`); osvjezi(); })}>{tr("Označi kao proknjiženo")}</button></div>}
        {nerijeseno > 0 && <div className="raz bez-ispisa"><div className="seg"><button type="button" aria-pressed={!samoNerijesene} onClick={() => filtriraj(false)}>{tr("Sve stavke")}</button><button type="button" aria-pressed={samoNerijesene} onClick={() => filtriraj(true)}>{tr`Za provjeru (${nerijeseno})`}</button></div></div>}
        <table className="stack izvod">
          <thead><tr><th>{tr("Datum")}</th><th>{tr("Stavka")}</th><th>{tr("Knjiži se na")}</th><th className="n">{tr("Iznos")}</th>{uredi && <th><span className="skriveno">{tr("Radnje")}</span></th>}</tr></thead>
          <tbody>{vidljive.map((y) => (
            <Fragment key={y.rb}>
              <tr><td data-l={tr("Datum")}>{datum(y.datum)}</td>
                <td data-l={tr("Stavka")}>{y.partner ?? y.opis ?? tr("Bez opisa")}{y.partner && y.opis && <small>{y.opis}</small>}{y.poziv && <small>{tr("Poziv na broj")} {y.poziv}</small>}</td>
                <td data-l={tr("Knjiži se na")}>{!y.raspored ? <span className="istaknuto">{tr("Nema konta")}</span> : <>
                  {y.raspored.temeljnica && <div>{tr("Već u knjigama")}<small><a href={`#/t/${x.tvrtka.id}/temeljnice/${y.raspored.temeljnica.id}`}>{tr`Temeljnica ${y.raspored.temeljnica.oznaka}`}</a></small></div>}
                  {y.raspored.dijelovi.map((d, n) => <div key={n}>{d.konto} {naziv.get(d.konto)}{y.raspored!.dijelovi.length > 1 && `, ${ispisi(d.iznos)}`}{(d.veza || d.partnerId) && <small>{[d.partnerId && partner.get(d.partnerId), d.veza && tr`račun ${d.veza}`].filter(Boolean).join(", ")}</small>}</div>)}
                  {!i.proknjizeno && y.raspored.razlog && <small className={y.raspored.provjeri ? "istaknuto" : undefined}>{y.raspored.izvor === "agent" && "Claude: "}{tr(y.raspored.razlog)}</small>}
                  {y.raspored.provjeri && !y.raspored.razlog && <small className="istaknuto">{tr("Treba provjeriti")}</small>}</>}</td>
                <Iznos oznaka={tr("Iznos")} c={y.iznos} />
                {uredi && <td className="radnje-retka">
                  {y.raspored?.provjeri && <Radnja ikona="potvrdi" naziv={tr("U redu je")} className="uzrub" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${put}/raspored`, { stavke: [{ rb: y.rb, dijelovi: y.raspored!.dijelovi, temeljnicaId: y.raspored!.temeljnica?.id }] }); p.osvjezi(); })} />}
                  <Radnja ikona="postavke" naziv={tr("Promijeni")} className="uzrub" aria-expanded={otvorena === y.rb} onClick={() => otvori(otvorena === y.rb ? null : y.rb)} /></td>}</tr>
              {uredi && otvorena === y.rb && <tr className="detalj"><td colSpan={5}><UrediStavku x={x} put={put} naDan={i.do} s={y} partneri={partneri.podaci ?? []} zatvori={() => otvori(null)} gotovo={() => { otvori(null); p.osvjezi(); }} /></td></tr>}
            </Fragment>))}</tbody>
        </table>
        {!vidljive.length && <p className="mut">{i.stavke.length ? tr("Sve stavke su riješene.") : tr("Izvod nema prometa, pa se ništa ne knjiži.")}</p>}
        <Greska>{s.greska}</Greska>
        {i.proknjizeno && <p className="mut razmak-gore">{tr`Knjižio korisnik ${i.proknjizio}, ${kada(i.proknjizeno)}.`} {i.temeljnice.length > 0 && <>{i.temeljnice.length === 1 ? tr("Temeljnica") : tr("Temeljnice")} {i.temeljnice.map((t) => t.oznaka).join(", ")}.</>}</p>}
        {uredi && !i.gotov && otvorena === null && i.stavke.length > 0 && <div className="traka act bez-ispisa"><button type="button" className="go" disabled={s.zauzet || i.bezKonta > 0 || i.prepoznato.length > 0} onClick={() => s.salji(async () => { await posalji(`${put}/proknjizi`); osvjezi(); })}>{i.vecProknjizeno === i.stavaka ? tr("Potvrdi") : tr("Proknjiži izvod")}</button>
          <span className="mut">{i.bezKonta > 0 ? tr`Bez konta: ${stavki(i.bezKonta)}.` : i.zaProvjeru > 0 ? tr`Za provjeru: ${stavki(i.zaProvjeru)}. Knjiženjem ih potvrđujete.` : i.vecProknjizeno > 0 ? tr`Već u knjigama: ${stavki(i.vecProknjizeno)}. Ne knjiže se ponovno.` : tr("Sve stavke su raspoređene.")}</span></div>}
      </>
    );
  }}</Ucitano>;
}

function UrediStavku({ x, put, naDan, s: st, partneri, zatvori, gotovo }: X & { put: string; naDan: string; s: StavkaIzvoda; partneri: Partner[]; zatvori: () => void; gotovo: () => void }) {
  const smjer = Math.sign(st.iznos), ukupno = Math.abs(st.iznos), s = useSlanje(), o = usePodaci<OtvorenaStavka[]>(`${x.api}/otvorene-stavke${upit({ naDan })}`);
  const [redovi, promijeni] = useState<RedDijela[]>(st.raspored?.dijelovi.length ? st.raspored.dijelovi.map((d) => uRed(d, smjer)) : [praznoDijela(ispisi(ukupno))]);
  return (
    <form className="stackv" onSubmit={(e) => { e.preventDefault(); s.salji(async () => { if (!ispravno(redovi) || zbrojRedova(redovi) !== ukupno) throw new Error(tr`Rasporedite cijeli iznos, ${ispisi(ukupno)}.`); await posalji(`${put}/raspored`, { stavke: [{ rb: st.rb, dijelovi: redovi.map((r) => uDio(r, smjer)) }] }); gotovo(); }); }}>
      <Dijelovi x={x} smjer={smjer} redovi={redovi} promijeni={promijeni} ukupno={ukupno} otvorene={o.podaci ?? []} partneri={partneri} />
      <Greska>{s.greska ?? o.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
    </form>
  );
}

const NALOZI = { uplatnica: { naziv: "Uplatnica", smjer: 1, osoba: "Uplatio" }, isplatnica: { naziv: "Isplatnica", smjer: -1, osoba: "Isplaćeno" } } as const;
type VrstaNaloga = keyof typeof NALOZI;
const brojNaloga = (n: Nalog) => `${n.broj}/${n.datum.slice(0, 4)}`;

export function Blagajna({ x }: X) {
  const postavke = usePodaci<Postavke | null>(`${x.api}/postavke`), ima = !!postavke.podaci?.konta.blagajna, put = `#/t/${x.tvrtka.id}/blagajna`;
  const p = usePodaci<{ pocetni: Centi; zavrsni: Centi; redovi: RedBlagajne[]; upozorenja: string[] }>(ima ? `${x.api}/blagajna${upit({ ...x.razdoblje })}` : null), poredak = useRedoslijed(poDatumu, "datum");
  return (
    <>
      <div className="bar"><h1>{tr("Blagajna")}</h1><div className="act bez-ispisa">
        {ima && x.tvrtka.razina === "knjizi" && <><Veza ikona="ulazni" className="blago" naziv={tr("Nova uplatnica")} href={`${put}/uplatnica`} /><Veza ikona="isplata" className="blago" naziv={tr("Nova isplatnica")} href={`${put}/isplatnica`} /></>}<Ispis x={x} /></div></div>
      <Ucitano p={postavke}>{() => !ima ? <p className="mut">{tr("Blagajna još nema konto. Odaberite ga u")} <a href={`#/klijenti/${x.tvrtka.id}`}>{tr("podacima tvrtke")}</a>.</p> : (
        <>
          <Razdoblja x={x} />
          <Ucitano p={p}>{(d) => (
            <>
              <div className="brojke"><div><strong>{ispisi(d.pocetni)}</strong>{tr("početno stanje")}</div><div><strong>{ispisi(d.redovi.reduce((a, r) => a + r.uplata, 0))}</strong>{tr("uplate")}</div><div><strong>{ispisi(d.redovi.reduce((a, r) => a + r.isplata, 0))}</strong>{tr("isplate")}</div><div><strong>{ispisi(d.zavrsni)}</strong>{tr("završno stanje")}</div></div>
              {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((u) => <li key={u}>{tr(u)}</li>)}</ul>}
              {!d.redovi.length ? <p className="mut">{tr("U ovom razdoblju nema prometa.")}</p> : (
                <table className="stack">
                  <thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><th>{tr("Isprava")}</th><th>{tr("Opis")}</th><th className="n">{tr("Uplata")}</th><th className="n">{tr("Isplata")}</th><th className="n">{tr("Stanje")}</th></tr></thead>
                  <tbody>{poredak.slozi(d.redovi).map((r) => (
                    <tr key={r.temeljnica}><td data-l={tr("Datum")}>{datum(r.datum)}</td><td data-l={tr("Isprava")}>{r.nalog ? <a href={`${put}/${r.nalog.id}`}>{tr(NALOZI[r.nalog.vrsta].naziv)} {brojNaloga(r.nalog)}</a> : tr`Temeljnica ${r.temeljnica}`}{r.nalog?.storniran && <small>{tr("Stornirano")}</small>}</td>
                      <td data-l={tr("Opis")}>{r.nalog ? <>{r.nalog.svrha}<small>{r.nalog.osoba}</small></> : r.opis}</td><Iznos oznaka={tr("Uplata")} c={r.uplata} /><Iznos oznaka={tr("Isplata")} c={r.isplata} /><Iznos oznaka={tr("Stanje")} c={r.saldo} nula /></tr>))}</tbody>
                </table>)}
            </>)}</Ucitano>
        </>)}</Ucitano>
    </>
  );
}

export function NoviNalog({ x, vrsta }: X & { vrsta: VrstaNaloga }) {
  const v = NALOZI[vrsta], s = useSlanje(), [redovi, promijeni] = useState([praznoDijela()]), put = `/t/${x.tvrtka.id}/blagajna`;
  const o = usePodaci<OtvorenaStavka[]>(`${x.api}/otvorene-stavke${upit({ naDan: danas() })}`), partneri = usePodaci<Partner[]>(`${x.api}/partneri`), ukupno = zbrojRedova(redovi);
  return (
    <>
      <h1 className="razmak">{tr("Nova")} {v.naziv.toLowerCase()}</h1>
      <form className="stackv" onSubmit={(e) => {
        const f = polja(e);
        s.salji(async () => {
          if (!ispravno(redovi) || ukupno <= 0) throw new Error(tr("Iznos upišite kao 1.234,56."));
          const n = await posalji<{ id: string }>(`${x.api}/nalozi`, { vrsta, datum: f.datum, osoba: f.osoba, svrha: f.svrha, dijelovi: redovi.map((r) => uDio(r, v.smjer)) });
          x.osvjezi();
          zamijeni(`${put}/${n.id}`);
        });
      }}>
        <div className="cetiri"><Polje naziv={tr("Datum")} name="datum" type="date" min={x.stanje.zakljucenoDo ? sutra(x.stanje.zakljucenoDo) : undefined} defaultValue={danas()} required /><Upis naziv={v.osoba} izvor={`${x.api}/prijedlozi/osoba-naloga`} name="osoba" placeholder={tr("Ime osobe ili tvrtke")} maxLength={200} autoFocus required /></div>
        <Upis naziv={tr("Svrha")} izvor={`${x.api}/prijedlozi/svrha-naloga`} name="svrha" maxLength={300} required />
        <Dijelovi x={x} smjer={v.smjer} redovi={redovi} promijeni={promijeni} otvorene={o.podaci ?? []} partneri={partneri.podaci ?? []} />
        <Greska>{s.greska ?? o.greska ?? partneri.greska}</Greska>
        <div className="act"><button className="go" disabled={s.zauzet}>{tr("Izdaj i proknjiži")}{ukupno > 0 && ` ${ispisi(ukupno)}`}</button><Veza ikona="prekini" naziv={tr("Odustani")} href={`#${put}`} /></div>
      </form>
    </>
  );
}

export function EkranNaloga({ x, id }: X & { id: string }) {
  const p = usePodaci<Nalog>(`${x.api}/nalozi/${id}`), postavke = usePodaci<Postavke | null>(`${x.api}/postavke`), s = useSlanje(), [storno, otvori] = useState(false);
  return <Ucitano p={p}>{(n) => {
    const v = NALOZI[n.vrsta], t = postavke.podaci, z = x.stanje.zakljucenoDo, zakljuceno = z !== null && n.datum <= z;
    return (
      <>
        <div className="bar"><h1><Naslov>{v.naziv}</Naslov> {brojNaloga(n)}</h1><div className="act bez-ispisa">{n.storniran && <span className="mut">{tr("Stornirano")}</span>}
          {x.tvrtka.razina === "knjizi" && !n.storniran && <Radnja ikona="storno" naziv={tr("Storniraj")} aria-expanded={storno} onClick={() => otvori(!storno)} />}<Ispis x={x} /></div></div>
        {storno && !n.storniran && (
          <form className="obrazac bez-ispisa" onSubmit={(e) => { const f = polja(e); s.salji(async () => { await posalji(`${x.api}/nalozi/${id}/storno`, f); p.osvjezi(); x.osvjezi(); }); }}>
            <div className="two"><Polje naziv={tr("Datum storna")} name="datum" type="date" min={zakljuceno ? sutra(z) : n.datum} defaultValue={zakljuceno ? danas() : n.datum} required /><Polje naziv={tr("Razlog")} name="razlog" maxLength={300} autoFocus required /></div>
            <Greska>{s.greska}</Greska>
            <div className="act"><button className="go" disabled={s.zauzet}>{tr("Proknjiži storno")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} /></div>
          </form>)}
        <div className="stackv isprava">
          {t && <div><p>{t.naziv}</p><p>{t.adresa}, {t.postanskiBroj} {t.mjesto}</p><p>OIB: {t.oib}</p></div>}
          <div className="brojke"><div><strong>{ispisi(Math.abs(n.iznos))} EUR</strong>iznos</div><div><strong>{datum(n.datum)}</strong>datum</div></div>
          <ul className="redovi"><li><span className="mut">{v.osoba}</span><span>{n.osoba}</span></li><li><span className="mut">Svrha</span><span>{n.svrha}</span></li><li><span className="mut">Temeljnica</span><span>{n.temeljnica}</span></li></ul>
          <div className="potpisi"><p>Blagajnik</p><p>{n.vrsta === "uplatnica" ? ("Uplatitelj") : ("Primatelj")}</p></div>
        </div>
      </>
    );
  }}</Ucitano>;
}
