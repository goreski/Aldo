import { useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import { type FinancijskiPlan, type Izvrsenje, jePrihod, type Oznaka, type PostavkeProracuna, pravilo, type RedIzvrsenja, type StavkaProracuna } from "../../src/proracun.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Godine, Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { ponudiKonta, Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, odgovara } from "./oblik.ts";
import { tr } from "./jezik.ts";
import { usePamti } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
const OVA = Number(danas().slice(0, 4));
const uIzbor = (o: Oznaka[]) => o.map((y) => ({ id: y.sifra, naziv: `${y.sifra} ${y.naziv}` }));

const POGLEDI = { konto: tr("Po kontu"), izvor: tr("Po izvoru"), aktivnost: tr("Po aktivnosti") };

export function IzvrsenjePlana({ x }: X) {
  const [godina, odaberi] = usePamti("godina", OVA), [pogled, prikazi] = usePamti<keyof typeof POGLEDI>("pogled", "konto"), put = `#/t/${x.tvrtka.id}`;
  const i = usePodaci<Izvrsenje>(`${x.api}/proracun/izvrsenje${upit({ godina })}`), o = usePodaci<PostavkeProracuna>(`${x.api}/proracun/postavke`);
  const poredak = useRedoslijed(([sifra, z]: [string | null, { plan: number; izvrseno: number }]) => ({ sifra, plan: z.plan, izvrseno: z.izvrseno, posto: z.plan ? z.izvrseno / z.plan : null, ostaje: z.plan - z.izvrseno }), "sifra");
  const naziv = (k: string | null) => {
    if (k === null) return tr("Neraspoređeno");
    if (pogled !== "konto") return `${k} ${o.podaci?.[pogled === "izvor" ? "izvori" : "aktivnosti"].find((y) => y.sifra === k)?.naziv ?? ""}`;
    const ispod = x.konta.filter((y) => y.broj.startsWith(k));
    return `${k} ${ispod.find((y) => y.broj === k)?.naziv ?? (ispod.length === 1 ? ispod[0]!.naziv : "")}`;
  };
  const tablica = (naslov: string, svi: RedIzvrsenja[]) => {
    const zbroj = new Map<string | null, { plan: number; izvrseno: number }>();
    for (const r of svi) { const z = zbroj.get(r[pogled]) ?? { plan: 0, izvrseno: 0 }; zbroj.set(r[pogled], { plan: z.plan + r.plan, izvrseno: z.izvrseno + r.izvrseno }); }
    const ukupno = [...zbroj.values()].reduce((a, z) => ({ plan: a.plan + z.plan, izvrseno: a.izvrseno + z.izvrseno }), { plan: 0, izvrseno: 0 }), posto = (z: typeof ukupno) => (z.plan ? `${ispisi(Math.round((z.izvrseno * 1000) / z.plan), 1)} %` : "");
    return zbroj.size > 0 && (
      <><h2 className="razmak-gore">{naslov}</h2>
        <table className="stack"><thead><tr><Stupac r={poredak} po="sifra">{pogled === "konto" ? tr("Konto") : pogled === "izvor" ? tr("Izvor") : tr("Aktivnost")}</Stupac><Stupac r={poredak} po="plan" n>{tr("Plan")}</Stupac><Stupac r={poredak} po="izvrseno" n>{tr("Izvršeno")}</Stupac><Stupac r={poredak} po="posto" n>{tr("Izvršeno, %")}</Stupac><Stupac r={poredak} po="ostaje" n>{tr("Ostaje")}</Stupac></tr></thead>
          <tbody>{poredak.slozi([...zbroj].sort(([a], [b]) => (a ?? "~").localeCompare(b ?? "~"))).map(([k, z]) => <tr key={k}><td data-l="">{pogled === "konto" && k ? <a href={`${put}/raspored/${godina}:${k}`}>{naziv(k)}</a> : naziv(k)}</td><Iznos oznaka={tr("Plan")} c={z.plan} nula /><Iznos oznaka={tr("Izvršeno")} c={z.izvrseno} nula /><td className="n" data-l={tr("Izvršeno, %")}>{posto(z)}</td><Iznos oznaka={tr("Ostaje")} c={z.plan - z.izvrseno} nula /></tr>)}</tbody>
          <tfoot><tr><td data-l="">{tr("Ukupno")}</td><Iznos oznaka={tr("Plan")} c={ukupno.plan} nula /><Iznos oznaka={tr("Izvršeno")} c={ukupno.izvrseno} nula /><td className="n" data-l={tr("Izvršeno, %")}>{posto(ukupno)}</td><Iznos oznaka={tr("Ostaje")} c={ukupno.plan - ukupno.izvrseno} nula /></tr></tfoot></table></>);
  };
  return (
    <>
      <div className="bar"><h1>{tr("Izvršenje plana")}<span className="samo-ispis"> {tr`za ${godina}.`}</span></h1><Ispis x={x} /></div>
      <div className="raz bez-ispisa"><Godine prvi={x.stanje.prviDatum} godina={godina} odaberi={odaberi} /><div className="seg">{Object.entries(POGLEDI).map(([k, n]) => <button key={k} type="button" aria-pressed={k === pogled} onClick={() => prikazi(k as typeof pogled)}>{n}</button>)}</div></div>
      <Ucitano p={i}>{(d) => (
        <>
          {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((y) => <li key={y}>{tr(y)}</li>)}{d.nerasporedeno > 0 && <li><a href={`${put}/raspored/${godina}`}>{tr("Rasporedi stavke")}</a></li>}{!d.plan && <li><a href={`${put}/plan`}>{tr("Upiši plan")}</a></li>}</ul>}
          <div className="brojke">{([["poslovanje", "poslovanje"], ["nefinancijska", tr("nefinancijska imovina")], ["financijska", tr("financijska imovina")], ["ukupno", d.rezultat.ukupno < 0 ? tr("ukupni manjak") : tr("ukupni višak")]] as const).map(([k, n]) => <div key={k}><strong>{ispisi(d.rezultat[k])}</strong>{n}</div>)}</div>
          {d.plan && <p className="mut">{d.plan}</p>}
          {!d.redovi.length && <p className="mut">{tr`Za ${godina}. nema plana ni knjiženja na razredima od 3 do 8.`}</p>}
          {tablica(tr("Prihodi i primici"), d.redovi.filter((r) => jePrihod(r.konto)))}
          {tablica(tr("Rashodi i izdaci"), d.redovi.filter((r) => !jePrihod(r.konto)))}
        </>)}</Ucitano>
    </>
  );
}

const predznak = (y: StavkaProracuna) => (jePrihod(y.konto) ? -1 : 1);

interface DioUnosa { izvor: string; aktivnost: string; iznos: string }

export function Raspored({ x, dio }: X & { dio: string | undefined }) {
  const [g, konto] = (dio ?? "").split(":"), godina = Number(g) || OVA, s = useSlanje(), [poruka, javi] = useState("");
  const p = usePodaci<StavkaProracuna[]>(`${x.api}/proracun/stavke${upit({ godina, ...(konto ? { konto } : {}) })}`), o = usePodaci<PostavkeProracuna>(`${x.api}/proracun/postavke`);
  const [unos, upisi] = useState<Record<string, DioUnosa[]>>({}), z = x.stanje.zakljucenoDo, smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}`;
  const gotovo = () => { upisi({}); p.osvjezi(); };
  return (
    <>
      <div className="bar"><h1>{konto ? tr`Raspored na kontu ${konto}` : tr("Raspored")}</h1>{smije && !konto && !!o.podaci?.pravila.length && <button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { const { rasporedeno } = await posalji<{ rasporedeno: number }>(`${x.api}/proracun/raspored/pravila`, { godina }); javi(tr`Raspoređeno po pravilima: ${rasporedeno}.`); gotovo(); })}>{tr("Rasporedi po pravilima")}</button>}</div>
      <div className="raz"><Godine prvi={x.stanje.prviDatum} godina={godina} odaberi={(n) => { location.hash = `${put}/raspored/${n}${konto ? `:${konto}` : ""}`; }} />{konto && <a href={`${put}/raspored/${godina}`}>{tr("Prikaži neraspoređeno")}</a>}</div>
      {poruka && <p role="status" className="dobro">{poruka}</p>}
      <Ucitano p={o}>{(ozn) => !ozn.izvori.length || !ozn.aktivnosti.length ? <p>{tr("Prvo upišite")} <a href={`${put}/oznake`}>{tr("izvore i aktivnosti")}</a>.</p> : <Ucitano p={p}>{(sve) => {
        const kljuc = (y: StavkaProracuna) => `${y.temeljnicaId}/${y.rb}`, zakljucana = (y: StavkaProracuna) => !smije || y.storno || (z !== null && y.datum <= z);
        const dijelovi = (y: StavkaProracuna): DioUnosa[] => {
          const r = y.dijelovi ? undefined : pravilo(ozn.pravila, y.konto);
          return unos[kljuc(y)] ?? y.dijelovi?.map((d) => ({ ...d, iznos: ispisi(predznak(y) * d.iznos) })) ?? [{ izvor: r?.izvor ?? "", aktivnost: r?.aktivnost ?? "", iznos: ispisi(predznak(y) * y.iznos) }];
        };
        const potpuna = (y: StavkaProracuna) => dijelovi(y).every((d) => d.izvor && d.aktivnost), spremne = sve.filter((y) => !zakljucana(y) && potpuna(y) && (!y.potvrdeno || unos[kljuc(y)]));
        const spremi = () => s.salji(async () => {
          await posalji(`${x.api}/proracun/raspored`, { stavke: spremne.map((y) => ({ temeljnicaId: y.temeljnicaId, rb: y.rb, dijelovi: dijelovi(y).map((d) => { const iznos = procitaj(d.iznos); if (iznos === null) throw new Error(tr`Iznos na temeljnici ${y.temeljnica} upišite kao 1.234,56.`); return { izvor: d.izvor, aktivnost: d.aktivnost, iznos: predznak(y) * iznos }; }) })) });
          javi(tr`Spremljeno: ${spremne.length}.`);
          gotovo();
        });
        return !sve.length ? <p className="mut">{konto ? tr("Nema knjiženja.") : tr`Sve stavke za ${godina}. imaju izvor i aktivnost.`}</p> : (
          <>
            {sve.length === 500 && <p className="mut razmak">{tr("Prikazano je prvih 500 stavki.")}</p>}
            <table className="stack unos raspored"><thead><tr><th>{tr("Knjiženje")}</th><th className="n">{tr("Iznos")}</th><th>{tr("Izvor")}</th><th>{tr("Aktivnost")}</th>{smije && <th />}</tr></thead>
              <tbody>{sve.map((y) => {
                const dd = dijelovi(y), mijenjaj = (n: DioUnosa[]) => upisi({ ...unos, [kljuc(y)]: n }), polje = (i: number, d: Partial<DioUnosa>) => mijenjaj(dd.map((a, j) => (j === i ? { ...a, ...d } : a)));
                const izravnano = (n: DioUnosa[]) => n.map((a, j) => (j ? a : { ...a, iznos: ispisi(predznak(y) * y.iznos - n.slice(1).reduce((b, c) => b + (procitaj(c.iznos) ?? 0), 0)) }));
                return dd.map((d, i) => (
                  <tr key={`${kljuc(y)}/${i}`}>
                    <td data-l={tr("Knjiženje")}>{i === 0 ? <>{y.opis}<small>{datum(y.datum)} {tr`Temeljnica ${y.temeljnica}, konto`} {y.konto}{y.partner && `, ${y.partner}`}</small>{y.predlozio && !y.potvrdeno && <small className="istaknuto">{tr("Predložio korisnik")} {y.predlozio}</small>}</> : <span className="mut">{tr("Dio istog knjiženja")}</span>}</td>
                    <td className="n" data-l={tr("Iznos")}>{i === 0 || zakljucana(y) ? d.iznos : <input inputMode="decimal" className="desno" aria-label={tr("Iznos dijela")} aria-invalid={procitaj(d.iznos) === null} value={d.iznos} onChange={(e) => mijenjaj(izravnano(dd.map((a, j) => (j === i ? { ...a, iznos: e.target.value } : a))))} />}</td>
                    {zakljucana(y) ? <><td data-l={tr("Izvor")}>{d.izvor}</td><td data-l={tr("Aktivnost")}>{d.aktivnost}</td>{smije && <td />}</> : <>
                      <td data-l={tr("Izvor")}><Izbor skriNaziv naziv={tr`Izvor za ${y.opis}`} mogucnosti={uIzbor(ozn.izvori)} vrijednost={d.izvor} promijeni={(izvor) => polje(i, { izvor })} /></td>
                      <td data-l={tr("Aktivnost")}><Izbor skriNaziv naziv={tr`Aktivnost za ${y.opis}`} mogucnosti={uIzbor(ozn.aktivnosti)} vrijednost={d.aktivnost} promijeni={(aktivnost) => polje(i, { aktivnost })} /></td>
                      <td className="n" data-l="">{i === 0 ? <Radnja ikona="nova" naziv={tr("Podijeli na još jedan dio")} onClick={() => mijenjaj([...dd, { izvor: "", aktivnost: "", iznos: "0,00" }])} /> : <Radnja ikona="prekini" naziv={tr("Ukloni dio")} onClick={() => mijenjaj(izravnano(dd.filter((_, j) => j !== i)))} />}</td></>}
                  </tr>));
              })}</tbody></table>
            <Greska>{s.greska}</Greska>
            {smije && <div className="traka act"><button type="button" className="go" disabled={!spremne.length || s.zauzet} onClick={spremi}>{tr("Potvrdi")} {spremne.length || ""}</button><span className="mut">{tr("Potvrđuju se stavke koje imaju izvor i aktivnost.")}</span></div>}
          </>);
      }}</Ucitano>}</Ucitano>
    </>
  );
}

export function Plan({ x }: X) {
  const [godina, promijeni] = usePamti("godina", OVA), p = usePodaci<FinancijskiPlan[]>(`${x.api}/proracun/planovi${upit({ godina })}`), o = usePodaci<PostavkeProracuna>(`${x.api}/proracun/postavke`);
  const [uredi, otvori] = useState(false), [prikazan, prikazi] = useState<string | null>(null), s = useSlanje(), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}`;
  const odaberi = (g: number) => { otvori(false); prikazi(null); promijeni(g); };
  return (
    <>
      <div className="bar"><h1>{tr("Financijski plan")}<span className="samo-ispis"> {tr`za ${godina}.`}</span></h1><div className="act bez-ispisa"><Ispis x={x} />{smije && !uredi && !!o.podaci?.izvori.length && <Radnja ikona="nova" className="go nova" naziv={p.podaci?.some((f) => f.verzija) ? tr("Nova izmjena") : tr("Novi plan")} onClick={() => otvori(true)} />}</div></div>
      <div className="raz bez-ispisa"><Godine prvi={x.stanje.prviDatum} godina={godina} odaberi={odaberi} iduca={1} /></div>
      <Greska>{s.greska}</Greska>
      <Ucitano p={o}>{(ozn) => !ozn.izvori.length || !ozn.aktivnosti.length ? <p>{tr("Prvo upišite")} <a href={`${put}/oznake`}>{tr("izvore i aktivnosti")}</a>.</p> : <Ucitano p={p}>{(planovi) => {
        const vrijedi = planovi.find((f) => f.verzija), f = planovi.find((y) => y.id === prikazan) ?? planovi[0];
        const usporedba = f && planovi.find((y) => y.verzija !== null && y.id !== f.id && (f.verzija === null || y.verzija! < f.verzija)), prije = (r: FinancijskiPlan["redovi"][number]) => usporedba?.redovi.find((y) => y.izvor === r.izvor && y.aktivnost === r.aktivnost && y.konto === r.konto)?.iznos ?? 0;
        if (uredi) return <PlanObrazac x={x} godina={godina} oznake={ozn} od={vrijedi} gotovo={(id) => { otvori(false); prikazi(id); p.osvjezi(); }} zatvori={() => otvori(false)} />;
        if (!f) return <p className="mut">{tr`Za ${godina}. još nema plana.`}</p>;
        const redovi = [...f.redovi].sort((a, b) => a.konto.localeCompare(b.konto)), zbroj = (prihod: boolean) => f.redovi.filter((r) => jePrihod(r.konto) === prihod).reduce((a, r) => a + r.iznos, 0);
        return (
          <>
            {planovi.length > 1 && <div className="siroko razmak bez-ispisa"><Izbor naziv={tr("Verzija")} mogucnosti={planovi.map((y) => ({ id: y.id, naziv: `${y.naziv}${y.verzija === null ? tr(", prijedlog") : y === vrijedi ? tr(", važeći") : ""}` }))} vrijednost={f.id} promijeni={prikazi} /></div>}
            {f.verzija === null && <div className="pitanje razmak bar"><span>{tr`Prijedlog. Upisao korisnik ${f.predlozio}.`}</span>{smije && <div className="act"><button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/proracun/planovi/${f.id}/donesi`); p.osvjezi(); })}>{tr("Označi kao donesen")}</button><Radnja ikona="prekini" naziv={tr("Obriši prijedlog")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/proracun/planovi/${f.id}/obrisi`); prikazi(null); p.osvjezi(); })} /></div>}</div>}
            <h2>{f.naziv}</h2>
            <div className="brojke razmak-gore"><div><strong>{ispisi(zbroj(true))}</strong>{tr("prihodi i primici")}</div><div><strong>{ispisi(zbroj(false))}</strong>{tr("rashodi i izdaci")}</div><div><strong>{ispisi(zbroj(true) - zbroj(false))}</strong>{tr("razlika")}</div></div>
            <table className="stack"><thead><tr><th>{tr("Konto")}</th><th>{tr("Izvor")}</th><th>{tr("Aktivnost")}</th>{usporedba && <th className="n">{tr("Prije")}</th>}<th className="n">{tr("Plan")}</th></tr></thead>
              <tbody>{redovi.map((r) => <tr key={`${r.izvor}/${r.aktivnost}/${r.konto}`}><td data-l={tr("Konto")}>{r.konto}</td><td data-l={tr("Izvor")}>{r.izvor}</td><td data-l={tr("Aktivnost")}>{r.aktivnost}</td>{usporedba && <Iznos oznaka={tr("Prije")} c={prije(r)} nula />}<Iznos oznaka={tr("Plan")} c={r.iznos} nula /></tr>)}</tbody></table>
          </>);
      }}</Ucitano>}</Ucitano>
    </>
  );
}

interface RedUnosa { izvor: string; aktivnost: string; konto: string; iznos: string }
const prazan = (): RedUnosa => ({ izvor: "", aktivnost: "", konto: "", iznos: "" });

function PlanObrazac({ x, godina, oznake, od, gotovo, zatvori }: X & { godina: number; oznake: PostavkeProracuna; od: FinancijskiPlan | undefined; gotovo: (id: string) => void; zatvori: () => void }) {
  const konta = ponudiKonta(x.konta.filter((k) => /^[3-8]/.test(k.broj)));
  const [naziv, upisi] = useState(od ? tr`${od.verzija}. izmjena plana ${godina}.` : tr`Financijski plan ${godina}.`), [redovi, postavi] = useState<RedUnosa[]>(() => [...(od?.redovi ?? []).map((r) => ({ ...r, iznos: ispisi(r.iznos) })), prazan()]), s = useSlanje();
  const promijeni = (i: number, d: Partial<RedUnosa>) => { const n = redovi.map((r, j) => (j === i ? { ...r, ...d } : r)); postavi(n.at(-1)!.konto || n.at(-1)!.iznos || n.at(-1)!.izvor ? [...n, prazan()] : n); };
  const puni = redovi.filter((r) => r.konto || r.iznos || r.izvor || r.aktivnost), zbroj = (prihod: boolean) => puni.filter((r) => /^[3-8]/.test(r.konto) && jePrihod(r.konto) === prihod).reduce((a, r) => a + (procitaj(r.iznos) ?? 0), 0);
  const potreban = (r: RedUnosa, i: number) => puni.includes(r) || (!puni.length && !i);
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      s.salji(async () => {
        const { id } = await posalji<{ id: string }>(`${x.api}/proracun/planovi`, { godina, naziv, redovi: puni.map((r, i) => {
          const iznos = procitaj(r.iznos);
          if (!r.konto || !r.izvor || !r.aktivnost || !r.iznos.trim() || iznos === null) throw new Error(tr`${i + 1}. red nije potpun.`);
          return { ...r, iznos };
        }) });
        gotovo(id);
      });
    }}>
      <div className="siroko razmak"><Polje naziv={tr("Naziv")} value={naziv} maxLength={200} onChange={(e) => upisi(e.target.value)} required /></div>
      <table className="stack unos raspored"><thead><tr><th>{tr("Konto")}</th><th>{tr("Izvor")}</th><th>{tr("Aktivnost")}</th><th className="n">{tr("Iznos")}</th><th /></tr></thead>
        <tbody>{redovi.map((r, i) => (
          <tr key={i}><td data-l={tr("Konto")}><Upis required={potreban(r, i)} skriNaziv naziv={tr`Konto u ${i + 1}. redu`} ponuda={konta} inputMode="numeric" pattern="[3-8]\d{0,7}" title={tr("Konto razreda 3 do 8, na primjer 322")} placeholder="322" value={r.konto} onChange={(e) => promijeni(i, { konto: e.target.value })} /></td>
            <td data-l={tr("Izvor")}><Izbor obavezno={potreban(r, i)} skriNaziv naziv={tr`Izvor u ${i + 1}. redu`} mogucnosti={uIzbor(oznake.izvori)} vrijednost={r.izvor} promijeni={(izvor) => promijeni(i, { izvor })} /></td>
            <td data-l={tr("Aktivnost")}><Izbor obavezno={potreban(r, i)} skriNaziv naziv={tr`Aktivnost u ${i + 1}. redu`} mogucnosti={uIzbor(oznake.aktivnosti)} vrijednost={r.aktivnost} promijeni={(aktivnost) => promijeni(i, { aktivnost })} /></td>
            <td className="n" data-l={tr("Iznos")}><input inputMode="decimal" className="desno" required={potreban(r, i)} aria-label={tr`Iznos u ${i + 1}. redu`} aria-invalid={procitaj(r.iznos) === null} value={r.iznos} onChange={(e) => promijeni(i, { iznos: e.target.value })} /></td>
            <td className="n" data-l="">{i < redovi.length - 1 && <Radnja ikona="prekini" naziv={tr("Ukloni red")} onClick={() => postavi(redovi.filter((_, j) => j !== i))} />}</td></tr>))}</tbody></table>
      <p className="mut razmak-gore">{tr`Prihodi i primici ${ispisi(zbroj(true))}, rashodi i izdaci ${ispisi(zbroj(false))}.`}</p>
      <Greska>{s.greska}</Greska>
      <div className="act razmak-gore"><button className="go" disabled={s.zauzet}>{tr("Spremi prijedlog")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
    </form>
  );
}

export function OznakeProracuna({ x }: X) {
  const p = usePodaci<PostavkeProracuna>(`${x.api}/proracun/postavke`);
  return <><div className="bar"><h1>{tr("Izvori i aktivnosti")}</h1></div><Ucitano p={p}>{(o) => <OznakeObrazac x={x} o={o} />}</Ucitano></>;
}

function OznakeObrazac({ x, o }: X & { o: PostavkeProracuna }) {
  const s = useSlanje(), [spremljeno, zapamti] = useState(false), [u, postavi] = useState(o), smije = x.tvrtka.razina === "knjizi", konta = ponudiKonta(x.konta.filter((k) => /^[3-8]/.test(k.broj)));
  const mijenjaj = (d: Partial<PostavkeProracuna>) => { zapamti(false); postavi({ ...u, ...d }); };
  const popis = (k: "izvori" | "aktivnosti", naslov: string, dodaj: string) => (
    <section className="stackv"><h2>{naslov}</h2>
      {u[k].length > 0 && <ul className="redovi oznake">{u[k].map((r, i) => <li key={i}>
        <input aria-label={tr("Šifra")} placeholder={tr("Šifra")} value={r.sifra} maxLength={30} required onChange={(e) => mijenjaj({ [k]: u[k].map((y, j) => (j === i ? { ...y, sifra: e.target.value } : y)) })} />
        <input aria-label={tr("Naziv")} placeholder={tr("Naziv")} value={r.naziv} maxLength={300} required onChange={(e) => mijenjaj({ [k]: u[k].map((y, j) => (j === i ? { ...y, naziv: e.target.value } : y)) })} />
        <Radnja ikona="prekini" naziv={tr("Ukloni")} onClick={() => mijenjaj({ [k]: u[k].filter((_, j) => j !== i) })} /></li>)}</ul>}
      <Radnja ikona="nova" className="blago" naziv={dodaj} onClick={() => mijenjaj({ [k]: [...u[k], { sifra: "", naziv: "" }] })} /></section>);
  return (
    <form onSubmit={(e) => { e.preventDefault(); s.salji(async () => { await posalji(`${x.api}/proracun/postavke`, u); zapamti(true); }); }}>
      <fieldset disabled={!smije}>
        <div className="two">{popis("izvori", tr("Izvori financiranja"), tr("Dodaj izvor"))}{popis("aktivnosti", tr("Aktivnosti i projekti"), tr("Dodaj aktivnost"))}</div>
        <section className="stackv razmak-gore"><h2>{tr("Pravila rasporeda")}</h2>
          <p className="mut">{tr("Stavke na kontima s ovim početkom dobivaju zadani izvor i aktivnost. Ako odgovara više pravila, vrijedi ono s duljim početkom.")}</p>
          {u.pravila.length > 0 && <table className="stack unos raspored"><thead><tr><th>{tr("Konto počinje s")}</th><th>{tr("Izvor")}</th><th>{tr("Aktivnost")}</th><th /></tr></thead>
            <tbody>{u.pravila.map((r, i) => { const red = (d: Partial<typeof r>) => mijenjaj({ pravila: u.pravila.map((y, j) => (j === i ? { ...y, ...d } : y)) }); return (
              <tr key={i}><td data-l={tr("Konto počinje s")}><Upis skriNaziv naziv={tr("Početak konta")} ponuda={konta} inputMode="numeric" pattern="[3-8]\d{0,7}" title={tr("Konto razreda 3 do 8")} value={r.konto} required onChange={(e) => red({ konto: e.target.value })} /></td>
                <td data-l={tr("Izvor")}><Izbor obavezno skriNaziv naziv={tr`Izvor za ${r.konto || tr("novo pravilo")}`} mogucnosti={uIzbor(u.izvori)} vrijednost={r.izvor} promijeni={(izvor) => red({ izvor })} /></td>
                <td data-l={tr("Aktivnost")}><Izbor obavezno skriNaziv naziv={tr`Aktivnost za ${r.konto || tr("novo pravilo")}`} mogucnosti={uIzbor(u.aktivnosti)} vrijednost={r.aktivnost} promijeni={(aktivnost) => red({ aktivnost })} /></td>
                <td className="n" data-l=""><Radnja ikona="prekini" naziv={tr("Ukloni pravilo")} onClick={() => mijenjaj({ pravila: u.pravila.filter((_, j) => j !== i) })} /></td></tr>); })}</tbody></table>}
          <Radnja ikona="nova" className="blago" naziv={tr("Dodaj pravilo")} onClick={() => mijenjaj({ pravila: [...u.pravila, { konto: "", izvor: "", aktivnost: "" }] })} /></section>
        <Greska>{s.greska}</Greska>
        <div className="act razmak-gore"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button>{spremljeno && <span role="status" className="dobro">{tr("Spremljeno")}</span>}</div>
      </fieldset>
    </form>
  );
}
