import { Fragment, useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Konto } from "../../src/knjige.ts";
import { type PregledPrijave, type RazdobljePdv, razdobljaGodine, razdobljePdv, REDCI, type RedZbirne, redciZapisa, type RucniPodatak, type ZapisPdv } from "../../src/pdv.ts";
import { VRSTE_PDV } from "../../src/racuni.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst, uIzbor } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, kada } from "./oblik.ts";
import { tr } from "./jezik.ts";
import { usePamti } from "./povratak.ts";

interface X { x: Kontekst }
const MJESECI = [tr("Siječanj"), tr("Veljača"), tr("Ožujak"), tr("Travanj"), tr("Svibanj"), tr("Lipanj"), tr("Srpanj"), tr("Kolovoz"), tr("Rujan"), tr("Listopad"), tr("Studeni"), tr("Prosinac")];
const naziv = (oznaka: string) => {
  const [g, d] = oznaka.split("-") as [string, string];
  return d.startsWith("T") ? tr`${d.slice(1)}. tromjesečje ${g}.` : `${MJESECI[Number(d) - 1]} ${g}.`;
};
const smjerIznosa = (neto: number) => (neto > 0 ? tr("za uplatu") : neto < 0 ? tr("za povrat") : tr("bez obveze"));

interface RedRazdoblja extends RazdobljePdv { neto: number; traje: boolean; zakljuceno: { verzija: number; kada: string; neto: number } | null }

export function Pdv({ x }: X) {
  const [godina, odaberi] = usePamti("godina", new Date().getFullYear());
  const p = usePodaci<{ uSustavuPdv: boolean; razdoblja: RedRazdoblja[] }>(`${x.api}/pdv${upit({ godina: String(godina) })}`);
  const ova = new Date().getFullYear(), prva = Math.min(ova - 1, Number(x.stanje.prviDatum?.slice(0, 4) ?? ova));
  return (
    <>
      <div className="bar"><h1>{tr("PDV")}</h1><Ispis x={x} /></div>
      <div className="raz"><div className="seg">{Array.from({ length: ova - prva + 1 }, (_, i) => ova - i).slice(0, 6).map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => odaberi(g)}>{g}</button>)}</div></div>
      <Ucitano p={p}>{(d) => !d.uSustavuPdv ? <p className="mut">{tr("Tvrtka nije u sustavu PDV-a. To se mijenja u")} <a href={`#/klijenti/${x.tvrtka.id}`}>{tr("podacima tvrtke")}</a>.</p>
        : !d.razdoblja.length ? <p className="mut">{tr("U ovoj godini još nema razdoblja.")}</p> : (
          <table className="stack">
            <thead><tr><th>{tr("Razdoblje")}</th><th>{tr("Predati do")}</th><th>{tr("Stanje")}</th><th className="n">{tr("Iznos")}</th></tr></thead>
            <tbody>{[...d.razdoblja].reverse().map((r) => (
              <tr key={r.oznaka}><td data-l={tr("Razdoblje")}><a href={`#/t/${x.tvrtka.id}/pdv/${r.oznaka}`}>{naziv(r.oznaka)}</a></td><td data-l={tr("Predati do")}>{datum(r.rok)}</td>
                <td data-l={tr("Stanje")}>{r.traje ? tr("Još traje") : !r.zakljuceno ? tr("Nije zaključeno") : r.zakljuceno.neto === r.neto ? tr("Zaključeno") : <span className="istaknuto">{tr("Promijenjeno nakon zaključenja")}</span>}</td>
                <td className="n" data-l={tr("Iznos")}>{ispisi(Math.abs(r.neto))}<small>{smjerIznosa(r.neto)}</small></td></tr>))}</tbody>
          </table>)}</Ucitano>
    </>
  );
}

const DIJELOVI = [["prijava", tr("Prijava")], ["evidencija", tr("Evidencija računa")], ["zbirne", tr("ZP i PDV-S")]] as const;

export function PrijavaPdv({ x, oznaka }: X & { oznaka: string }) {
  const p = usePodaci<PregledPrijave>(`${x.api}/pdv/${encodeURIComponent(oznaka)}`), [dio, odaberi] = useState<(typeof DIJELOVI)[number][0]>("prijava"), [redak, uzRedak] = useState<string | null>(null);
  return (
    <>
      <Ucitano p={p}>{(d) => {
        const { neto } = d.obrazac, datoteka = (povrat: string) => `${x.api}/pdv/${oznaka}/datoteka${upit({ povrat })}`;
        return (
          <>
            <div className="bar"><h1>{tr("PDV,")} {naziv(oznaka).toLowerCase()}</h1><div className="act bez-ispisa">{dio === "evidencija" ? <Ispis key={dio} x={x} /> : dio === "prijava" && <Ispis key={dio} x={x} obrasci={oznaka < "2026" ? undefined : [
              { naziv: tr("Obrazac PDV"), put: `${x.api}/pdv/${oznaka}/obrazac`, xml: x.tvrtka.razina !== "knjizi" ? [] : neto < 0 ? [{ naziv: tr("XML za ePoreznu, povrat na račun"), put: datoteka("racun") }, { naziv: tr("XML za ePoreznu, povrat kao predujam"), put: datoteka("predujam") }] : [{ naziv: tr("XML za ePoreznu"), put: datoteka("racun") }] }]} />}</div></div>
            <div className="brojke">
              <div><strong>{ispisi(Math.abs(neto))} {tr("EUR")}</strong>{smjerIznosa(neto)}</div>
              <div><strong>{datum(d.razdoblje.rok)}</strong>{tr("rok za prijavu i uplatu")}</div>
              {d.poNaplati && <div><strong>{tr("Po naplati")}</strong>{tr("način obračuna")}</div>}
            </div>
            <div className="raz bez-ispisa"><div className="seg">{DIJELOVI.map(([id, n]) => <button key={id} type="button" aria-pressed={dio === id} onClick={() => { uzRedak(null); odaberi(id); }}>{n}</button>)}</div></div>
            {dio === "prijava" ? <Prijava x={x} d={d} osvjezi={() => { p.osvjezi(); x.osvjezi(); }} racuni={(r) => { uzRedak(r); odaberi("evidencija"); }} />
              : dio === "evidencija" ? <Evidencija x={x} oznaka={oznaka} redak={redak} sve={() => uzRedak(null)} /> : <Zbirne x={x} oznaka={oznaka} />}
          </>
        );
      }}</Ucitano>
    </>
  );
}

function Prijava({ x, d, osvjezi, racuni }: X & { d: PregledPrijave; osvjezi: () => void; racuni: (redak: string) => void }) {
  const [sve, prikazi] = useState(false), [mijenja, otvori] = useState(false), smije = x.tvrtka.razina === "knjizi", rucno = d.rucno?.podaci ?? [];
  const redci = d.obrazac.redci.filter((r) => sve || r.vrijednost || r.porez || /^I{1,3}$/.test(r.redak)), zadnja = d.zakljucene[0];
  return (
    <>
      {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((u) => <li key={u}>{tr(u)}</li>)}</ul>}
      <table className="stack obrazac-pdv">
        <thead><tr><th>{tr("Redak")}</th><th>{tr("Naziv")}</th><th className="n">{tr("Vrijednost")}</th><th className="n">{tr("PDV")}</th></tr></thead>
        <tbody>{redci.map(({ redak, vrijednost, porez }) => {
          const o = REDCI[redak]!;
          return <tr key={redak} className={o.zbroj ? "zb" : undefined}><td data-l={tr("Redak")}>{redak}.</td>
            <td data-l={tr("Naziv")}>{!o.zbroj && (vrijednost || porez) && !/^V/.test(redak) ? <button type="button" className="lnk" onClick={() => racuni(redak)}>{o.naziv}</button> : o.naziv}</td>
            <Iznos oznaka={tr("Vrijednost")} c={vrijednost} nula={o.zbroj} />{o.dva ? <Iznos oznaka={tr("PDV")} c={porez} nula={o.zbroj} /> : <td />}</tr>;
        })}</tbody>
        <tfoot><tr><td data-l="" colSpan={3}>{tr("IV. Obveza PDV-a")} {smjerIznosa(d.obrazac.neto)}</td><Iznos oznaka={tr("Iznos")} c={Math.abs(d.obrazac.neto)} nula /></tr></tfoot>
      </table>
      <p className="bez-ispisa"><button type="button" className="lnk" onClick={() => prikazi(!sve)}>{sve ? tr("Sakrij prazne retke") : tr("Prikaži sve retke")}</button></p>

      <div className="bar razmak-gore"><h2>{tr("Podaci kojih nema na računima")}</h2>{smije && <Radnja ikona="postavke" naziv={tr("Izmijeni ručne podatke")} className="bez-ispisa krajnji" aria-expanded={mijenja} onClick={() => otvori(!mijenja)} />}</div>
      {mijenja ? <Rucno x={x} oznaka={d.razdoblje.oznaka} pocetno={rucno} zatvori={() => otvori(false)} gotovo={() => { otvori(false); osvjezi(); }} />
        : !rucno.length ? <p className="mut">{tr("Nema ih. Ovdje se upisuju uvoz, ispravci pretporeza, donacije hrane i slično.")}</p> : (
          <><table className="stack"><thead><tr><th>{tr("Redak")}</th><th>{tr("Opis")}</th><th>{tr("Konto")}</th><th className="n">{tr("Vrijednost")}</th><th className="n">{tr("PDV")}</th></tr></thead>
            <tbody>{rucno.map((r, i) => <tr key={i}><td data-l={tr("Redak")}>{r.redak}. {REDCI[r.redak]?.naziv}</td><td data-l={tr("Opis")}>{r.opis}</td><td data-l={tr("Konto")}>{r.konto}</td><Iznos oznaka={tr("Vrijednost")} c={r.vrijednost} /><Iznos oznaka={tr("PDV")} c={r.porez} /></tr>)}</tbody></table>
            <p className="mut">{tr`Zadnje izmijenio korisnik ${d.rucno!.izmijenio}, ${kada(d.rucno!.kada)}.`}</p></>)}

      {d.rucnaKnjizenja.length > 0 && <>
        <h2 className="razmak-gore">{tr("Temeljnice na kontima PDV-a")}</h2>
        <table className="stack"><thead><tr><th>{tr("Temeljnica")}</th><th>{tr("Datum")}</th><th>{tr("Opis")}</th><th>{tr("Konto")}</th><th className="n">{tr("Duguje minus potražuje")}</th></tr></thead>
          <tbody>{d.rucnaKnjizenja.map((r) => <tr key={r.temeljnica + r.konto}><td data-l={tr("Temeljnica")}>{r.temeljnica}</td><td data-l={tr("Datum")}>{datum(r.datum)}</td><td data-l={tr("Opis")}>{r.opis}</td><td data-l={tr("Konto")}>{r.konto}</td><Iznos oznaka={tr("Iznos")} c={r.iznos} nula /></tr>)}</tbody></table></>}

      <h2 className="razmak-gore razmak">{tr("Zaključenje")}</h2>
      {zadnja && d.promjene.length > 0 && <>
        <p className="istaknuto">{tr("Od zaključenja su se promijenili ovi redci:")}</p>
        <table className="stack"><thead><tr><th>{tr("Redak")}</th><th className="n">{tr("Prije")}</th><th className="n">{tr("Sada")}</th><th className="n">{tr("PDV prije")}</th><th className="n">{tr("PDV sada")}</th></tr></thead>
          <tbody>{d.promjene.map((r) => <tr key={r.redak}><td data-l={tr("Redak")}>{r.redak}. {REDCI[r.redak]!.naziv}</td><Iznos oznaka={tr("Prije")} c={r.prijeVrijednost} nula /><Iznos oznaka={tr("Sada")} c={r.vrijednost} nula /><Iznos oznaka={tr("PDV prije")} c={r.prijePorez} /><Iznos oznaka={tr("PDV sada")} c={r.porez} /></tr>)}</tbody></table></>}
      {d.zakljucene.length > 0 && <ul className="redovi">{d.zakljucene.map((z) => <li key={z.verzija}><span>{z.verzija > 1 ? tr`Ispravak ${z.verzija - 1}` : tr("Prijava")}<span className="mut">, {kada(z.kada)}, {z.odobrio}{z.temeljnica && tr`, temeljnica ${z.temeljnica}`}</span></span><span className="uz-iznos">{ispisi(Math.abs(z.neto))} {smjerIznosa(z.neto)}</span></li>)}</ul>}
      {smije && (!zadnja || d.promjene.length > 0) && <Zakljuci x={x} d={d} gotovo={osvjezi} />}
    </>
  );
}

function Zakljuci({ x, d, gotovo }: X & { d: PregledPrijave; gotovo: () => void }) {
  const s = useSlanje(), verzija = (d.zakljucene[0]?.verzija ?? 0) + 1, [dan, postavi] = useState(d.razdoblje.do);
  if (d.upozorenja.some((u) => u.startsWith(tr("Razdoblje još traje")))) return <p className="mut">{tr("Prijava se može zaključiti kad razdoblje završi.")}</p>;
  return (
    <form className="stackv razmak-gore bez-ispisa" onSubmit={(e) => {
      e.preventDefault();
      s.salji(async () => { await posalji(`${x.api}/pdv/${d.razdoblje.oznaka}/zakljuci`, { datumKnjizenja: dan, neto: d.obrazac.neto, verzija }); gotovo(); });
    }}>
      <p className="mut">{verzija > 1 ? tr("Aldo sprema ispravak prijave i knjiži samo razliku.") : tr("Aldo sprema prijavu kakva je sada i zatvara konta PDV-a u jednu obvezu ili povrat.")} {tr("Nakon toga preuzmite datoteku za ePoreznu.")}</p>
      <div className="cetiri"><Polje naziv={tr("Datum knjiženja")} type="date" value={dan} min={d.razdoblje.do} onChange={(e) => e.target.value && postavi(e.target.value)} required /></div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{verzija > 1 ? tr("Zaključi ispravak i proknjiži") : tr("Zaključi i proknjiži")}</button></div>
    </form>
  );
}

interface RedRucno { redak: string; opis: string; konto: string; vrijednost: string; porez: string }
const MOGUCI = Object.entries(REDCI).filter(([, r]) => !r.zbroj).map(([id, r]) => ({ id, naziv: `${id}. ${r.naziv}` }));

function Rucno({ x, oznaka, pocetno, zatvori, gotovo }: X & { oznaka: string; pocetno: RucniPodatak[]; zatvori: () => void; gotovo: () => void }) {
  const s = useSlanje(), prazan = (): RedRucno => ({ redak: "", opis: "", konto: "", vrijednost: "", porez: "" });
  const [redovi, postavi] = useState<RedRucno[]>(pocetno.length ? pocetno.map((r) => ({ ...r, konto: r.konto ?? "", vrijednost: ispisi(r.vrijednost), porez: r.porez ? ispisi(r.porez) : "" })) : [prazan()]);
  const promijeni = (i: number, d: Partial<RedRucno>) => postavi(redovi.map((r, j) => (i === j ? { ...r, ...d } : r)));
  const c = (t: string) => procitaj(t, 2, true), krivo = redovi.some((r) => !r.redak || !r.opis.trim() || c(r.vrijednost) === null || c(r.porez) === null);
  const konta: Konto[] = x.konta;
  return (
    <form className="stackv" onSubmit={(e) => {
      e.preventDefault();
      s.salji(async () => {
        if (krivo) throw new Error(tr("Brojeve upišite kao 1.234,56."));
        await posalji(`${x.api}/pdv/${oznaka}/rucno`, { stavke: redovi.map((r) => ({ redak: r.redak, opis: r.opis, vrijednost: c(r.vrijednost), porez: REDCI[r.redak]!.dva ? c(r.porez) : 0, konto: (REDCI[r.redak]!.dva && r.konto) || undefined })) });
        gotovo();
      });
    }}>
      {redovi.map((r, i) => {
        const o = REDCI[r.redak], hrana = r.redak.startsWith("VII.");
        return (
          <fieldset key={i} className="stavka">
            <legend className="skriveno">{i + 1}{tr(". podatak")}</legend>
            <div className="glavno"><Izbor obavezno naziv={tr("Redak obrasca")} vrijednost={r.redak} mogucnosti={MOGUCI} promijeni={(redak) => promijeni(i, { redak })} /><Polje naziv={tr("Opis, na primjer broj carinske deklaracije")} value={r.opis} maxLength={300} onChange={(e) => promijeni(i, { opis: e.target.value })} required /></div>
            <div className="sitno">
              <Polje naziv={hrana ? tr("Nabavna vrijednost") : tr("Vrijednost")} className="desno" inputMode="decimal" value={r.vrijednost} aria-invalid={c(r.vrijednost) === null} onChange={(e) => promijeni(i, { vrijednost: e.target.value })} />
              {o?.dva && <Polje naziv={hrana ? tr("Vrijednost pri prodaji") : tr("PDV")} className="desno" inputMode="decimal" value={r.porez} aria-invalid={c(r.porez) === null} onChange={(e) => promijeni(i, { porez: e.target.value })} />}
              {o?.dva && !hrana && <Izbor naziv={tr("Konto na kojem je PDV")} vrijednost={r.konto} mogucnosti={uIzbor(konta)} promijeni={(konto) => promijeni(i, { konto })} />}
              <Radnja ikona="prekini" naziv={tr("Ukloni podatak")} className="dolje krajnji" onClick={() => postavi(redovi.filter((_, j) => j !== i))} />
            </div>
          </fieldset>);
      })}
      <div><Radnja ikona="nova" className="blago" naziv={tr("Dodaj podatak")} onClick={() => postavi([...redovi, prazan()])} /></div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
    </form>
  );
}

function Evidencija({ x, oznaka, redak, sve }: X & { oznaka: string; redak: string | null; sve: () => void }) {
  const p = usePodaci<ZapisPdv[]>(`${x.api}/pdv/${oznaka}/evidencija`);
  const zbroj = (z: ZapisPdv[], k: "osnovica" | "pdv" | "odbitak") => z.reduce((a, y) => a + y[k], 0);
  return (
    <>
      {redak && <p className="bar"><span>{tr`Samo redak ${redak}.`} {REDCI[redak]!.naziv}</span><Radnja ikona="prekini" naziv={tr("Prikaži sve račune")} className="krajnji bez-ispisa" onClick={sve} /></p>}
      <Ucitano p={p}>{(svi) => {
        const z = svi.filter((y) => !redak || redciZapisa(y).some((r) => r.redak === redak));
        if (!z.length) return <p className="mut">{redak ? tr("U ovom su retku samo ručni podaci.") : tr("U ovom razdoblju nema računa.")}</p>;
        return (["izlazni", "ulazni"] as const).map((smjer) => {
          const ovi = z.filter((y) => y.smjer === smjer), ulazni = smjer === "ulazni";
          return ovi.length > 0 && (
            <Fragment key={smjer}>
              <h2 className="razmak-gore">{ulazni ? tr("Primljeni računi") : tr("Izdani računi")}</h2>
              <table className="stack">
                <thead><tr><th>{tr("Račun")}</th><th>{tr("Datum")}</th><th>{ulazni ? tr("Dobavljač") : tr("Kupac")}</th><th>{tr("Vrsta")}</th><th className="n">{tr("Osnovica")}</th><th className="n">{tr("PDV")}</th>{ulazni && <th className="n">{tr("Odbija se")}</th>}</tr></thead>
                <tbody>{ovi.map((y, i) => (
                  <tr key={i}><td data-l={tr("Račun")}><a href={`#/t/${x.tvrtka.id}/${smjer}/${y.racunId}`}>{y.oznaka}</a>{y.poNaplati && <small>{ulazni ? tr("Plaćeno") : tr("Naplaćeno")} {tr("u razdoblju")}</small>}</td><td data-l={tr("Datum")}>{datum(y.datum)}</td>
                    <td data-l={tr("Partner")}>{y.partner}{y.porezniBroj && <small>{y.porezniBroj}</small>}</td><td data-l={tr("Vrsta")}>{tr(VRSTE_PDV[y.vrsta].naziv)}{VRSTE_PDV[y.vrsta].obrnuto && ulazni && `, ${y.stopa} %`}</td>
                    <Iznos oznaka={tr("Osnovica")} c={y.osnovica} nula /><Iznos oznaka={tr("PDV")} c={y.pdv} />{ulazni && <Iznos oznaka={tr("Odbija se")} c={y.odbitak} />}</tr>))}</tbody>
                <tfoot><tr><td data-l="" colSpan={4}>{tr("Ukupno")}</td><Iznos oznaka={tr("Osnovica")} c={zbroj(ovi, "osnovica")} nula /><Iznos oznaka={tr("PDV")} c={zbroj(ovi, "pdv")} nula />{ulazni && <Iznos oznaka={tr("Odbija se")} c={zbroj(ovi, "odbitak")} nula />}</tr></tfoot>
              </table>
            </Fragment>);
        });
      }}</Ucitano>
    </>
  );
}

function Zbirne({ x, oznaka }: X & { oznaka: string }) {
  const r = razdobljePdv(oznaka), mjeseci = razdobljaGodine(Number(oznaka.slice(0, 4)), {}).filter((m) => m.od >= r.od && m.do <= r.do).map((m) => m.oznaka), [mjesec, odaberi] = useState(mjeseci[0]!);
  const p = usePodaci<{ zp: RedZbirne[]; pdvS: RedZbirne[] }>(`${x.api}/pdv/${mjesec}/zbirne`);
  const smije = x.tvrtka.razina === "knjizi" && razdobljePdv(mjesec).do < danas();
  const tablica = (naslov: string, z: RedZbirne[], prazno: string, obrazac: "zp" | "pdv-s") => (
    <><div className="bar razmak-gore"><h2>{naslov}</h2><div className="act bez-ispisa">{z.length > 0 && <Ispis key={mjesec} x={x} obrasci={[{ naziv: obrazac.toUpperCase(), put: `${x.api}/pdv/${mjesec}/zbirne/obrazac${upit({ obrazac })}`, xml: smije ? [{ naziv: tr("XML za ePoreznu"), put: `${x.api}/pdv/${mjesec}/zbirne/datoteka${upit({ obrazac })}` }] : [] }]} />}</div></div>
      {!z.length ? <p className="mut">{prazno}</p> : (
        <table className="stack"><thead><tr><th>{tr("Partner")}</th><th>{tr("PDV broj")}</th><th className="n">{tr("Dobra")}</th><th className="n">{tr("Usluge")}</th></tr></thead>
          <tbody>{z.map((y) => <tr key={y.partner + y.porezniBroj}><td data-l={tr("Partner")}>{y.partner}</td><td data-l={tr("PDV broj")}>{y.porezniBroj ?? <span className="istaknuto">{tr("nedostaje")}</span>}</td><Iznos oznaka={tr("Dobra")} c={y.dobra} nula /><Iznos oznaka={tr("Usluge")} c={y.usluge} nula /></tr>)}</tbody>
          <tfoot><tr><td data-l="" colSpan={2}>{tr("Ukupno")}</td><Iznos oznaka={tr("Dobra")} c={z.reduce((a, y) => a + y.dobra, 0)} nula /><Iznos oznaka={tr("Usluge")} c={z.reduce((a, y) => a + y.usluge, 0)} nula /></tr></tfoot></table>)}</>);
  return (
    <>
      {mjeseci.length > 1 && <div className="raz"><div className="seg">{mjeseci.map((m) => <button key={m} type="button" aria-pressed={m === mjesec} onClick={() => odaberi(m)}>{MJESECI[Number(m.slice(5)) - 1]}</button>)}</div></div>}
      <Ucitano p={p}>{(d) => <>{tablica(tr("Zbirna prijava, ZP"), d.zp, tr("Nema isporuka ni usluga kupcima u EU."), "zp")}{tablica("PDV-S", d.pdvS, tr("Nema nabave ni usluga iz EU."), "pdv-s")}</>}</Ucitano>
    </>
  );
}
