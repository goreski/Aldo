import { useState } from "react";
import { type GodisnjiDohodak, GODINE_DOHOTKA, type Inozemno, METODE, type Metoda, najviseUzdrzavani, POTVRDE_POREZA, type PotvrdaPoreza, type Primitak, RAZLOZI_PRIJAVE, UZDRZAVANI, type UnosDohotka, uobicajenaMetoda, type Uzdrzavani, VRSTE_PRIMITAKA, VRSTE_UMANJENJA, type VrstaPrimitka } from "../../src/dohodak.ts";
import { DRZAVE } from "../../src/drzave.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import { INVALIDNOST, type Invalidnost } from "../../src/place.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr, trPoruka } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";
import { polja } from "./Prijava.tsx";

interface X { x: Kontekst }
interface Odgovor { unos: UnosDohotka; spremljeno: boolean; izracun: GodisnjiDohodak }

const OVA = Number(danas().slice(0, 4)), GODINE = GODINE_DOHOTKA.filter((g) => g <= OVA).reverse();
const godinaDohotka = (dio: string | undefined) => (GODINE.includes(Number(dio)) ? Number(dio) : GODINE[0]!);
const izbori = (o: Record<string, string | { naziv: string }>) => Object.entries(o).map(([id, v]) => ({ id, naziv: tr(typeof v === "string" ? v : v.naziv) }));
const DRZAVE_IZBORA = () => Object.entries(DRZAVE).map(([id, d]) => ({ id, naziv: tr(d.naziv) })).sort((a, b) => a.naziv.localeCompare(b.naziv, "hr"));
const drzava = (d: string) => tr(DRZAVE[d]!.naziv);
const ili = (t: string | undefined) => t?.trim() || undefined;
const broj = (t: string | undefined, naziv: string, decimala = 2) => { const n = procitaj(t ?? "", decimala); if (n === null) throw new Error(tr`${naziv} upišite kao 1.234,56.`); return n; };
const upis = (c: number | undefined) => (c ? ispisi(c) : "");

const Godine = ({ x, ekran, godina }: X & { ekran: string; godina: number }) => (
  <div className="raz bez-ispisa"><div className="seg">{GODINE.map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => { location.hash = `#/t/${x.tvrtka.id}/${ekran}/${g}`; }}>{g}</button>)}</div></div>);


export function GodisnjiPorez({ x, dio }: X & { dio: string | undefined }) {
  const godina = godinaDohotka(dio), put = `${x.api}/dohodak/${godina}`, p = usePodaci<Odgovor>(put), veza = `#/t/${x.tvrtka.id}`;
  return (
    <>
      <div className="bar"><h1>{tr("Godišnji porez")}</h1><div className="act bez-ispisa"><Ispis key={godina} x={x} obrasci={p.podaci?.izracun.prijave.map(({ obrazac }) => ({ naziv: `${tr("Obrazac")} ${obrazac}`, put: `${put}/obrazac?vrsta=${obrazac}` })) ?? []} /><a className="gumb go" href={`${veza}/primici/${godina}`}>{tr("Primici i olakšice")}</a></div></div>
      <Godine x={x} ekran="godisnji-porez" godina={godina} />
      <Ucitano p={p}>{({ unos, izracun: g }) => !unos.primici.length ? <p className="mut">{tr`Za ${g.godina}. još nema primitaka.`} <a href={`${veza}/primici/${godina}`}>{tr("Upišite ih")}</a></p> : <Pregled g={g} veza={veza} osoba={`#/klijenti/${x.tvrtka.id}`} />}</Ucitano>
    </>
  );
}

function Pregled({ g, veza, osoba }: { g: GodisnjiDohodak; veza: string; osoba: string }) {
  const posto = (s: number) => `${ispisi(s, 2, 0)} %`, povrat = g.razlikaPoreza < 0;
  const redci: [string, number, "zb"?][] = [
    ...([[tr("Dohodak od plaće"), g.dohodakPlace], [tr("Dohodak od mirovine"), g.dohodakMirovine], [tr("Drugi dohodak, honorari"), g.drugiDohodak]] as [string, number][]).filter(([, c]) => c), [tr("Ukupan dohodak"), g.ukupniDohodak, "zb"],
    ...([[tr("Osnovni osobni odbitak"), -g.odbitakOsnovni], [tr("Odbitak za uzdržavane članove"), -g.odbitakUzdrzavani], [tr("Odbitak za invalidnost"), -g.odbitakInvalidnost], [tr("Plaćeni zdravstveni doprinos"), -g.zdravstveno], [tr("Darovanja"), -g.darovano]] as [string, number][]).filter(([, c]) => c), [tr("Porezna osnovica"), g.osnovica, "zb"],
    [`${tr("Porez po nižoj stopi")}, ${posto(g.nizaStopa)}`, g.obracunatiPorez - Math.round((g.osnovicaVise * g.visaStopa) / 10_000)], ...(g.osnovicaVise ? [[`${tr("Porez po višoj stopi")}, ${posto(g.visaStopa)}`, Math.round((g.osnovicaVise * g.visaStopa) / 10_000)] as [string, number]] : []),
    ...g.umanjenja.map((y): [string, number] => [tr(VRSTE_UMANJENJA[y.vrsta]), -y.iznos]), [tr("Godišnji porez"), g.godisnjiPorez, "zb"],
    ...([[tr("Porez plaćen u Hrvatskoj"), -g.predujmovi], [tr("Uračunati inozemni porez"), -g.uracunato]] as [string, number][]).filter(([, c]) => c), [povrat ? tr("Povrat") : tr("Doplata"), Math.abs(g.razlikaPoreza), "zb"],
  ];
  return (
    <>
      <p className="samo-ispis">{tr`Godina ${g.godina}.`}</p>
      {g.upozorenja.length > 0 && <ul className="pitanje upozorenja">{g.upozorenja.map((t) => <li key={t}>{trPoruka(t)}</li>)}</ul>}
      <div className="brojke"><div><strong>{ispisi(g.ukupniDohodak)}</strong>{tr("dohodak")}</div><div><strong>{ispisi(g.godisnjiPorez)}</strong>{tr("godišnji porez")}</div><div><strong>{ispisi(g.predujmovi + g.uracunato)}</strong>{tr("već plaćeno")}</div><div><strong>{ispisi(Math.abs(g.razlikaPoreza))}</strong>{povrat ? tr("procjena povrata") : tr("procjena doplate")}</div></div>
      <h2>{tr("Što treba predati")}</h2>
      {g.prijave.length ? <ul className="redovi">{g.prijave.map((y) => <li key={y.obrazac}><span><strong>{y.obrazac}</strong> <span className="mut">{y.razlozi.map((r) => tr(RAZLOZI_PRIJAVE[r])).join(", ")}</span></span><span>{tr`do ${datum(y.rok)}`}</span></li>)}</ul> : <p>{tr("Ništa. Porezna uprava sama radi godišnji obračun iz podataka koje su poslali isplatitelji.")}</p>}
      <p className="mut razmak">{g.prijave.some((y) => y.obrazac === "ZPP-DOH") ? tr("Olakšice koje su već na poreznoj kartici Porezna uprava zna, pa za njih ZPP-DOH ne treba. Obrasci se predaju u ePorezni, a obrazac iz Alda služi za prijepis.") : ""}{" "}{tr`Privremeno rješenje stiže do 30. lipnja ${g.godina + 1}, a prigovor se podnosi do 31. srpnja.`}</p>
      <h2 className="razmak-gore">{tr("Izračun")}</h2>
      <table className="pozicije"><tbody>{redci.map(([n, c, zb]) => <tr key={n} className={zb}><td>{n}</td><Iznos oznaka={n} c={c} nula /></tr>)}</tbody></table>
      <p className="mut">{g.opcina ? tr`Stope za ${g.opcina.naziv}: ${posto(g.nizaStopa)} i ${posto(g.visaStopa)}.` : <a href={osoba}>{tr("Upišite općinu prebivališta")}</a>} {g.opcina && !povrat && g.razlikaPoreza > 0 && tr`Račun za uplatu poreza: ${g.opcina.racun}. Model i poziv na broj su u rješenju.`}</p>
      {(g.inozemni.length > 0 || g.izuzetiDohodak > 0) && <><h2 className="razmak-gore">{tr("Dohodak iz inozemstva")}</h2>
        {g.inozemni.length > 0 && <table className="stack siroke-oznake"><thead><tr><th>{tr("Država")}</th><th className="n">{tr("Dohodak")}</th><th className="n">{tr("Plaćeni porez")}</th><th className="n">{tr("Najviše se priznaje")}</th><th className="n">{tr("Uračunato")}</th></tr></thead>
          <tbody>{g.inozemni.map((y) => <tr key={y.drzava}><td data-l={tr("Država")}>{drzava(y.drzava)}</td><Iznos oznaka={tr("Dohodak")} c={y.dohodak} nula /><Iznos oznaka={tr("Plaćeni porez")} c={y.porezVani} nula /><Iznos oznaka={tr("Najviše se priznaje")} c={y.najviseUracunato} nula /><Iznos oznaka={tr("Uračunato")} c={y.uracunato} nula /></tr>)}</tbody></table>}
        {g.izuzetiDohodak > 0 && <p>{tr`Izuzeto od poreza u Hrvatskoj: ${ispisi(g.izuzetiDohodak)}.`}</p>}</>}
    </>
  );
}

type Otvoreno = { sto: "primitak" | "clan"; i: number } | { sto: "olaksice" } | null;

export function Primici({ x, dio }: X & { dio: string | undefined }) {
  const godina = godinaDohotka(dio), put = `${x.api}/dohodak/${godina}`, p = usePodaci<Odgovor>(put), s = useSlanje(), [otvoreno, otvori] = useState<Otvoreno>(null), smije = x.tvrtka.razina === "knjizi", zatvori = () => otvori(null);
  const spremi = async (u: UnosDohotka) => { await posalji(put, u); zatvori(); p.osvjezi(); };
  const uredi = (o: Otvoreno, naziv: string) => smije && <td className="n" data-l=""><Radnja ikona="postavke" naziv={naziv} className="uzrub" onClick={() => otvori(o)} /></td>;
  return (
    <>
      <div className="bar"><h1>{tr("Primici i olakšice")}</h1><div className="act bez-ispisa"><Ispis x={x} /><a className="gumb go" href={`#/t/${x.tvrtka.id}/godisnji-porez/${godina}`}>{tr("Godišnji porez")}</a></div></div>
      <Godine x={x} ekran="primici" godina={godina} />
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{({ unos: u, izracun: g }) => {
        const zamijeni = <T,>(r: T[], i: number, n: T | null) => (n === null ? r.filter((_, j) => j !== i) : i < r.length ? r.map((y, j) => (j === i ? n : y)) : [...r, n]);
        const olaksice: [string, string][] = [
          ...(u.datumRodenja ? [[tr("Datum rođenja"), datum(u.datumRodenja)] as [string, string]] : []), ...(u.invalidnost !== "ne" ? [[tr("Invalidnost"), tr(INVALIDNOST[u.invalidnost].naziv)] as [string, string]] : []), ...(u.hrvi ? [[tr("Hrvatski ratni vojni invalid"), `${u.hrvi} %`] as [string, string]] : []),
          ...(u.podrucje ? [[tr("Potpomognuto područje ili Vukovar"), tr("Da")] as [string, string]] : []), ...(u.povratnik ? [[tr("Povratnik iz inozemstva"), drzava(u.povratnik.drzava)] as [string, string]] : []), ...(u.zdravstveno ? [[tr("Plaćeni zdravstveni doprinos"), ispisi(u.zdravstveno)] as [string, string]] : []), ...(u.darovano ? [[tr("Darovanja"), ispisi(u.darovano)] as [string, string]] : []),
        ];
        return (
          <>
            <div className="bar"><h2>{tr("Primici")}</h2>{smije && <div className="act bez-ispisa"><Radnja ikona="nova" className="go nova" naziv={tr("Dodaj primitak")} onClick={() => otvori({ sto: "primitak", i: u.primici.length })} /></div>}</div>
            {otvoreno?.sto === "primitak" && <UnosPrimitka key={otvoreno.i} p={u.primici[otvoreno.i]} zatvori={zatvori} spremi={(n) => spremi({ ...u, primici: zamijeni(u.primici, otvoreno.i, n) })} />}
            {!u.primici.length ? <p className="mut">{tr("Upišite plaću, mirovinu i honorare, domaće i inozemne. Najam, dividende, kamate i kapitalni dobici ne ulaze u godišnji porez. Potvrdu isplatitelja može prenijeti i Claude.")}</p> : (
              <table className="stack siroke-oznake"><thead><tr><th>{tr("Isplatitelj")}</th><th>{tr("Vrsta")}</th><th className="n">{tr("Primitak")}</th><th className="n">{tr("Doprinosi")}</th><th className="n">{tr("Dohodak")}</th><th className="n">{tr("Porez u Hrvatskoj")}</th><th className="n">{tr("Porez u inozemstvu")}</th>{smije && <th />}</tr></thead>
                <tbody>{g.primici.map((y, i) => <tr key={i}><td data-l={tr("Isplatitelj")}>{y.isplatitelj}{y.drzava && <small>{drzava(y.drzava)}{y.metoda === "I" && `, ${tr("izuzeto")}`}</small>}</td><td data-l={tr("Vrsta")}>{tr(VRSTE_PRIMITAKA[y.vrsta].naziv)}</td><Iznos oznaka={tr("Primitak")} c={y.primitak} nula /><Iznos oznaka={tr("Doprinosi")} c={y.doprinosi} /><Iznos oznaka={tr("Dohodak")} c={y.dohodak} nula /><Iznos oznaka={tr("Porez u Hrvatskoj")} c={y.porez} /><Iznos oznaka={tr("Porez u inozemstvu")} c={y.porezVani} />{uredi({ sto: "primitak", i }, tr("Izmijeni"))}</tr>)}</tbody></table>)}

            <div className="bar razmak-gore"><h2>{tr("Uzdržavani članovi")}</h2>{smije && <div className="act bez-ispisa"><Radnja ikona="nova" className="blago" naziv={tr("Dodaj člana")} onClick={() => otvori({ sto: "clan", i: u.uzdrzavani.length })} /></div>}</div>
            {otvoreno?.sto === "clan" && <UnosClana key={otvoreno.i} c={u.uzdrzavani[otvoreno.i]} godina={godina} zatvori={zatvori} spremi={(n) => spremi({ ...u, uzdrzavani: zamijeni(u.uzdrzavani, otvoreno.i, n) })} />}
            {!u.uzdrzavani.length ? <p className="mut">{tr("Nema uzdržavanih članova.")}</p> : (
              <table className="stack"><thead><tr><th>{tr("Ime i prezime")}</th><th>{tr("Mjeseci")}</th><th className="n">{tr("Udio")}</th><th>{tr("Invalidnost")}</th>{smije && <th />}</tr></thead>
                <tbody>{u.uzdrzavani.map((y, i) => <tr key={i}><td data-l={tr("Ime i prezime")}>{y.ime}<small>{y.srodstvo || tr(UZDRZAVANI[y.tko])}</small></td><td data-l={tr("Mjeseci")}>{y.odMjeseca}–{y.doMjeseca}</td><td className="n" data-l={tr("Udio")}>{String(y.udio).replace(".", ",")} %</td><td data-l={tr("Invalidnost")}>{tr(INVALIDNOST[y.invalidnost].naziv)}</td>{uredi({ sto: "clan", i }, tr("Izmijeni"))}</tr>)}</tbody></table>)}

            <div className="bar razmak-gore"><h2>{tr("Olakšice")}</h2>{smije && <div className="act bez-ispisa"><Radnja ikona="ispravi" className="blago" naziv={tr("Uredi olakšice")} onClick={() => otvori({ sto: "olaksice" })} /></div>}</div>
            {otvoreno?.sto === "olaksice" ? <UnosOlaksica u={u} godina={godina} zatvori={zatvori} spremi={spremi} /> : olaksice.length ? <ul className="redovi">{olaksice.map(([n, v]) => <li key={n}><span className="mut">{n}</span><span>{v}</span></li>)}</ul> : <p className="mut">{tr("Datum rođenja, invalidnost, potpomognuto područje, povratak iz inozemstva, darovanja i vlastiti zdravstveni doprinos.")}</p>}
          </>);
      }}</Ucitano>
    </>
  );
}

function UnosPrimitka({ p, zatvori, spremi }: { p?: Primitak; zatvori: () => void; spremi: (n: Primitak | null) => Promise<void> }) {
  const s = useSlanje(), i = p?.ino, [vrsta, uVrstu] = useState<VrstaPrimitka>(p?.vrsta ?? "placa"), [vani, uVani] = useState(!!i), [drz, uDrzavu] = useState(i?.drzava ?? ""), [valuta, uValutu] = useState(i?.valuta ?? "EUR"), [metoda, uMetodu] = useState<Metoda | "">(i?.metoda ?? ""), [potvrda, uPotvrdu] = useState<PotvrdaPoreza>(i?.potvrda ?? "slijedi");
  const savjet = vani && drz ? uobicajenaMetoda(vrsta, drz) : null, u = vani ? valuta : "EUR";
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => {
      let ino: Inozemno | undefined;
      if (vani) {
        if (!drz) throw new Error(tr("Odaberite državu."));
        if (!metoda) throw new Error(tr("Odaberite metodu iz ugovora o izbjegavanju dvostrukog oporezivanja."));
        ino = { drzava: drz, valuta, tecaj: valuta === "EUR" ? 1_000_000 : broj(f.tecaj, tr("Tečaj"), 6), porezVani: broj(f.porezVani, tr("Porez")), potvrda, metoda };
      }
      await spremi({ vrsta, isplatitelj: f.isplatitelj!, primitak: broj(f.primitak, tr("Primitak")), doprinosi: broj(f.doprinosi, tr("Doprinosi")), porez: broj(f.porez, tr("Porez")), ...(ino && { ino }) });
    }); }}>
      <div className="seg"><button type="button" aria-pressed={!vani} onClick={() => uVani(false)}>{tr("Iz Hrvatske")}</button><button type="button" aria-pressed={vani} onClick={() => uVani(true)}>{tr("Iz inozemstva")}</button></div>
      <div className="two"><Izbor naziv={tr("Vrsta primitka")} mogucnosti={izbori(VRSTE_PRIMITAKA)} vrijednost={vrsta} promijeni={(v) => uVrstu(v as VrstaPrimitka)} obavezno /><Polje naziv={tr("Isplatitelj")} name="isplatitelj" defaultValue={p?.isplatitelj} maxLength={200} required /></div>
      {vani && <div className="two"><Izbor naziv={tr("Država")} mogucnosti={DRZAVE_IZBORA()} vrijednost={drz} promijeni={uDrzavu} obavezno /><Polje naziv={tr("Valuta")} value={valuta} maxLength={3} pattern="[A-Z]{3}" title={tr("Tri slova, na primjer USD")} onChange={(e) => uValutu(e.target.value.toUpperCase())} required /></div>}
      <div className="cetiri"><Polje naziv={tr`Bruto primitak, ${u}`} name="primitak" className="desno" inputMode="decimal" defaultValue={upis(p?.primitak)} required /><Polje naziv={tr`Doprinosi iz primitka, ${u}`} name="doprinosi" className="desno" inputMode="decimal" defaultValue={upis(p?.doprinosi)} />
        {vani && <Polje naziv={tr`Porez plaćen u toj državi, ${u}`} name="porezVani" className="desno" inputMode="decimal" defaultValue={upis(i?.porezVani)} />}<Polje naziv={tr("Porez plaćen u Hrvatskoj, EUR")} name="porez" className="desno" inputMode="decimal" defaultValue={upis(p?.porez)} />
        {vani && valuta !== "EUR" && <Polje naziv={tr`Koliko ${valuta} vrijedi 1 euro`} name="tecaj" className="desno" inputMode="decimal" defaultValue={i && i.valuta !== "EUR" ? ispisi(i.tecaj, 6) : ""} required />}</div>
      {vani && valuta !== "EUR" && <p className="mut">{tr("Srednji tečaj HNB-a na dan isplate. Isplate po različitim tečajevima upišite zasebno.")}</p>}
      {vani && <><div className="two"><Izbor naziv={tr("Metoda iz ugovora")} mogucnosti={izbori(METODE)} vrijednost={metoda} promijeni={(v) => uMetodu(v as Metoda)} obavezno /><Izbor naziv={tr("Potvrda inozemnog poreznog tijela")} mogucnosti={izbori(POTVRDE_POREZA)} vrijednost={potvrda} promijeni={(v) => uPotvrdu(v as PotvrdaPoreza)} obavezno /></div>
        <p className="mut">{savjet ? `${tr("U primjerima Porezne uprave za tu državu i vrstu primitka vrijedi:")} ${tr(METODE[savjet]).toLowerCase()}. ` : ""}{tr("Metoda piše u ugovoru o izbjegavanju dvostrukog oporezivanja s tom državom.")} <a href="https://porezna-uprava.gov.hr/hr/ugovori-o-izbjegavanju-dvostrukog-oporezivanja/7559" target="_blank" rel="noreferrer">{tr("Popis ugovora")}</a></p></>}
      {!vani && <p className="mut">{tr("Iznosi su u potvrdi isplatitelja za godinu, a svi zajedno u ePorezni, pod podacima o primicima i porezu iz JOPPD-a.")}</p>}
      <Greska>{s.greska}</Greska>
      <Gumbi s={s} zatvori={zatvori} obrisi={p && (() => spremi(null))} />
    </form>
  );
}

const Gumbi = ({ s, zatvori, obrisi }: { s: ReturnType<typeof useSlanje>; zatvori: () => void; obrisi?: () => Promise<void> }) => (
  <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />{obrisi && <Radnja ikona="prekini" naziv={tr("Obriši")} disabled={s.zauzet} onClick={() => s.salji(obrisi)} />}</div>);
const Mjeseci = ({ od, doMjeseca, imeOd, imeDo }: { od?: number; doMjeseca?: number; imeOd: string; imeDo: string }) => (
  <><Polje naziv={tr("Od mjeseca")} name={imeOd} type="number" min={1} max={12} defaultValue={od ?? 1} required /><Polje naziv={tr("Do mjeseca")} name={imeDo} type="number" min={1} max={12} defaultValue={doMjeseca ?? 12} required /></>);

function UnosClana({ c, godina, zatvori, spremi }: { c?: Uzdrzavani; godina: number; zatvori: () => void; spremi: (n: Uzdrzavani | null) => Promise<void> }) {
  const s = useSlanje(), [tko, uTko] = useState<Uzdrzavani["tko"]>(c?.tko ?? "dijete"), [invalidnost, uInvalidnost] = useState<Invalidnost>(c?.invalidnost ?? "ne"), [udio, uUdio] = useState(c ? String(c.udio).replace(".", ",") : "100");
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(() => spremi({ tko, ime: f.ime!, srodstvo: ili(f.srodstvo), oib: ili(f.oib), odMjeseca: Number(f.od), doMjeseca: Number(f.do), udio: broj(udio, tr("Udio")) / 100, oibDrugog: udio.trim() === "100" ? undefined : ili(f.oibDrugog), invalidnost })); }}>
      <div className="seg">{Object.entries(UZDRZAVANI).map(([v, n]) => <button key={v} type="button" aria-pressed={tko === v} onClick={() => uTko(v as Uzdrzavani["tko"])}>{tr(n)}</button>)}</div>
      <div className="two"><Polje naziv={tr("Ime i prezime")} name="ime" defaultValue={c?.ime} maxLength={100} required /><Polje naziv={tr("Srodstvo")} name="srodstvo" defaultValue={c?.srodstvo} maxLength={50} /></div>
      <div className="cetiri"><Polje naziv={tr("OIB")} name="oib" defaultValue={c?.oib} inputMode="numeric" pattern="\d{11}" title={tr("OIB ima 11 znamenki")} /><Mjeseci od={c?.odMjeseca} doMjeseca={c?.doMjeseca} imeOd="od" imeDo="do" /><Izbor naziv={tr("Invalidnost")} mogucnosti={izbori(INVALIDNOST)} vrijednost={invalidnost} promijeni={(v) => uInvalidnost(v as Invalidnost)} obavezno /></div>
      <div className="cetiri"><Polje naziv={tr("Vaš udio u odbitku, %")} className="desno" inputMode="decimal" value={udio} onChange={(e) => uUdio(e.target.value)} required />{udio.trim() !== "100" && <Polje naziv={tr("OIB osobe s kojom dijelite")} name="oibDrugog" defaultValue={c?.oibDrugog} inputMode="numeric" pattern="\d{11}" title={tr("OIB ima 11 znamenki")} />}</div>
      <p className="mut">{tr`Djecu upišite redom od prvog, jer odbitak raste sa svakim sljedećim. Član se može uzdržavati ako njegovi primici u godini ne prelaze ${ispisi(najviseUzdrzavani(godina))} eura. Dječji doplatak, stipendije i socijalne potpore u to se ne broje.`}</p>
      <Greska>{s.greska}</Greska>
      <Gumbi s={s} zatvori={zatvori} obrisi={c && (() => spremi(null))} />
    </form>
  );
}

function UnosOlaksica({ u, godina, zatvori, spremi }: { u: UnosDohotka; godina: number; zatvori: () => void; spremi: (n: UnosDohotka) => Promise<void> }) {
  const s = useSlanje(), [invalidnost, uInvalidnost] = useState<Invalidnost>(u.invalidnost), [podrucje, uPodrucje] = useState(u.podrucje), [povratnik, uPovratnika] = useState(!!u.povratnik), [drz, uDrzavu] = useState(u.povratnik?.drzava ?? "");
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => {
      if (povratnik && !drz) throw new Error(tr("Odaberite državu."));
      const { povratnik: _, hrvi: __, datumRodenja: ___, invalidnostOd: _1, invalidnostDo: _2, podrucjeOd: _3, podrucjeDo: _4, ...ostalo } = u;
      await spremi({ ...ostalo, datumRodenja: ili(f.datumRodenja), invalidnost, ...(invalidnost !== "ne" && { invalidnostOd: Number(f.invalidnostOd), invalidnostDo: Number(f.invalidnostDo) }), hrvi: f.hrvi ? Number(f.hrvi) : undefined, podrucje, ...(podrucje && { podrucjeOd: Number(f.podrucjeOd), podrucjeDo: Number(f.podrucjeDo) }),
        ...(povratnik && { povratnik: { drzava: drz, od: f.povratnikOd!, do: f.povratnikDo! } }), zdravstveno: broj(f.zdravstveno, tr("Zdravstveni doprinos")), darovano: broj(f.darovano, tr("Darovanja")), napomena: ili(f.napomena) });
    }); }}>
      <div className="cetiri"><Polje naziv={tr("Datum rođenja")} name="datumRodenja" type="date" defaultValue={u.datumRodenja} max={`${godina}-12-31`} /><Izbor naziv={tr("Invalidnost")} mogucnosti={izbori(INVALIDNOST)} vrijednost={invalidnost} promijeni={(v) => uInvalidnost(v as Invalidnost)} obavezno />{invalidnost !== "ne" && <Mjeseci od={u.invalidnostOd} doMjeseca={u.invalidnostDo} imeOd="invalidnostOd" imeDo="invalidnostDo" />}
        <Polje naziv={tr("HRVI, postotak invalidnosti")} name="hrvi" type="number" min={0} max={100} defaultValue={u.hrvi} /></div>
      <p className="mut">{tr`Za ${godina}. na plaću ne plaća porez po nižoj stopi tko je rođen ${godina - 25}. ili kasnije, a pola plaća tko je rođen od ${godina - 30}. do ${godina - 26}.`}</p>
      <label className="kvacica"><input type="checkbox" checked={podrucje} onChange={(e) => uPodrucje(e.target.checked)} /> {tr("Prebivam i boravim na potpomognutom području I. skupine ili u Vukovaru")}</label>
      {podrucje && <div className="cetiri"><Mjeseci od={u.podrucjeOd} doMjeseca={u.podrucjeDo} imeOd="podrucjeOd" imeDo="podrucjeDo" /></div>}
      <label className="kvacica"><input type="checkbox" checked={povratnik} onChange={(e) => uPovratnika(e.target.checked)} /> {tr("Vratio sam se nakon najmanje dvije godine neprekidnog boravka u inozemstvu, prije najviše pet godina")}</label>
      {povratnik && <div className="cetiri"><Izbor naziv={tr("Država")} mogucnosti={DRZAVE_IZBORA()} vrijednost={drz} promijeni={uDrzavu} obavezno /><Polje naziv={tr("Boravak od")} name="povratnikOd" type="date" defaultValue={u.povratnik?.od} required /><Polje naziv={tr("Boravak do")} name="povratnikDo" type="date" defaultValue={u.povratnik?.do} required /></div>}
      <div className="cetiri"><Polje naziv={tr("Zdravstveni doprinos koji ste sami platili")} name="zdravstveno" className="desno" inputMode="decimal" defaultValue={upis(u.zdravstveno)} /><Polje naziv={tr("Darovanja za opće dobro")} name="darovano" className="desno" inputMode="decimal" defaultValue={upis(u.darovano)} /></div>
      <Polje naziv={tr("Napomena")} name="napomena" defaultValue={u.napomena} maxLength={500} />
      <Greska>{s.greska}</Greska>
      <Gumbi s={s} zatvori={zatvori} />
    </form>
  );
}
