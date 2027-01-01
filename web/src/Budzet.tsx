import { useState } from "react";
import { type IzvodBudzeta, type Kategorija, pomakniMjesec, type PostavkeBudzeta, type PraviloBudzeta, type PregledBudzeta, type RacunBudzeta, type RedBudzeta, type StavkaBudzeta, VRSTE_KATEGORIJA, type VrstaKategorije } from "../../src/budzet.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Centi } from "../../src/knjige.ts";
import type { IshodDatoteke } from "../../src/uvoz/osobni.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Izvornik } from "./Dokumenti.tsx";
import { Greska, Iznos, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { kalendar, mnozina, tr } from "./jezik.ts";
import { danas, datum, nazivMjeseca, odgovara } from "./oblik.ts";
import { usePamti } from "./povratak.ts";
import { polja } from "./Prijava.tsx";
import { spremiDatoteke } from "./Prilozi.tsx";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
type Racun = RacunBudzeta & { stanje: { iznos: Centi; datum: string } | null; zadnjiPromet: string | null };
type Pregled = PregledBudzeta & { racuni: Racun[]; kategorije: Kategorija[] };
const BEZ = "bez", MJESEC = /^\d{4}-\d{2}$/;
const uIzbor = (k: Kategorija[]) => k.map((y) => ({ id: y.id, naziv: tr(y.naziv), opis: tr(VRSTE_KATEGORIJA[y.vrsta]) }));

export function MjesecniPregled({ x, mjesec }: X & { mjesec?: string }) {
  const p = usePodaci<Pregled>(`${x.api}/budzet${mjesec ? upit({ mjesec }) : ""}`), put = `#/t/${x.tvrtka.id}`;
  const tablica = (naslov: string, redovi: RedBudzeta[], m: string, plan: boolean) => redovi.length > 0 && (
    <table className="stack razmak">
      <thead><tr><th>{naslov}</th><th className="n">{tr("Iznos")}</th>{plan && <><th className="n">{tr("Plan")}</th><th className="n">{tr("Ostaje do plana")}</th></>}<th className="n">{tr("Prosjek prije")}</th></tr></thead>
      <tbody>{redovi.map((r) => (
        <tr key={r.id ?? BEZ}><td data-l={naslov}><a href={`${put}/promet/${m}:${r.id ?? BEZ}`} className={r.id ? undefined : "istaknuto"}>{tr(r.naziv)}</a></td><Iznos oznaka={tr("Iznos")} c={r.iznos} nula />
          {plan && <><Iznos oznaka={tr("Plan")} c={r.plan ?? 0} nula={r.plan !== null} /><td className="n" data-l={tr("Ostaje do plana")}>{r.plan !== null && <span className={r.iznos > r.plan ? "istaknuto" : undefined}>{ispisi(r.plan - r.iznos)}</span>}</td></>}
          <Iznos oznaka={tr("Prosjek prije")} c={r.prosjek ?? 0} /></tr>))}</tbody>
    </table>);
  return (
    <>
      <div className="bar"><h1>{tr("Mjesečni pregled")}</h1><div className="act bez-ispisa"><Ispis x={x} /><Veza ikona="postavke" naziv={tr("Kategorije i plan")} href={`${put}/budzet/kategorije`} /></div></div>
      <Ucitano p={p}>{(d) => !d.racuni.length ? <p className="mut">{tr("Još nema prometa.")} {x.tvrtka.razina !== "cita" && <a href={`${put}/promet`}>{tr("Učitajte prvi izvod")}</a>}</p> : (
        <>
          <div className="uredu razmak"><Veza ikona="prije" naziv={tr("Prethodni mjesec")} className="bez-ispisa" href={`${put}/budzet/${pomakniMjesec(d.mjesec, -1)}`} /><h2>{nazivMjeseca(d.mjesec)}</h2><Veza ikona="poslije" naziv={tr("Sljedeći mjesec")} className="bez-ispisa" href={`${put}/budzet/${pomakniMjesec(d.mjesec, 1)}`} /></div>
          <div className="brojke"><div><strong>{ispisi(d.primljeno)}</strong>{tr("primljeno")}</div><div><strong>{ispisi(d.potroseno)}</strong>{tr("potrošeno")}</div><div><strong>{ispisi(d.ustedeno)}</strong>{d.ustedeno < 0 ? tr("više potrošeno nego primljeno") : tr("ušteđeno")}</div>{d.planirano !== null && <div><strong>{ispisi(d.planirano)}</strong>{tr("planirani troškovi")}</div>}</div>
          {!d.redovi.some((r) => r.koliko) && <p className="mut razmak">{tr("U ovom mjesecu nema prometa.")}</p>}
          {tablica(tr("Troškovi"), d.redovi.filter((r) => r.vrsta === "trosak").sort((a, b) => b.iznos - a.iznos), d.mjesec, true)}
          {tablica(tr("Prihodi"), d.redovi.filter((r) => r.vrsta === "prihod"), d.mjesec, false)}
          {d.redovi.filter((r) => r.vrsta === "prijenos" && r.koliko > 0).map((r) => <p key={r.id} className="mut razmak"><a href={`${put}/promet/${d.mjesec}:${r.id}`}>{tr(r.naziv)}</a>: {ispisi(r.iznos)}. {tr("Ne ulazi u prihode ni troškove.")}</p>)}
          <h2>{tr("Računi")}</h2>
          <table className="stack razmak"><thead><tr><th>{tr("Račun")}</th><th>{tr("Promet do")}</th><th className="n">{tr("Stanje")}</th></tr></thead>
            <tbody>{d.racuni.map((r) => <tr key={r.id}><td data-l={tr("Račun")}>{tr(r.naziv)}{r.iban && <small>{r.iban}</small>}</td><td data-l={tr("Promet do")}>{r.zadnjiPromet && datum(r.zadnjiPromet)}</td>{r.stanje ? <Iznos oznaka={tr("Stanje")} c={r.stanje.iznos} nula /> : <td className="n mut" data-l={tr("Stanje")}>{tr("Nije poznato")}</td>}</tr>)}</tbody></table>
          {d.mjeseci.length > 1 && <><h2>{tr("Kroz godinu")}</h2>
            <table className="stack"><thead><tr><th>{tr("Mjesec")}</th><th className="n">{tr("Primljeno")}</th><th className="n">{tr("Potrošeno")}</th><th className="n">{tr("Ušteđeno")}</th></tr></thead>
              <tbody>{[...d.mjeseci].reverse().map((m) => <tr key={m.mjesec}><td data-l={tr("Mjesec")}><a href={`${put}/budzet/${m.mjesec}`}>{nazivMjeseca(m.mjesec)}</a></td><Iznos oznaka={tr("Primljeno")} c={m.primljeno} nula /><Iznos oznaka={tr("Potrošeno")} c={m.potroseno} nula /><Iznos oznaka={tr("Ušteđeno")} c={m.ustedeno} nula /></tr>)}</tbody></table></>}
        </>)}</Ucitano>
    </>
  );
}

export function PrihodiTroskovi({ x, dio }: X & { dio?: string }) {
  const [izPuta, kategorijaIzPuta] = (dio ?? "").split(":"), sve = usePodaci<StavkaBudzeta[]>(`${x.api}/budzet/stavke${upit({ od: "1900-01-01", do: "9999-12-31" })}`), pregled = usePodaci<Pregled>(`${x.api}/budzet`), izvodi = usePodaci<IzvodBudzeta[]>(`${x.api}/budzet/izvodi`);
  const [odabran, prijedi] = usePamti<string | null>("mjesec", MJESEC.test(izPuta ?? "") ? izPuta! : null), [kategorija, filtriraj] = usePamti("kategorija", kategorijaIzPuta ?? ""), [trazi, postavi] = usePamti("trazi", ""), [dodaje, dodaj] = useState(false), s = useSlanje();
  const smije = x.tvrtka.razina === "knjizi", unosi = x.tvrtka.razina !== "cita", put = `#/t/${x.tvrtka.id}`;
  const osvjezi = () => { sve.osvjezi(); pregled.osvjezi(); izvodi.osvjezi(); };
  const poredak = useRedoslijed((y: StavkaBudzeta) => ({ datum: y.datum, iznos: y.iznos }), "-datum");
  const rasporedi = (id: string, k: string) => s.salji(async () => { await posalji(`${x.api}/budzet/raspored`, { stavke: [{ id, kategorija: k || null }] }); osvjezi(); });
  return (
    <>
      <div className="bar"><h1>{tr("Prihodi i troškovi")}</h1><div className="act bez-ispisa">
        <input className="trazi" type="search" placeholder={tr("Traži u cijelom prometu")} aria-label={tr("Traži stavku")} value={trazi} onChange={(e) => postavi(e.target.value)} /><Ispis x={x} /><Veza ikona="postavke" naziv={tr("Kategorije i plan")} href={`${put}/budzet/kategorije`} />
        {smije && <Radnja ikona="nova" className="go nova" naziv={tr("Dodaj bez izvoda")} aria-expanded={dodaje} onClick={() => dodaj(!dodaje)} />}</div></div>
      <Ucitano p={pregled}>{(o) => (
        <>
          {dodaje && <NovaStavka x={x} kategorije={o.kategorije} racuni={o.racuni} gotovo={() => { dodaj(false); osvjezi(); }} zatvori={() => dodaj(false)} />}
          {unosi && <UcitajIzvode x={x} racuni={o.racuni} gotovo={(m) => { osvjezi(); if (m) { prijedi(m); filtriraj(""); postavi(""); } }} />}
          <Greska>{s.greska}</Greska>
          <Ucitano p={sve}>{(d) => {
            if (!d.length) return <p className="mut">{tr("Još nema prometa.")}</p>;
            const mjesec = odabran ?? d[0]!.datum.slice(0, 7), bez = d.filter((y) => !y.kategorija), naziv = new Map(o.racuni.map((r) => [r.id, r.naziv]));
            const svi = !!trazi.trim() || (kategorija === BEZ && !odabran), v = d.filter((y) => (svi || y.datum.startsWith(mjesec)) && (!kategorija || (kategorija === BEZ ? !y.kategorija : y.kategorija === kategorija)) && odgovara(`${y.partner ?? ""} ${y.opis ?? ""}`, trazi));
            return (
              <>
                <div className="raz bez-ispisa">
                  {svi ? <h2>{tr("Svi mjeseci")}</h2> : <div className="uredu"><Radnja ikona="prije" naziv={tr("Prethodni mjesec")} onClick={() => prijedi(pomakniMjesec(mjesec, -1))} /><h2>{nazivMjeseca(mjesec)}</h2><Radnja ikona="poslije" naziv={tr("Sljedeći mjesec")} onClick={() => prijedi(pomakniMjesec(mjesec, 1))} /></div>}
                  <Izbor naziv={tr("Kategorija")} vrijednost={kategorija} promijeni={filtriraj} mogucnosti={[{ id: "", naziv: tr("Sve") }, { id: BEZ, naziv: tr("Bez kategorije"), opis: bez.length ? stavki(bez.length) : null }, ...uIzbor(o.kategorije)]} />
                </div>
                <p className="samo-ispis">{svi ? tr("Svi mjeseci") : nazivMjeseca(mjesec)}</p>
                {unosi && bez.length > 0 && kategorija !== BEZ && <p className="pitanje razmak">{tr`Bez kategorije: ${stavki(bez.length)}.`} {tr("Kad jednu rasporedite, Aldo isto napravi sa svima takvima.")} <a href={`${put}/promet/sve:${BEZ}`}>{tr("Pokaži ih")}</a></p>}
                {!v.length ? <p className="mut">{tr("Nema takvih stavki.")}</p> : (
                  <table className="stack"><thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><th>{tr("Opis")}</th><th>{tr("Kategorija")}</th><Stupac r={poredak} po="iznos" n>{tr("Iznos")}</Stupac>{smije && <th />}</tr></thead>
                    <tbody>{poredak.slozi(v).slice(0, NAJVISE).map((y) => (
                      <tr key={y.id}><td data-l={tr("Datum")}>{datum(y.datum)}</td><td data-l={tr("Opis")}>{y.partner ?? y.opis ?? tr("Bez opisa")}<small>{[y.partner && y.opis, tr(naziv.get(y.racunId) ?? "")].filter(Boolean).join(" · ")}</small></td>
                        <td data-l={tr("Kategorija")}>{unosi ? <Izbor skriNaziv naziv={tr`Kategorija za ${y.partner ?? y.opis ?? datum(y.datum)}`} prazno={tr("Odaberite")} vrijednost={y.kategorija ?? ""} promijeni={(k) => void rasporedi(y.id, k)} mogucnosti={uIzbor(o.kategorije)} /> : tr(o.kategorije.find((k) => k.id === y.kategorija)?.naziv ?? "")}</td>
                        <Iznos oznaka={tr("Iznos")} c={y.iznos} />{smije && <td className="n" data-l="">{!y.izvodId && <Radnja ikona="prekini" naziv={tr("Obriši")} className="uzrub" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/budzet/stavke/${y.id}/obrisi`); osvjezi(); })} />}</td>}</tr>))}</tbody></table>)}
                {v.length > NAJVISE && <p className="mut">{tr`Prikazano je prvih ${NAJVISE} stavki. Suzite traženje.`}</p>}
              </>);
          }}</Ucitano>
          {!!izvodi.podaci?.length && <details className="razmak-gore bez-ispisa"><summary>{tr("Učitani izvodi")}</summary><PopisIzvoda x={x} izvodi={izvodi.podaci} racuni={o.racuni} smije={smije} promjena={osvjezi} /></details>}
        </>)}</Ucitano>
    </>
  );
}
const NAJVISE = 500;
const stavki = (n: number) => mnozina(n, "stavka", "stavke", "stavki");

function UcitajIzvode({ x, racuni, gotovo }: X & { racuni: Racun[]; gotovo: (mjesec?: string) => void }) {
  const s = useSlanje(), [nad, postavi] = useState(false), [ceka, cekaj] = useState<string[] | null>(null), [poruka, javi] = useState(""), [racun, odaberi] = useState(""), [novi, upisi] = useState("");
  const ucitaj = async (dokumenti: string[], uz: { racunId?: string; noviRacun?: string } = {}) => {
    let dodano = 0, postoji = 0, mjesec: string | undefined;
    for (const [i, dokumentId] of dokumenti.entries()) {
      const r = await posalji<IshodDatoteke>(`${x.api}/budzet/izvodi/ucitaj`, { dokumentId, ...(i ? {} : uz) });
      dodano += r.dodano;
      postoji += r.vecPostoji;
      if (r.dodano) mjesec = r.mjesec;
      if (r.trebaRacun) { cekaj(dokumenti.slice(i)); odaberi(""); upisi(""); gotovo(mjesec); return; }
    }
    cekaj(null);
    gotovo(mjesec);
    javi([tr`Dodano: ${stavki(dodano)}.`, postoji && tr`Već u Aldu: ${postoji}.`].filter(Boolean).join(" "));
  };
  const dodaj = (d: FileList | null) => { const datoteke = [...(d ?? [])]; if (datoteke.length) void s.salji(async () => { javi(""); await ucitaj(await spremiDatoteke(x, datoteke)); }); };
  return (
    <div className="bez-ispisa">
      {ceka ? (
        <form className="obrazac" onSubmit={(e) => { e.preventDefault(); void s.salji(() => ucitaj(ceka, racun === NOVI || !racuni.length ? { noviRacun: novi } : { racunId: racun })); }}>
          <p>{tr("Na izvodu nema IBAN-a. Koji je to račun?")}</p>
          {racuni.length > 0 && <Izbor obavezno naziv={tr("Račun")} vrijednost={racun} promijeni={odaberi} mogucnosti={[...racuni.map((r) => ({ id: r.id, naziv: tr(r.naziv), opis: r.iban })), { id: NOVI, naziv: tr("Novi račun") }]} />}
          {(racun === NOVI || !racuni.length) && <Polje naziv={tr("Naziv računa")} value={novi} maxLength={100} placeholder="Revolut" onChange={(e) => upisi(e.target.value)} required />}
          <div className="act"><button className="go" disabled={s.zauzet}>{tr("Učitaj izvod")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => cekaj(null)} /></div>
        </form>
      ) : (
        <div className={nad ? "pusti nad" : "pusti"} onDragOver={(e) => { e.preventDefault(); postavi(true); }} onDragLeave={() => postavi(false)} onDrop={(e) => { e.preventDefault(); postavi(false); dodaj(e.dataTransfer.files); }}>
          <label>{s.zauzet ? tr("Učitavam") : tr("Povucite ovamo izvode iz banke (XML, CSV ili Excel) ili ih odaberite. Izvod u PDF-u dajte Claudeu.")}<br />
            <input type="file" accept=".xml,.csv,.xlsx,.txt" multiple disabled={s.zauzet} onChange={(e) => { dodaj(e.target.files); e.target.value = ""; }} /></label>
        </div>)}
      <Greska>{s.greska}</Greska>
      {poruka && <p role="status" className="dobro razmak">{poruka}</p>}
    </div>
  );
}
const NOVI = "novi";

function PopisIzvoda({ x, izvodi, racuni, smije, promjena }: X & { izvodi: IzvodBudzeta[]; racuni: Racun[]; smije: boolean; promjena: () => void }) {
  const s = useSlanje(), [brise, pitaj] = useState<string | null>(null), [mijenja, mijenjaj] = useState<string | null>(null);
  return (
    <>
      <Greska>{s.greska}</Greska>
      {racuni.map((r) => (
        <section key={r.id} className="razmak-gore">
          {mijenja === r.id ? (
            <form className="dio" onSubmit={(e) => { const f = polja(e); void s.salji(async () => { await posalji(`${x.api}/budzet/racuni/${r.id}`, { naziv: f.naziv }); mijenjaj(null); promjena(); }); }}>
              <Polje naziv={tr("Naziv računa")} name="naziv" defaultValue={tr(r.naziv)} maxLength={100} autoFocus required /><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => mijenjaj(null)} />
            </form>
          ) : <div className="uredu"><h3>{tr(r.naziv)}</h3>{smije && r.iban && <Radnja ikona="ispravi" naziv={tr("Promijeni naziv")} onClick={() => mijenjaj(r.id)} />}</div>}
          <ul className="redovi">{izvodi.filter((i) => i.racunId === r.id).map((i) => (
            <li key={i.id}><span>{tr`${datum(i.od)} do ${datum(i.do)}`}</span><span className="mut">{stavki(i.stavaka)}</span>{i.dokumentId && <Izvornik x={x} id={i.dokumentId} naziv={tr("Izvornik")} />}
              {smije && (brise === i.id ? <span className="uredu">{tr("Briše se i promet s njega.")} <button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/budzet/izvodi/${i.id}/obrisi`); pitaj(null); promjena(); })}>{tr("Obriši izvod")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => pitaj(null)} /></span>
                : <Radnja ikona="prekini" naziv={tr("Obriši izvod")} onClick={() => pitaj(i.id)} />)}</li>))}</ul>
        </section>))}
    </>
  );
}

function NovaStavka({ x, kategorije, racuni, gotovo, zatvori }: X & { kategorije: Kategorija[]; racuni: Racun[]; gotovo: () => void; zatvori: () => void }) {
  const s = useSlanje(), [prihod, smjer] = useState(false), [kategorija, odaberi] = useState(""), [racunId, racun] = useState("");
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e), iznos = procitaj(f.iznos ?? "", 2);
      void s.salji(async () => {
        if (!iznos) throw new Error(tr`${tr("Iznos")} upišite kao 1.234,56.`);
        await posalji(`${x.api}/budzet/stavke`, { datum: f.datum, opis: f.opis, iznos: prihod ? iznos : -iznos, kategorija: kategorija || undefined, racunId: racunId || undefined });
        gotovo();
      });
    }}>
      <div className="seg"><button type="button" aria-pressed={!prihod} onClick={() => smjer(false)}>{tr("Trošak")}</button><button type="button" aria-pressed={prihod} onClick={() => smjer(true)}>{tr("Prihod")}</button></div>
      <div className="cetiri"><Polje naziv={tr("Datum")} name="datum" type="date" defaultValue={danas()} max={danas()} required /><Polje naziv={tr("Iznos")} name="iznos" className="desno" inputMode="decimal" autoFocus required />
        <Izbor naziv={tr("Kategorija")} vrijednost={kategorija} promijeni={odaberi} prazno={tr("Prepoznaj iz opisa")} mogucnosti={uIzbor(kategorije)} />
        <Izbor naziv={tr("Račun")} vrijednost={racunId} promijeni={racun} mogucnosti={[{ id: "", naziv: tr("Gotovina") }, ...racuni.filter((r) => r.naziv !== "Gotovina").map((r) => ({ id: r.id, naziv: r.naziv, opis: r.iban }))]} /></div>
      <Polje naziv={tr("Opis")} name="opis" maxLength={500} required />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
    </form>
  );
}

export function KategorijeBudzeta({ x }: X) {
  const p = usePodaci<PostavkeBudzeta>(`${x.api}/budzet/postavke`);
  return <><div className="bar"><h1>{tr("Kategorije i plan")}</h1></div><Ucitano p={p}>{(d) => <ObrazacKategorija x={x} d={d} />}</Ucitano></>;
}

interface RedKategorije { id: string; naziv: string; vrsta: VrstaKategorije; plan: string }
function ObrazacKategorija({ x, d }: X & { d: PostavkeBudzeta }) {
  const [redovi, mijenjaj] = useState<RedKategorije[]>(() => d.kategorije.map((k) => ({ id: k.id, naziv: tr(k.naziv), vrsta: k.vrsta, plan: k.plan === undefined ? "" : ispisi(k.plan) }))), [pravila, uredi] = useState<PraviloBudzeta[]>(d.pravila);
  const s = useSlanje(), [spremljeno, zapamti] = useState(false), smije = x.tvrtka.razina === "knjizi";
  const red = (i: number, r: Partial<RedKategorije>) => { zapamti(false); mijenjaj(redovi.map((y, j) => (i === j ? { ...y, ...r } : y))); }, pravilo = (i: number, r: Partial<PraviloBudzeta>) => { zapamti(false); uredi(pravila.map((y, j) => (i === j ? { ...y, ...r } : y))); };
  const izvorni = (r: RedKategorije) => { const k = d.kategorije.find((y) => y.id === r.id); return k && tr(k.naziv) === r.naziv ? k.naziv : r.naziv; };
  const nova = () => { zapamti(false); mijenjaj([...redovi, { id: `k${Math.random().toString(36).slice(2, 9)}`, naziv: "", vrsta: "trosak", plan: "" }]); };
  return (
    <form className="obrazac" onSubmit={(e) => {
      e.preventDefault();
      void s.salji(async () => {
        await posalji(`${x.api}/budzet/postavke`, {
          kategorije: redovi.map((r) => { const plan = r.plan.trim() ? procitaj(r.plan, 2) : undefined; if (plan === null) throw new Error(tr`${tr("Plan")} upišite kao 1.234,56.`); return { id: r.id, naziv: izvorni(r), vrsta: r.vrsta, plan }; }), pravila,
        });
        zapamti(true);
      });
    }}>
      <fieldset disabled={!smije} className="stackv">
        <legend className="skriveno">{tr("Kategorije")}</legend>
        {redovi.map((r, i) => (
          <div key={r.id} className="dio">
            <div className="rastegni"><Polje naziv={tr("Kategorija")} value={r.naziv} maxLength={60} onChange={(e) => red(i, { naziv: e.target.value })} required /></div>
            <Izbor naziv={tr("Vrsta")} vrijednost={r.vrsta} promijeni={(v) => red(i, { vrsta: v as VrstaKategorije })} mogucnosti={Object.entries(VRSTE_KATEGORIJA).map(([id, n]) => ({ id, naziv: tr(n) }))} />
            <Polje naziv={tr("Mjesečni plan")} className="desno" inputMode="decimal" value={r.plan} disabled={r.vrsta === "prijenos"} onChange={(e) => red(i, { plan: e.target.value })} />
            <Radnja ikona="prekini" naziv={tr("Ukloni kategoriju")} className="dolje krajnji" onClick={() => { zapamti(false); mijenjaj(redovi.filter((_, j) => j !== i)); uredi(pravila.filter((y) => y.kategorija !== r.id)); }} />
          </div>))}
        <div><Radnja ikona="nova" naziv={tr("Dodaj kategoriju")} onClick={nova} /></div>
      </fieldset>
      <fieldset disabled={!smije} className="stackv">
        <legend><h2>{tr("Pravila")}</h2></legend>
        <p className="mut">{tr("Stavka u čijem nazivu ili opisu piše taj tekst ide u odabranu kategoriju. Vrijedi prvo pravilo koje odgovara.")}</p>
        {pravila.map((r, i) => (
          <div key={i} className="dio">
            <div className="rastegni"><Polje naziv={tr("Tekst")} value={r.tekst} maxLength={100} onChange={(e) => pravilo(i, { tekst: e.target.value })} required /></div>
            <Izbor obavezno naziv={tr("Kategorija")} vrijednost={r.kategorija} promijeni={(kategorija) => pravilo(i, { kategorija })} mogucnosti={redovi.filter((k) => k.naziv).map((k) => ({ id: k.id, naziv: k.naziv }))} />
            <Radnja ikona="prekini" naziv={tr("Ukloni pravilo")} className="dolje krajnji" onClick={() => { zapamti(false); uredi(pravila.filter((_, j) => j !== i)); }} />
          </div>))}
        <div><Radnja ikona="nova" naziv={tr("Dodaj pravilo")} onClick={() => { zapamti(false); uredi([...pravila, { tekst: "", kategorija: "" }]); }} /></div>
      </fieldset>
      <Greska>{s.greska}</Greska>{spremljeno && <p role="status" className="dobro">{tr("Spremljeno.")}</p>}
      {smije && <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button></div>}
    </form>
  );
}
