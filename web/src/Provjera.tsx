import { useState } from "react";
import type { NaProvjeri, RedRijesenog } from "../../src/dopune.ts";
import { ispisi } from "../../src/iznos.ts";
import type { OtvoreniPredujam, Racun, RedPaketa, StanjePaketa } from "../../src/knjige.ts";
import type { KontrolniSaldo, Pregled, Prijedlog, PrijedlogRacuna, SadrzajPaketa } from "../../src/paket.ts";
import { izracunajRacun, izracunajUlazni, type Postavke, VRSTE_PDV } from "../../src/racuni.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Ikona, Iznos, Radnja, Ucitano } from "./dijelovi.tsx";
import { IzmjenaPrijedloga, type Kontekst, Stavke } from "./Financijsko.tsx";
import { Izvornik } from "./Dokumenti.tsx";
import { PrilozeniDokumenti } from "./Prilozi.tsx";
import { datum, kada } from "./oblik.ts";
import { usePamti } from "./povratak.ts";
import { polja } from "./Prijava.tsx";
import { nazivPaketa, opisPaketa, poRedu, type Skupina, slozi, SKUPINE, TREBA } from "./Red.tsx";
import { dalje, otvoriRedom, uzmiPoruku } from "./slijed.ts";
import { tr } from "./jezik.ts";

const STANJE: Record<StanjePaketa, string> = { predan: tr("Čeka vas"), priprema: tr("Agent priprema"), odobren: tr("Odobreno"), odbacen: tr("Odbačeno") };

type Odbacivanje = (kljuc: string, posao: () => Promise<unknown>, koliko?: number) => React.ReactNode;
function useOdbacivanje(smije: boolean, gotovo: () => void): { gumb: Odbacivanje | null; greska?: string } {
  const [koji, odaberi] = useState<string | null>(null), s = useSlanje();
  const gumb: Odbacivanje = (kljuc, posao, koliko = 1) => (koji === kljuc
    ? <span className="odbacivanje" onKeyDown={(e) => { if (e.key === "Escape") odaberi(null); }}>
        <button type="button" className="lnk" disabled={s.zauzet} onClick={() => s.salji(async () => { try { await posao(); } finally { odaberi(null); gotovo(); } })}>{koliko > 1 ? tr`Potvrdi odbacivanje svega (${koliko})` : tr("Potvrdi odbacivanje")}</button>
        <Radnja ikona="storno" naziv={tr("Odustani")} autoFocus disabled={s.zauzet} onClick={() => odaberi(null)} /></span>
    : <Radnja ikona="prekini" naziv={tr("Odbaci prijedlog")} disabled={s.zauzet} onClick={() => odaberi(kljuc)} />);
  return { gumb: smije ? gumb : null, greska: s.greska };
}

export function Paketi({ x, promjena }: { x: Kontekst; promjena: () => void }) {
  const [prikaz, prikazi] = usePamti<"ceka" | "rijeseno">("prikaz", "ceka"), p = usePodaci<NaProvjeri>(`${x.api}/na-provjeri`), [poruka] = useState(uzmiPoruku), koliko = p.podaci && slozi(x, p.podaci).length;
  return (
    <>
      <div className="bar"><h1>{tr("Provjera")}</h1><Radnja ikona="osvjezi" naziv={tr("Osvježi")} onClick={() => { p.osvjezi(); promjena(); }} /></div>
      <div className="seg razmak">
        <button type="button" aria-pressed={prikaz === "ceka"} onClick={() => prikazi("ceka")}>{tr("Čeka vas")}{koliko ? ` (${koliko})` : ""}</button>
        <button type="button" aria-pressed={prikaz === "rijeseno"} onClick={() => prikazi("rijeseno")}>{tr("Riješeno")}</button>
      </div>
      {prikaz === "rijeseno" ? <Rijeseno x={x} /> : <Ucitano p={p}>{(n) => <Ceka x={x} n={n} poruka={poruka} promjena={() => { p.osvjezi(); promjena(); }} />}</Ucitano>}
    </>
  );
}

function Ceka({ x, n, poruka, promjena }: { x: Kontekst; n: NaProvjeri; poruka: string | null; promjena: () => void }) {
  const [odabrana, odaberi] = usePamti<Skupina | "">("skupina", ""), { gumb, greska } = useOdbacivanje(x.tvrtka.razina === "knjizi", promjena);
  const svi = slozi(x, n), priprema = n.paketi.filter((p) => p.stanje === "priprema"), ima = (Object.keys(SKUPINE) as Skupina[]).map((s) => [s, svi.filter((r) => r.skupina === s).length] as const).filter(([, k]) => k);
  const skupina = ima.some(([s]) => s === odabrana) ? odabrana : "", redovi = svi.filter((r) => !skupina || r.skupina === skupina);
  return (
    <>
      <Greska>{greska}</Greska>
      {poruka && <p role="status" className="dobro">{poruka}</p>}
      {!svi.length ? (
        <div className="prazno-stanje"><Ikona ime="provjera" /><h2>{tr("Ništa vas ne čeka")}</h2><p className="mut">{tr("Ovdje dolazi ono što agent pripremi. Ništa ne ulazi u knjige dok vi ne odobrite.")}</p></div>
      ) : <>
        {ima.length > 1 && <div className="seg vise razmak" role="group" aria-label={tr("Vrsta prijedloga")}>
          <button type="button" aria-pressed={!skupina} onClick={() => odaberi("")}>{tr("Sve")}</button>
          {ima.map(([s, k]) => <button key={s} type="button" aria-pressed={s === skupina} onClick={() => odaberi(s)}>{SKUPINE[s]} <span className="mut">{k}</span></button>)}
        </div>}
        <ul className="ceka" onKeyDown={poRedu}>{redovi.map((r) => (
          <li key={r.kljuc}>
            <a href={r.put} onClick={() => otvoriRedom(r, redovi, skupina)}>
              <Ikona ime={r.ikona} />
              <span className="sto"><strong>{r.naziv}</strong>{r.vazno && <span className="istaknuto">{r.vazno}</span>}<small>{[r.opis, r.tko, r.kada && kada(r.kada)].filter(Boolean).join(" · ")}</small></span>
              {r.iznos !== null && <span className="n">{ispisi(r.iznos)} EUR</span>}
              <span className={`treba ${r.treba}`}>{TREBA[r.treba]}</span>
            </a>
            {gumb?.(r.kljuc, r.odbaci, r.koliko)}
          </li>))}
        </ul>
      </>}
      {priprema.length > 0 && <details className="razmak-gore priprema"><summary className="mut">{tr`Agent još priprema (${priprema.length})`}</summary>
        <p className="mut">{tr("Ovdje ne trebate ništa učiniti. Kad agent završi, prijedlog dolazi na popis.")}</p>
        <ul className="ceka" onKeyDown={poRedu}>{priprema.map((y) => (
          <li key={y.id}><a href={`#/t/${x.tvrtka.id}/provjera/${y.id}`}><span className="sto"><strong>{nazivPaketa(y)}</strong>{y.komentar && <span>{tr("Vaš komentar agentu:")} {y.komentar}</span>}<small>{[opisPaketa(y), y.predlozio, kada(y.kada)].filter(Boolean).join(" · ")}</small></span></a>
            {gumb?.(y.id, () => posalji(`${x.api}/paketi/${y.id}/odbaci`))}</li>))}
        </ul></details>}
    </>
  );
}

const RIJESENIH = 30;
function Rijeseno({ x }: { x: Kontekst }) {
  const p = usePodaci<RedRijesenog[]>(`${x.api}/na-provjeri/rijeseno`), [koliko, jos] = usePamti("koliko", RIJESENIH);
  return (
    <>
      <p className="mut razmak">{tr("Ovdje su paketi i izmjene. Obračune, izvode i ostalo što ste potvrdili nađete u njihovu modulu, a sve odluke redom ovdje:")} <a href={`#/t/${x.tvrtka.id}/povijest`}>{tr("Povijest")}</a></p>
      <Ucitano p={p}>{(svi) => !svi.length ? <p className="mut">{tr("Još ništa.")}</p> : <>
        <table className="stack">
          <thead><tr><th>{tr("Prijedlog")}</th><th>{tr("Odluka")}</th><th>{tr("Odlučio")}</th><th>{tr("Kada")}</th></tr></thead>
          <tbody>{svi.slice(0, koliko).map((r) => { const naziv = tr(r.naziv) + (r.predmet ? `: ${r.predmet}` : ""); return (
            <tr key={r.id}><td data-l={tr("Prijedlog")}>{r.vrsta === "paket" ? <a href={`#/t/${x.tvrtka.id}/provjera/${r.id}`}>{r.naziv}</a> : naziv}</td>
              <td data-l={tr("Odluka")}>{r.odobreno ? tr("Odobreno") : <span className="mut">{tr("Odbačeno")}</span>}{!r.odobreno && r.komentar && <small>{r.komentar}</small>}</td><td data-l={tr("Odlučio")}>{r.odlucio}</td><td data-l={tr("Kada")}>{kada(r.odluceno)}</td></tr>); })}</tbody>
        </table>
        {svi.length > koliko && <div className="dno"><Radnja ikona="vise" className="blago" naziv={tr("Prikaži još")} onClick={() => jos(koliko + RIJESENIH)} /></div>}
      </>}</Ucitano>
    </>
  );
}

type Sazetak = RedPaketa & SadrzajPaketa & {
  dokumenti: { id: string; naziv: string }[];
  pregled: (Pregled & { brojGresaka: number; brojUpozorenja: number; brojRazlika: number }) | null;
};
type Vrsta = Prijedlog["vrsta"];
const VRSTE: [Vrsta, string][] = [["racun", tr("Računi")], ["temeljnica", tr("Temeljnice")], ["partner", tr("Partneri")], ["konto", tr("Konta")], ["saldo", tr("Kontrolna salda")]];

export function EkranPaketa({ x, id, promjena }: { x: Kontekst; id: string; promjena: () => void }) {
  const put = `${x.api}/paketi/${id}`, p = usePodaci<Sazetak>(put), s = useSlanje(), [vraca, otvori] = useState(false), [odbacuje, odbaci] = useState(false), [verzija, nova] = useState(0);
  const [siguran, potvrdi] = useState(false), [mijenja, uredi] = useState<number | null>(null);
  const osvjezi = () => { p.osvjezi(); promjena(); nova((n) => n + 1); };
  const odluka = (sto: string, ishod: string, tijelo?: object) => s.salji(async () => {
    await posalji(`${put}/${sto}`, tijelo);
    otvori(false);
    odbaci(false);
    promjena();
    await dalje(x.api, `#/t/${x.tvrtka.id}/provjera`, (n) => slozi(x, n), ishod, osvjezi);
    if (sto === "odobri") x.osvjezi();
  });
  return <Ucitano p={p}>{(k) => {
    const g = k.pregled, odlucuje = k.stanje === "predan" && x.tvrtka.razina === "knjizi";
    return (
      <>
        <div className="bar"><h1>{nazivPaketa(k)}</h1><span className={k.stanje === "predan" ? "istaknuto" : "mut"}>{STANJE[k.stanje]}</span></div>
        <div className="stackv razmak">
          <p className="mut">
            {tr`Pripremio ${k.predlozio}, ${kada(k.kada)}.`}{k.odluceno && ` ${STANJE[k.stanje]}: ${k.odlucio}, ${kada(k.odluceno)}.`}{k.program && tr` Prijenos iz programa ${k.program}.`}
            {k.dokumenti.length > 0 && <> {tr("Izvor:")} {k.dokumenti.map((d, i) => <span key={d.id}>{i > 0 && ", "}<Izvornik x={x} id={d.id} naziv={d.naziv} /></span>)}.</>}
          </p>
          {k.napomena && <p className="redci">{k.napomena}</p>}
          {k.komentar && <p className="pitanje">{tr("Vaš komentar agentu:")} {k.komentar}</p>}
          {k.stanje === "predan" && k.pitanje && <p className="pitanje">{tr("Agent pita:")} {k.pitanje}{k.pitanja > 1 && tr` i još ${k.pitanja - 1}`}</p>}
        </div>
        {g && <>
          <div className="brojke">
            {g.racuna > 0 && <div><strong>{g.racuna}</strong>{tr("računa")}</div>}
            {g.temeljnica > 0 && <div><strong>{g.temeljnica}</strong>{tr("temeljnica")}</div>}
            <div><strong>{ispisi(g.duguje)}</strong>{tr("ukupno duguje")}</div>
            {g.razdoblje && <div><strong>{datum(g.razdoblje.od)}</strong>{tr("do")} {datum(g.razdoblje.do)}</div>}
            {g.partnera > 0 && <div><strong>{g.partnera}</strong>{tr("novih partnera")}</div>}
            {g.konta > 0 && <div><strong>{g.konta}</strong>{tr("novih konta")}</div>}
          </div>
          <div className="stackv razmak">
            {g.brojGresaka > 0 && <section role="alert"><h2 className="istaknuto">{tr`Zbog ovoga se paket ne može odobriti (${g.brojGresaka})`}</h2><Nalazi n={g.greske} od={g.brojGresaka} /></section>}
            {g.brojUpozorenja > 0 && <section><h2>{tr`Provjerite (${g.brojUpozorenja})`}</h2><Nalazi n={g.upozorenja} od={g.brojUpozorenja} /></section>}
            {g.brojRazlika > 0 && <section><h2>{tr("Salda koja se ne slažu")}</h2>
              <table className="stack">
                <thead><tr><th>{tr("Konto")}</th><th>{tr("Na dan")}</th><th className="n">{tr("U starom programu")}</th><th className="n">{tr("U Aldu")}</th><th className="n">{tr("Razlika")}</th></tr></thead>
                <tbody>{g.salda.map((r) => <tr key={r.naDan + r.konto}><td data-l={tr("Konto")}>{r.konto} {x.konta.find((y) => y.broj === r.konto)?.naziv}</td><td data-l={tr("Na dan")}>{datum(r.naDan)}</td>
                  <Iznos oznaka={tr("Staro")} c={r.ocekivano} nula /><Iznos oznaka={tr("Aldo")} c={r.dobiveno} nula /><Iznos oznaka={tr("Razlika")} c={r.dobiveno - r.ocekivano} nula /></tr>)}</tbody>
              </table></section>}
            {g.brojGresaka === 0 && <p className="dobro">{tr("Duguje i potražuje se slažu, konta i partneri postoje, a razdoblje je otvoreno.")}</p>}
          </div>
        </>}
        <Prijedlozi key={k.stanje} x={x} put={put} minus={!!k.program} mijenja={mijenja} uredi={uredi} odlucuje={odlucuje} prva={k.racuna ? "racun" : "temeljnica"} pitanja={k.pitanja} greske={g?.brojGresaka ?? 0} verzija={verzija} promjena={osvjezi} />
        <Greska>{s.greska}</Greska>
        {odlucuje && g && mijenja === null && (
          <div className="traka">
            {vraca ? (
              <form className="stackv" onSubmit={(e) => { const y = polja(e); odluka("vrati", tr("Vraćeno agentu"), y); }}>
                <label><span className="naslov">{tr("Što agent treba ispraviti")}</span><textarea name="komentar" rows={3} maxLength={2000} autoFocus required /></label>
                <div className="act"><button className="go" disabled={s.zauzet}>{tr("Vrati agentu")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} /></div>
              </form>
            ) : odbacuje ? (
              <div className="act"><span>{tr("U knjige neće ući ništa iz ovog paketa.")}</span><button type="button" className="go" disabled={s.zauzet} onClick={() => odluka("odbaci", tr("Odbačeno"))}>{tr("Odbaci paket")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => odbaci(false)} /></div>
            ) : (
              <div className="act">
                {g.pitanja > 0 && g.brojGresaka === 0 && <label className="kvacica"><input type="checkbox" checked={siguran} onChange={(e) => potvrdi(e.target.checked)} /> {tr`Pitanja su pregledana (${g.pitanja})`}</label>}
                <button type="button" className="go" disabled={s.zauzet || g.brojGresaka > 0 || (g.pitanja > 0 && !siguran)} onClick={() => odluka("odobri", tr("Odobreno i proknjiženo"))}>{s.zauzet ? tr("Knjižim") : tr("Odobri i proknjiži")}</button>
                <button type="button" onClick={() => otvori(true)}>{tr("Vrati s komentarom")}</button>
                <button type="button" onClick={() => odbaci(true)}>{tr("Odbaci")}</button>
              </div>
            )}
          </div>
        )}
      </>
    );
  }}</Ucitano>;
}

const Nalazi = ({ n, od }: { n: Pregled["greske"]; od: number }) => (
  <ul className="popis">{n.map((y, i) => <li key={i}>{y.rb !== undefined && <span className="mut">{tr("Redni broj")} {y.rb}: </span>}{y.poruka}</li>)}{od > n.length && <li className="mut">{tr`I još ${od - n.length}.`}</li>}</ul>);

const STRANICA = 25;

function Prijedlozi({ x, put, minus, mijenja, uredi, odlucuje, prva, pitanja, greske, verzija, promjena }: { prva: Vrsta; x: Kontekst; put: string; minus: boolean; mijenja: number | null; uredi: (rb: number | null) => void; odlucuje: boolean; pitanja: number; greske: number; verzija: number; promjena: () => void }) {
  const [vrsta, uzmi] = useState<Vrsta>(prva), [samo, suzi] = useState("sve"), [preskoci, idi] = useState(0), s = useSlanje();
  const p = usePodaci<{ ukupno: number; partneri: Record<string, string>; prijedlozi: (Prijedlog & { greske: string[] })[] }>(`${put}/prijedlozi${upit({ vrsta, samo, preskoci, koliko: STRANICA, v: verzija })}`, vrsta + samo);
  const nazivi = new Map(x.konta.map((k) => [k.broj, k.naziv]));
  const sve: [string, string][] = [["sve", tr("Sve")], ...(pitanja ? [["pitanja", tr("Agent pita")] as [string, string]] : []), ...(greske ? [["greske", tr("S greškom")] as [string, string]] : [])];
  return (
    <section>
      <div className="bar">
        <div className="seg">{VRSTE.map(([v, n]) => <button key={v} type="button" aria-pressed={v === vrsta} onClick={() => { uzmi(v); idi(0); uredi(null); }}>{n}</button>)}</div>
        {sve.length > 1 && <div className="seg">{sve.map(([v, n]) => <button key={v} type="button" aria-pressed={v === samo} onClick={() => { suzi(v); idi(0); uredi(null); }}>{n}</button>)}</div>}
      </div>
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{({ ukupno, partneri, prijedlozi }) => !ukupno ? <p className="mut">{tr("Nema ničega za prikaz.")}</p> : (
        <>
          <ul className="redovi">{prijedlozi.map((y) => (
            <li key={y.rb}>
              <div className="stackv prijedlog">
                {mijenja === y.rb ? <IzmjenaPrijedloga x={x} put={`${put}/temeljnice/${y.rb}`} minus={minus} odustani={() => uredi(null)} spremljeno={() => { uredi(null); promjena(); }} />
                  : <div className={y.izostavljen ? "izostavljen" : ""}><Sadrzaj x={x} p={y} nazivi={nazivi} partneri={partneri} /></div>}
                {y.pitanje && <p className="pitanje">{tr("Agent pita:")} {y.pitanje}</p>}
                {y.greske.map((g) => <p key={g} className="istaknuto">{tr(g)}</p>)}
                {y.vrsta === "temeljnica" && y.podaci.prilozi && <PrilozeniDokumenti x={x} id={y.podaci.prilozi} />}
                <p className="mut">{tr("Redni broj")} {y.rb}{y.izvor && `, ${y.izvor}`}{y.dokumentId && <>, <Izvornik x={x} id={y.dokumentId} naziv={tr("izvornik")} /></>}{y.izmijenjen && `, ${tr("izmijenjeno prije knjiženja")}`}
                  {odlucuje && mijenja !== y.rb && <> {y.vrsta === "temeljnica" && !y.izostavljen && <Radnja ikona="ispravi" naziv={tr("Izmijeni")} className="uzrub" disabled={s.zauzet} onClick={() => uredi(y.rb)} />} <Radnja ikona={y.izostavljen ? "storno" : "prekini"} naziv={y.izostavljen ? tr("Vrati u paket") : tr("Izostavi")} className="uzrub" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${put}/izostavi`, { rb: y.rb, izostavi: !y.izostavljen }); promjena(); })} /></>}
                </p>
              </div>
            </li>))}
          </ul>
          <div className="dno">
            <span className="mut">{tr`Prikazano ${preskoci + 1} do ${Math.min(preskoci + STRANICA, ukupno)} od`} {ukupno}</span>
            {preskoci > 0 && <Radnja ikona="prije" naziv={tr("Prethodni")} onClick={() => { idi(preskoci - STRANICA); uredi(null); }} />}
            {preskoci + STRANICA < ukupno && <Radnja ikona="poslije" naziv={tr("Sljedeći")} onClick={() => { idi(preskoci + STRANICA); uredi(null); }} />}
          </div>
        </>
      )}</Ucitano>
    </section>
  );
}

function Sadrzaj({ x, p, nazivi, partneri }: { x: Kontekst; p: Prijedlog; nazivi: Map<string, string>; partneri: Record<string, string> }) {
  switch (p.vrsta) {
    case "konto": return <p>{p.podaci.broj} {p.podaci.naziv}</p>;
    case "saldo": return <Saldo s={p.podaci} naziv={nazivi.get(p.podaci.konto)} />;
    case "partner": {
      const { oznaka, naziv, ...ostalo } = p.podaci;
      return <p>{naziv} <span className="mut">{tr("oznaka")} {oznaka}{Object.values(ostalo).map((v) => `, ${v}`)}</span></p>;
    }
    case "racun": return <RacunUPaketu x={x} r={p.podaci} nazivi={nazivi} partner={partneri[p.podaci.partner]} />;
    case "temeljnica": return (
      <>
        <p>{datum(p.podaci.datum)} {p.podaci.opis} <span className="mut">{tr("isprava")} {p.podaci.isprava}{p.podaci.datumDokumenta && ` ${tr("od")} ${datum(p.podaci.datumDokumenta)}`}</span></p>
        <Stavke nazivi={nazivi} stavke={p.podaci.stavke.map((s) => ({ ...s, partner: s.partner && partneri[s.partner] }))} />
      </>);
  }
}
function RacunUPaketu({ x, r, nazivi, partner }: { x: Kontekst; r: PrijedlogRacuna; nazivi: Map<string, string>; partner: string | undefined }) {
  const izlazni = r.smjer === "izlazni", postavke = usePodaci<Postavke | null>(izlazni ? `${x.api}/postavke` : null).podaci, izvorni = usePodaci<Racun>(izlazni && r.ispravlja ? `${x.api}/racuni/${r.ispravlja}` : null).podaci;
  const zatvara = izlazni ? r.predujmovi : undefined, otvoreni = usePodaci<OtvoreniPredujam[]>(zatvara?.length ? `${x.api}/racuni/predujmovi` : null).podaci;
  const i = r.smjer === "izlazni" ? izracunajRacun(r, izvorni?.sadrzaj.izdavatelj ?? postavke ?? undefined, izvorni) : izracunajUlazni(r.stavke);
  return (
    <>
      <p>{r.smjer === "izlazni" ? (r.predujam ? tr("Račun za predujam, broj dobiva kod odobrenja,") : tr("Račun kupcu, broj dobiva kod odobrenja,")) : tr`Račun dobavljača ${r.oznaka},`} {partner} <span className="mut">{datum(r.datum)}{!(r.smjer === "izlazni" && r.predujam) && <>{tr(", dospijeva")} {datum(r.dospijece)}</>}</span></p>
      {!!zatvara?.length && <p>{tr("Zatvara račune za predujam:")} {zatvara.map((u) => { const o = otvoreni?.find((y) => y.id === u.racunId); return `${o?.oznaka ?? "…"} (${ispisi(u.iznos ?? Math.min(o?.preostalo ?? 0, i.iznos))})`; }).join(", ")}</p>}
      <table className="stack">
        <thead><tr><th>{tr("Stavka")}</th><th className="n">{tr("PDV")}</th><th className="n">{tr("Iznos bez PDV-a")}</th></tr></thead>
        <tbody>{r.smjer === "izlazni"
          ? r.stavke.map((s, n) => <tr key={n}><td data-l={tr("Stavka")}>{s.naziv}<small>{ispisi(s.kolicina, 3, 0)} {s.jm} {tr("po")} {ispisi(s.cijena, 4)}</small></td><td className="n" data-l={tr("PDV")}>{tr(VRSTE_PDV[s.pdv].naziv)}</td><Iznos oznaka={tr("Iznos")} c={i.stavke[n]!} nula /></tr>)
          : r.stavke.map((s, n) => <tr key={n}><td data-l={tr("Stavka")}>{s.opis}<small>{s.konto} {nazivi.get(s.konto)}</small></td><td className="n" data-l={tr("PDV")}>{tr(VRSTE_PDV[s.pdv].naziv)}<small>{tr("odbija se")} {s.odbitakPosto} %</small></td><Iznos oznaka={tr("Iznos")} c={s.osnovica} nula /></tr>)}</tbody>
        <tfoot>{i.pnp && <tr><td data-l="">{tr("Porez na potrošnju")}</td><td /><Iznos oznaka={tr("Iznos")} c={i.pnp.iznos} nula /></tr>}{!!i.povratnaNaknada && <tr><td data-l="">{tr("Povratna naknada za ambalažu")}</td><td /><Iznos oznaka={tr("Iznos")} c={i.povratnaNaknada} nula /></tr>}<tr><td data-l="">{tr("Ukupno s PDV-om")} {ispisi(i.pdv)}</td><td /><Iznos oznaka={tr("Ukupno")} c={i.iznos} nula /></tr></tfoot>
      </table>
    </>
  );
}
const Saldo = ({ s, naziv }: { s: KontrolniSaldo; naziv?: string }) => <p>{datum(s.naDan)} {s.konto} {naziv}: {ispisi(s.saldo)}</p>;
