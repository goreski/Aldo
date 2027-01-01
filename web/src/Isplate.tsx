import { Fragment, useState } from "react";
import { crtezBarkoda, nalogZaOsobu } from "../../src/barkod.ts";
import {
  imaDoprinose, type IznosiIsplate, izracunajIsplatu, jeDobit, type KontaIsplata, NAPOMENE_ISPLATA, NAZIVI_KONTA_ISPLATA, type OdabranaKonta, OZNAKE_DJELA, type OznakaDjela, podijeliPoUdjelima, pozivPlatitelja, type PrimateljIsplate, type RedIsplate, STOPA_DO, STOPA_OD, type StanjeNapojnica, VRSTE_ISPLATA, type VrstaIsplate,
} from "../../src/isplate.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import { oznakaIzvjesca } from "../../src/joppd.ts";
import type { Stavka } from "../../src/knjige.ts";
import { NAPOJNICA_BEZ_POREZA, type Uloga, ULOGE } from "../../src/place.ts";
import type { Postavke } from "../../src/racuni.ts";
import { ZADANA_ISPLATA } from "../../src/zadanaKonta.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Ikona, Iznos, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { type Kontekst, OUobicajenima, Stavke, uIzbor, uobicajena } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr, trPoruka } from "./jezik.ts";
import { danas, datum, odgovara } from "./oblik.ts";
import { iznosPolja } from "./Place.tsx";
import { usePamti, vratiSeNa, zamijeni } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
interface Redak { id: string; vrsta: VrstaIsplate; osnova: string; datum: string; datumIsplate: string; primatelja: number; predlozio: string; odAgenta: boolean; temeljnica: string | null; storniran: boolean; ukupno: IznosiIsplate | null }
interface Pregled {
  id: string; verzija: number; vrsta: VrstaIsplate; datum: string; datumIsplate: string; osnova: string; oznaka?: OznakaDjela; gotovina?: boolean; predlozio: string; odAgenta: boolean; temeljnica: string | null; storniran: boolean;
  napomena: string; ukupno: IznosiIsplate | null; nedostaje: string[]; upozorenja: string[]; stavke: Stavka[] | null; redovi: (RedIsplate & { iznosi: IznosiIsplate | null; osoba: PrimateljIsplate })[];
}
interface Primatelj { id: string; sifra: string; ime: string; uloge: Uloga[]; imaIban: boolean; imaOpcinu: boolean; zaposlen: boolean; napojnice: Record<string, { isplaceno: number; kodDrugih: number }>; stopa?: number; drugiStup?: boolean }

const vrsteZa = (x: Kontekst) => (Object.keys(VRSTE_ISPLATA) as VrstaIsplate[]).filter((v) => x.tvrtka.vrsta !== "proracunski" || !jeDobit(v));
const putIsplata = (x: Kontekst) => `#/t/${x.tvrtka.id}/isplate`;

export function Isplate({ x }: X) {
  const p = usePodaci<Redak[]>(`${x.api}/isplate`), smije = x.tvrtka.razina === "knjizi", put = putIsplata(x), [trazi, postavi] = usePamti("trazi", "");
  const poredak = useRedoslijed((r: Redak) => ({ isplata: r.datumIsplate, vrsta: tr(VRSTE_ISPLATA[r.vrsta].naziv), bruto: r.ukupno?.bruto, neto: r.ukupno?.neto }), "-isplata");
  return (
    <>
      <div className="bar"><h1>{tr("Dobit i honorari")}</h1><div className="act bez-ispisa"><input className="trazi" type="search" placeholder={tr("Traži osnovu ili vrstu")} aria-label={tr("Traži isplatu")} value={trazi} onChange={(e) => postavi(e.target.value)} />
        {smije && <a className="iko" href={`${put}/postavke`} aria-label={tr("Konta za isplate")}><Ikona ime="postavke" /><span className="tip" aria-hidden="true">{tr("Konta za isplate")}</span></a>}<Ispis x={x} />{smije && <Veza ikona="nova" className="go" naziv={tr("Nova isplata")} href={`${put}/nova`} />}</div></div>
      <Ucitano p={p}>{(svi) => {
        const r = svi.filter((i) => odgovara(`${tr(VRSTE_ISPLATA[i.vrsta].naziv)} ${i.osnova}`, trazi));
        return !r.length ? <p className="mut">{svi.length ? tr("Nema takve isplate.") : x.tvrtka.vrsta === "proracunski" ? tr("Ovdje isplaćujete ugovore o djelu, autorske honorare i naknade. Primatelj ne mora biti zaposlen, a Aldo pripremi i JOPPD.") : tr("Ovdje isplaćujete dobit vlasnicima, ugovore o djelu, autorske honorare, naknade i napojnice. Primatelj ne mora biti zaposlen, a Aldo pripremi i JOPPD.")}</p> : (
          <table className="stack"><thead><tr><Stupac r={poredak} po="isplata">{tr("Isplata")}</Stupac><Stupac r={poredak} po="vrsta">{tr("Vrsta")}</Stupac><th>{tr("Stanje")}</th><th className="n">{tr("Primatelja")}</th><Stupac r={poredak} po="bruto" n>{tr("Bruto")}</Stupac><Stupac r={poredak} po="neto" n>{tr("Neto")}</Stupac></tr></thead>
            <tbody>{poredak.slozi(r).map((i) => <tr key={i.id}><td data-l={tr("Isplata")}><a href={`${put}/${i.id}`}>{datum(i.datumIsplate)}</a></td><td data-l={tr("Vrsta")}>{tr(VRSTE_ISPLATA[i.vrsta].naziv)}<small>{i.osnova}</small></td>
              <td data-l={tr("Stanje")}>{i.storniran ? <span className="mut">{tr("Stornirano")}</span> : i.temeljnica ? tr`Temeljnica ${i.temeljnica}` : <span className="istaknuto">{tr("Nacrt")}{i.odAgenta && `, ${i.predlozio}`}</span>}</td><td className="n" data-l={tr("Primatelja")}>{i.primatelja}</td>
              <Iznos oznaka={tr("Bruto")} c={i.ukupno?.bruto ?? 0} /><Iznos oznaka={tr("Neto")} c={i.ukupno?.neto ?? 0} /></tr>)}</tbody></table>);
      }}</Ucitano>
    </>
  );
}

interface RedUnosa { radnikId: string; udio: string; iznos: string; stopa: string; drugiStup?: boolean; kodDrugih: string }
const PRAZAN: RedUnosa = { radnikId: "", udio: "", iznos: "", stopa: "", kodDrugih: "" };
const uRed = (r: RedIsplate): RedUnosa => ({ radnikId: r.radnikId, udio: "", iznos: ispisi(r.iznos), stopa: r.stopa === undefined ? "" : ispisi(r.stopa, 2, 0), drugiStup: r.drugiStup, kodDrugih: r.kodDrugih ? ispisi(r.kodDrugih) : "" });

export function NovaIsplata({ x, uzor }: X & { uzor?: string }) {
  const p = usePodaci<Pregled>(uzor ? `${x.api}/isplate/isplata/${uzor}` : null);
  return (
    <>
      <div className="bar"><h1>{tr("Nova isplata")}</h1></div>
      {uzor ? <Ucitano p={p}>{(d) => <UnosIsplate x={x} d={d} kopija />}</Ucitano> : <UnosIsplate x={x} />}
    </>
  );
}

function UnosIsplate({ x, d, kopija, gotovo }: X & { d?: Pregled; kopija?: boolean; gotovo?: () => void }) {
  const osobe = usePodaci<Primatelj[]>(`${x.api}/isplate/osobe`), stanje = usePodaci<StanjeNapojnica>(`${x.api}/isplate/napojnice`), s = useSlanje(), put = putIsplata(x), mijenja = d && !kopija;
  const [vrsta, odaberi] = useState<VrstaIsplate>(d?.vrsta ?? vrsteZa(x)[0]!), [oznaka, oznaci] = useState<OznakaDjela>(d?.oznaka ?? "4030"), [osnova, postaviOsnovu] = useState(d?.osnova ?? ""), [unos, postaviUnos] = useState<RedIsplate["unos"]>(d?.redovi[0]?.unos ?? "bruto");
  const [dan, postaviDan] = useState(mijenja ? d.datum : danas()), [isplata, postaviIsplatu] = useState(mijenja ? d.datumIsplate : danas()), [ukupno, postaviUkupno] = useState(""), [redovi, postavi] = useState<RedUnosa[]>(d?.redovi.map(uRed) ?? [PRAZAN]), [gotovina, uGotovini] = useState(d?.gotovina ?? false);
  const dobit = jeDobit(vrsta), napojnica = vrsta === "napojnica", doprinosi = imaDoprinose(vrsta), dijeli = dobit || napojnica, godina = isplata.slice(0, 4);
  const podijeli = (r: RedUnosa[], sve = ukupno, jednako = napojnica) => {
    const c = procitaj(sve), upisani = r.map((y) => procitaj(y.udio, 4) ?? 0), u = jednako && !upisani.some(Boolean) ? r.map(() => 1) : upisani;
    if (!c || !u.some(Boolean)) return r;
    const iznosi = podijeliPoUdjelima(c, u);
    return r.map((y, i) => (u[i] ? { ...y, iznos: ispisi(iznosi[i]!) } : y));
  };
  const red = (i: number, u: Partial<RedUnosa> | null) => { const novi = u ? redovi.map((y, j) => (j === i ? { ...y, ...u } : y)) : redovi.filter((_, j) => j !== i); postavi(dijeli && (!u || "udio" in u) ? podijeli(novi) : novi); };
  const udjela = redovi.reduce((a, r) => a + (procitaj(r.udio, 4) ?? 0), 0);
  const racunaj = (r: RedUnosa): IznosiIsplate | null => {
    try { return izracunajIsplatu(vrsta, { radnikId: r.radnikId, unos, iznos: procitaj(r.iznos) ?? 0, ...(doprinosi && { stopa: r.stopa ? procitaj(r.stopa) ?? undefined : undefined, drugiStup: r.drugiStup }), ...(napojnica && { kodDrugih: procitaj(r.kodDrugih) ?? 0 }) }, isplata, osobe.podaci?.find((o) => o.id === r.radnikId)?.napojnice[godina]?.isplaceno); } catch { return null; }
  };
  const promijeniVrstu = (v: VrstaIsplate) => {
    odaberi(v);
    if (v !== "napojnica") return;
    postaviUnos("bruto");
    if (!osnova) postaviOsnovu(tr("Interni akt o raspodjeli napojnica"));
    if (redovi.some((r) => r.radnikId || r.iznos) || ukupno) return;
    const zaposleni = (osobe.podaci ?? []).filter((o) => o.zaposlen), sve = stanje.podaci?.zaIsplatu ? ispisi(stanje.podaci.zaIsplatu) : "";
    postaviUkupno(sve);
    if (zaposleni.length) postavi(podijeli(zaposleni.map((o) => ({ ...PRAZAN, ...stope(o), radnikId: o.id, kodDrugih: kodDrugih(o) })), sve, true));
  };
  const stope = (o?: Primatelj) => ({ stopa: o?.stopa === undefined ? "" : ispisi(o.stopa, 2, 0), drugiStup: o?.drugiStup });
  const kodDrugih = (o?: Primatelj) => { const c = o?.napojnice[godina]?.kodDrugih; return c ? ispisi(c) : ""; };
  const spremi = () => s.salji(async () => {
    if (redovi.some((r) => !r.radnikId)) throw new Error(tr("Odaberite osobu u svakom retku."));
    const { id } = await posalji<{ id: string }>(`${x.api}/isplate`, {
      id: mijenja ? d.id : undefined, vrsta, osnova, oznaka: vrsta === "djelo" ? oznaka : undefined, gotovina: napojnica && gotovina ? true : undefined, datum: dan, datumIsplate: isplata, unos: napojnica ? "bruto" : unos,
      redovi: redovi.map((r) => ({ radnikId: r.radnikId, iznos: iznosPolja(r.iznos, tr("Iznos")), ...(doprinosi && { stopa: r.stopa ? iznosPolja(r.stopa, tr("Stopu poreza")) : undefined, drugiStup: r.drugiStup }), ...(napojnica && { kodDrugih: r.kodDrugih ? iznosPolja(r.kodDrugih, tr("Primljeno kod drugih")) : 0 }) })),
    });
    if (gotovo) gotovo(); else zamijeni(`${put}/${id}`);
  });
  return (
    <Ucitano p={osobe}>{(o) => !o.length ? <p>{tr("Prvo dodajte osobu kojoj isplaćujete. Ne mora biti zaposlena.")} <a href={`#/t/${x.tvrtka.id}/osobe/novi`}>{tr("Nova osoba")}</a></p> : (
      <form className="obrazac" onSubmit={(e) => { e.preventDefault(); spremi(); }}>
        <div className="seg vise">{vrsteZa(x).map((v) => <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => promijeniVrstu(v)}>{tr(VRSTE_ISPLATA[v].naziv)}</button>)}</div>
        <p className="mut">{tr(NAPOMENE_ISPLATA[vrsta])}</p>
        {napojnica && !!stanje.podaci && <p role="status">{tr`Uz račune upisano: ${ispisi(stanje.podaci.primljeno)} EUR. Isplaćeno: ${ispisi(stanje.podaci.isplaceno)} EUR. Za isplatu: ${ispisi(stanje.podaci.zaIsplatu)} EUR.`}</p>}
        {vrsta === "djelo" && <Izbor naziv={tr("Vrsta posla za JOPPD")} vrijednost={oznaka} mogucnosti={Object.entries(OZNAKE_DJELA).map(([id, n]) => ({ id, naziv: `${id} ${tr(n)}` }))} promijeni={(v) => oznaci(v as OznakaDjela)} />}
        <Polje naziv={dijeli ? tr("Odluka na kojoj se isplata temelji") : tr("Ugovor ili odluka na kojoj se isplata temelji")} value={osnova} maxLength={300} onChange={(e) => postaviOsnovu(e.target.value)} required />
        <div className="cetiri"><Polje naziv={tr("Datum knjiženja")} type="date" value={dan} max={isplata} onChange={(e) => postaviDan(e.target.value)} required /><Polje naziv={tr("Datum isplate")} type="date" value={isplata} onChange={(e) => { postaviIsplatu(e.target.value); if (e.target.value && e.target.value < dan) postaviDan(e.target.value); }} required />
          {napojnica ? <div><span className="naslov">{tr("Isplata")}</span><div className="seg">{([[false, tr("Na račun")], [true, tr("U gotovini")]] as const).map(([v, n]) => <button key={n} type="button" aria-pressed={gotovina === v} onClick={() => uGotovini(v)}>{n}</button>)}</div></div>
          : <div><span className="naslov">{tr("Iznosi su")}</span><div className="seg">{(["bruto", "neto"] as const).map((v) => <button key={v} type="button" aria-pressed={unos === v} onClick={() => postaviUnos(v)}>{v === "bruto" ? tr("Bruto") : tr("Neto")}</button>)}</div></div>}
          {dijeli && <Polje naziv={napojnica ? tr("Ukupno za podjelu") : tr("Ukupno, za podjelu po udjelima")} className="desno" inputMode="decimal" value={ukupno} placeholder={tr("Nije obavezno")} aria-invalid={procitaj(ukupno) === null} onChange={(e) => { postaviUkupno(e.target.value); postavi(podijeli(redovi, e.target.value)); }} />}</div>
        <div className="uredu"><h2>{tr("Primatelji")}</h2><Radnja ikona="nova" naziv={tr("Dodaj primatelja")} onClick={() => postavi([...redovi, PRAZAN])} /></div>
        {redovi.map((r, i) => { const tko = o.find((y) => y.id === r.radnikId), z = racunaj(r); return (
          <div key={i} className="primatelj">
            <div className="dio"><Izbor obavezno naziv={tr("Osoba")} vrijednost={r.radnikId} mogucnosti={o.filter((y) => y.id === r.radnikId || !redovi.some((q) => q.radnikId === y.id)).map((y) => ({ id: y.id, naziv: y.ime, opis: [y.sifra, ...y.uloge.map((u) => tr(ULOGE[u]))].join(", ") }))}
              promijeni={(id) => { const y = o.find((q) => q.id === id); red(i, { radnikId: id, kodDrugih: kodDrugih(y), ...stope(y) }); }} />
              {dijeli && ukupno && <Polje naziv={napojnica ? tr("Udio ili sati") : tr("Udio, %")} placeholder={napojnica ? tr("Jednako") : undefined} className="desno" inputMode="decimal" value={r.udio} aria-invalid={procitaj(r.udio, 4) === null} onChange={(e) => red(i, { udio: e.target.value })} />}
              <Polje naziv={napojnica ? tr("Napojnica") : unos === "bruto" ? tr("Bruto") : tr("Neto")} className="desno" inputMode="decimal" value={r.iznos} aria-invalid={procitaj(r.iznos) === null} onChange={(e) => red(i, { iznos: e.target.value, ...(r.udio && { udio: "" }) })} required />
              {napojnica && <Polje naziv={tr("Primljeno kod drugih")} className="desno" inputMode="decimal" value={r.kodDrugih} placeholder={tr("Nije obavezno")} aria-invalid={procitaj(r.kodDrugih) === null} onChange={(e) => red(i, { kodDrugih: e.target.value })} />}
              {redovi.length > 1 && <Radnja ikona="prekini" naziv={tr("Ukloni primatelja")} className="krajnji" onClick={() => red(i, null)} />}</div>
            {doprinosi && <div className="dio"><Polje naziv={tr("Niža stopa poreza, %")} className="desno" inputMode="decimal" value={r.stopa} placeholder={`${STOPA_OD / 100} – ${STOPA_DO / 100}`} aria-invalid={procitaj(r.stopa) === null} onChange={(e) => red(i, { stopa: e.target.value })} />
              <div><span className="naslov">{tr("Mirovinsko")}</span><div className="seg">{([[true, tr("I. i II. stup")], [false, tr("Samo I. stup")]] as const).map(([v, n]) => <button key={n} type="button" aria-pressed={r.drugiStup === v} onClick={() => red(i, { drugiStup: v })}>{n}</button>)}</div></div></div>}
            {z && <p className="mut" role="status">{napojnica ? tr`Bez poreza ${ispisi(z.neoporezivo ?? 0)}, oporezivo ${ispisi(z.dohodak)}, porez ${ispisi(z.porez)}, za isplatu ${ispisi(z.neto)}` : dobit ? tr`Bruto ${ispisi(z.bruto)}, porez ${ispisi(z.porez)}, neto ${ispisi(z.neto)}` : tr`Bruto ${ispisi(z.bruto)}, doprinosi iz ${ispisi(z.mio1 + z.mio2)}, porez ${ispisi(z.porez)}, neto ${ispisi(z.neto)}, ukupni trošak ${ispisi(z.trosak)}`}</p>}
            {tko && ((!tko.imaIban && !(napojnica && gotovina)) || !tko.imaOpcinu) && <p className="istaknuto">{napojnica && gotovina ? tr("Osoba nema općinu prebivališta.") : !tko.imaIban && !tko.imaOpcinu ? tr("Osoba nema IBAN ni općinu prebivališta.") : !tko.imaIban ? tr("Osoba nema IBAN.") : tr("Osoba nema općinu prebivališta.")} <a href={`#/t/${x.tvrtka.id}/osobe/${tko.id}`}>{tr("Dopuni podatke osobe")}</a></p>}
          </div>); })}
        {dobit && !!ukupno && udjela > 0 && udjela !== 1_000_000 && <p className="istaknuto">{tr`Udjeli zajedno iznose ${ispisi(udjela, 4, 0)} %. Ukupan iznos podijeljen je razmjerno.`}</p>}
        {napojnica && <p className="mut">{tr`Neoporezivi iznos od ${ispisi(NAPOJNICA_BEZ_POREZA)} EUR vrijedi za sve isplatitelje zajedno. Osoba koja napojnice prima i drugdje daje vam pisanu izjavu, a taj iznos upišite u polje Primljeno kod drugih.`}</p>}
        {doprinosi && <p className="mut">{tr("Stopu određuje općina ili grad prebivališta primatelja. Aldo je upiše prema podacima osobe.")}</p>}
        <p className="mut">{tr("Nema osobe na popisu?")} <a href={`#/t/${x.tvrtka.id}/osobe/novi`}>{tr("Nova osoba")}</a></p>
        <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi nacrt")}</button>{gotovo ? <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={gotovo} /> : <Veza ikona="prekini" naziv={tr("Odustani")} href={put} />}</div>
      </form>)}</Ucitano>
  );
}

export function EkranIsplate({ x, id }: X & { id: string }) {
  const p = usePodaci<Pregled>(`${x.api}/isplate/isplata/${id}`), s = useSlanje(), [uredi, uredjuj] = useState(false), [otvoren, otvori] = useState<string | null>(null), smije = x.tvrtka.razina === "knjizi", put = putIsplata(x), nazivi = new Map(x.konta.map((k) => [k.broj, k.naziv]));
  return (
    <Ucitano p={p}>{(d) => {
      const nacrt = !d.temeljnica, doprinosi = imaDoprinose(d.vrsta), napojnica = d.vrsta === "napojnica", z = d.ukupno;
      return (
        <>
          <div className="bar"><h1>{tr(VRSTE_ISPLATA[d.vrsta].naziv)}</h1><div className="act bez-ispisa">
            {d.storniran && <span className="mut">{tr("Stornirano")}</span>}
            {nacrt && smije && <><Radnja ikona="postavke" naziv={tr("Izmijeni nacrt")} aria-expanded={uredi} onClick={() => uredjuj(!uredi)} /><Radnja ikona="prekini" naziv={tr("Obriši nacrt")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/isplate/isplata/${id}/obrisi`); vratiSeNa(put); })} /></>}
            <Ispis x={x} />
            {!nacrt && smije && <a className="gumb" href={`${put}/kopija:${id}`}>{tr("Nova s istim podacima")}</a>}
            {!nacrt && !d.storniran && <a className="gumb go" href={`#/t/${x.tvrtka.id}/place/joppd:${d.datumIsplate}`}>{tr("JOPPD")}</a>}</div></div>
          {nacrt && <p className="mut razmak">{tr("Nacrt,")} {d.odAgenta ? tr`predložio ${d.predlozio}` : tr`spremio korisnik ${d.predlozio}`}{tr(". Ništa još nije proknjiženo.")}</p>}
          <Greska>{s.greska}</Greska>
          {uredi && nacrt ? <UnosIsplate x={x} d={d} gotovo={() => { uredjuj(false); p.osvjezi(); }} /> : <>
            <ul className="redovi razmak">{([[tr("Osnova"), d.osnova], [tr("Datum knjiženja"), datum(d.datum)], [tr("Datum isplate"), datum(d.datumIsplate)], [tr("Isplata"), !napojnica ? "" : d.gotovina ? tr("U gotovini") : tr("Na račun")], [tr("Vrsta posla za JOPPD"), d.oznaka ? `${d.oznaka} ${tr(OZNAKE_DJELA[d.oznaka])}` : ""]] as const).filter(([, v]) => v).map(([n, v]) => <li key={n}><span className="mut">{n}</span><span>{v}</span></li>)}</ul>
            {z && <div className="brojke"><div><strong>{ispisi(z.bruto)}</strong>{napojnica ? tr("napojnice") : tr("bruto")}</div>{napojnica && <div><strong>{ispisi(z.neoporezivo ?? 0)}</strong>{tr("bez poreza")}</div>}{doprinosi && <div><strong>{ispisi(z.mio1 + z.mio2)}</strong>{tr("doprinosi iz")}</div>}<div><strong>{ispisi(z.porez)}</strong>{tr("porez")}</div><div><strong>{ispisi(z.neto)}</strong>{tr("neto za isplatu")}</div>{doprinosi && <div><strong>{ispisi(z.trosak)}</strong>{tr("ukupni trošak")}</div>}</div>}
            {nacrt && <p className="mut razmak">{tr(d.napomena)}</p>}
            {[...d.nedostaje, ...d.upozorenja].map((u) => <p key={u} className="istaknuto">{trPoruka(u)}.</p>)}
            <table className="stack razmak-gore"><thead><tr><th>{tr("Primatelj")}</th><th className="n">{napojnica ? tr("Napojnica") : tr("Bruto")}</th>{napojnica && <th className="n">{tr("Bez poreza")}</th>}{doprinosi && <><th className="n">{tr("Doprinosi iz")}</th></>}<th className="n">{tr("Porez")}</th><th className="n">{tr("Neto")}</th>{doprinosi && <th className="n">{tr("Doprinosi na")}</th>}</tr></thead>
              <tbody>{d.redovi.map((r) => <Fragment key={r.radnikId}>
                <tr><td data-l={tr("Primatelj")}><button type="button" className="lnk" aria-expanded={otvoren === r.radnikId} onClick={() => otvori(otvoren === r.radnikId ? null : r.radnikId)}>{r.osoba.prezime} {r.osoba.ime}</button>{!d.gotovina && <small>{r.osoba.iban ?? tr("bez IBAN-a")}</small>}</td>
                  <Iznos oznaka={napojnica ? tr("Napojnica") : tr("Bruto")} c={r.iznosi?.bruto ?? 0} />{napojnica && <Iznos oznaka={tr("Bez poreza")} c={r.iznosi?.neoporezivo ?? 0} />}{doprinosi && <Iznos oznaka={tr("Doprinosi iz")} c={(r.iznosi?.mio1 ?? 0) + (r.iznosi?.mio2 ?? 0)} />}<Iznos oznaka={tr("Porez")} c={r.iznosi?.porez ?? 0} /><Iznos oznaka={tr("Neto")} c={r.iznosi?.neto ?? 0} />{doprinosi && <Iznos oznaka={tr("Doprinosi na")} c={r.iznosi?.zdravstveno ?? 0} />}</tr>
                {otvoren === r.radnikId && <tr className="detalj bez-ispisa"><td colSpan={doprinosi ? 6 : napojnica ? 5 : 4}>{r.iznosi && <Izracun vrsta={d.vrsta} r={r} z={r.iznosi} />}{!d.storniran && r.iznosi && <NalogZaPlacanje x={x} d={d} r={r} z={r.iznosi} />}</td></tr>}</Fragment>)}</tbody></table>
            <section className="razmak-gore bez-ispisa"><h2 className="razmak-gore">{tr("Knjiženje")}{d.temeljnica && tr`, temeljnica ${d.temeljnica}`}</h2>
              {d.stavke ? <Stavke stavke={d.stavke} nazivi={nazivi} /> : z && <p className="mut">{tr("Prvo odaberite")} <a href={`${put}/postavke`}>{tr("konta za isplate")}</a>.</p>}</section>
            {nacrt && smije && z && d.stavke && <div className="act razmak-gore bez-ispisa"><button type="button" className="go" disabled={s.zauzet || d.nedostaje.length > 0} onClick={() => s.salji(async () => { await posalji(`${x.api}/isplate/isplata/${id}/proknjizi`, { verzija: d.verzija, trosak: z.trosak, neto: z.neto }); p.osvjezi(); x.osvjezi(); })}>{tr("Proknjiži isplatu")}</button><span className="mut">{napojnica ? tr("Nakon toga može se izraditi JOPPD. Za napojnice se predaje do 15. u idućem mjesecu.") : tr("Nakon toga može se izraditi JOPPD. Predaje se na dan isplate ili idući radni dan.")}</span></div>}
          </>}
        </>
      );
    }}</Ucitano>
  );
}

function Izracun({ vrsta, r, z }: { vrsta: VrstaIsplate; r: RedIsplate; z: IznosiIsplate }) {
  const redovi: [string, number, boolean?][] = vrsta === "napojnica"
    ? [[tr("Napojnica"), z.bruto, true], [tr("Bez poreza"), z.neoporezivo ?? 0, true], [tr("Primljeno kod drugih"), r.kodDrugih ?? 0], [tr("Oporezivo"), z.dohodak], [tr("Porez na dohodak 20 %"), z.porez], [tr("Za isplatu"), z.neto, true]]
    : jeDobit(vrsta)
    ? [[tr("Bruto"), z.bruto, true], [tr("Porez na dohodak od kapitala 12 %"), z.porez], [tr("Za isplatu"), z.neto, true]]
    : [[tr("Bruto"), z.bruto, true], [tr("Izdatak autora 30 %"), z.izdatak], [tr`Mirovinsko, I. stup ${r.drugiStup ? "7,5" : "10"} %`, z.mio1], [tr("Mirovinsko, II. stup 2,5 %"), z.mio2], [tr("Dohodak"), z.dohodak], [tr`Porez na dohodak ${ispisi(r.stopa!, 2, 0)} %`, z.porez], [tr("Za isplatu"), z.neto, true], [tr("Zdravstveno na primitak 7,5 %"), z.zdravstveno], [tr("Ukupni trošak"), z.trosak, true]];
  return <ul className="redovi">{redovi.filter(([, c, uvijek]) => c || uvijek).map(([n, c, glavno]) => <li key={n}><span className={glavno ? "" : "mut"}>{n}</span><span>{ispisi(c)}</span></li>)}</ul>;
}

function NalogZaPlacanje({ x, d, r, z }: X & { d: Pregled; r: Pregled["redovi"][number]; z: IznosiIsplate }) {
  const t = usePodaci<Postavke | null>(`${x.api}/postavke`), v = VRSTE_ISPLATA[d.vrsta], opis = `${v.naziv} ${datum(d.datumIsplate)}`, iznos = d.gotovina ? z.neto - (z.neoporezivo ?? 0) : z.neto;
  if (!t.podaci || !r.osoba.iban || !iznos) return null;
  const nalog = nalogZaOsobu(t.podaci, r.osoba, iznos, v.namjena, opis), slika = nalog && crtezBarkoda(nalog), poziv = d.vrsta === "napojnica" && !z.porez ? null : pozivPlatitelja(d.vrsta, t.podaci.oib, oznakaIzvjesca(d.datumIsplate));
  return (
    <section className="razmak-gore"><h2>{tr("Nalog za plaćanje")}</h2>
      <ul className="redovi razmak">{([[tr("IBAN"), r.osoba.iban], [tr("Iznos"), `${ispisi(iznos)} EUR`], [tr("Opis"), opis], [tr("Poziv na broj platitelja"), poziv]] as const).filter(([, y]) => y).map(([n, y]) => <li key={n}><span className="mut">{n}</span><span>{y}</span></li>)}</ul>
      {poziv && <p className="mut">{d.vrsta === "napojnica" ? tr("Poziv na broj platitelja propisan je za oporezivu napojnicu, a barkod ga ne prenosi. Upišite ga u banci.") : tr("Poziv na broj platitelja propisan je za isplatu dohotka od kapitala, a barkod ga ne prenosi. Upišite ga u banci.")}</p>}
      {slika && <div className="barkod razmak-gore" role="img" aria-label={tr("Barkod za plaćanje")} style={{ width: `${slika.sirinaMm}mm` }} dangerouslySetInnerHTML={{ __html: slika.svg }} />}
    </section>
  );
}

export function PostavkeIsplata({ x }: X) {
  const p = usePodaci<KontaIsplata | null>(`${x.api}/isplate/postavke`);
  return (
    <>
      <div className="bar"><h1>{tr("Konta za isplate")}</h1></div>
      <Ucitano p={p}>{(d) => <ObrazacKonta x={x} staro={d} />}</Ucitano>
    </>
  );
}

function ObrazacKonta({ x, staro }: X & { staro: KontaIsplata | null }) {
  const s = useSlanje(), [k, promijeni] = useState<Partial<KontaIsplata>>(staro ?? uobicajena(x, ZADANA_ISPLATA)), put = putIsplata(x), kljucevi = Object.keys(NAZIVI_KONTA_ISPLATA) as (keyof OdabranaKonta)[];
  return (
    <form className="obrazac" onSubmit={(e) => { e.preventDefault(); s.salji(async () => { await posalji(`${x.api}/isplate/postavke`, { konta: { ...k, obvezaNapojnice: k.obvezaNapojnice || undefined } }); vratiSeNa(put); }); }}>
      <OUobicajenima x={x} nova={!staro} />
      <div className="two">{kljucevi.map((id) => <Izbor obavezno={id !== "obvezaNapojnice"} key={id} naziv={tr(NAZIVI_KONTA_ISPLATA[id])} vrijednost={k[id] ?? ""} mogucnosti={uIzbor(x.konta)} promijeni={(v) => promijeni({ ...k, [id]: v })} />)}</div>
      <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Veza ikona="prekini" naziv={tr("Odustani")} href={put} /></div>
    </form>
  );
}
