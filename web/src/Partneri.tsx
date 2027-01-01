import { type FormEvent, useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Artikl, Centi, OtvorenaStavka, Partner, RedKarticePartnera } from "../../src/knjige.ts";
import type { StaraTvrtka } from "../../src/preneseno.ts";
import { type Postavke, type Stopa, STOPE, VRSTE_PDV, type VrstaPdv } from "../../src/racuni.ts";
import type { RazlikaKonta } from "../../src/saldakonti.ts";
import { ZADANA_TVRTKE } from "../../src/zadanaKonta.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { PosrednikTvrtke } from "./ERacuni.tsx";
import { CertifikatTvrtke } from "./Fiskalizacija.tsx";
import { type Kontekst, Razdoblja, sutra, uIzbor, OUobicajenima, uobicajena } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { danas, datum, odgovara } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { tr } from "./jezik.ts";
import { Drzava, Kpd, Opcina, useSifre } from "./Sifre.tsx";
import { type Adresa, PoljaAdrese } from "./Adresa.tsx";
import { usePamti } from "./povratak.ts";
import { poDatumu, Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
const ili = (t: string | undefined) => t?.trim() || undefined;
const cijeli = (t: string | undefined) => (t?.trim() ? Number(t) : undefined);

export function PartnerObrazac({ x, partner, pocetno, zatvori, spremljeno, uObrascu }: X & { partner?: Partner; pocetno?: Partial<Partner>; zatvori: () => void; spremljeno: (id: string) => void; uObrascu?: boolean }) {
  const p = partner ?? pocetno, s = useSlanje(), [potrosac, oznaci] = useState(p?.potrosac ?? false), [pokusano, pokusaj] = useState(false), [d, promijeni] = useState<Record<string, string>>({
    naziv: p?.naziv ?? "", oib: p?.oib ?? "", straniPorezniBroj: p?.straniPorezniBroj ?? "", adresa: p?.adresa ?? "", postanskiBroj: p?.postanskiBroj ?? "", mjesto: p?.mjesto ?? "",
    drzava: p?.drzava ?? "HR", email: p?.email ?? "", iban: p?.iban ?? "", rokPlacanja: p?.rokPlacanja?.toString() ?? "",
  });
  const polje = (k: string, naziv: string, o: React.ComponentProps<"input"> = {}) => <Polje naziv={naziv} value={d[k]} onChange={(e) => promijeni({ ...d, [k]: e.target.value })} {...o} />;
  const spremi = () => s.salji(async () => {
    pokusaj(true);
    if (!d.naziv!.trim()) throw new Error(tr("Upišite naziv."));
    const tijelo = { ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, ili(v)])), rokPlacanja: cijeli(d.rokPlacanja), potrosac: potrosac || undefined };
    if (partner) await posalji(`${x.api}/partneri/${partner.id}`, tijelo);
    spremljeno(partner?.id ?? (await posalji<{ id: string }>(`${x.api}/partneri`, tijelo)).id);
  });
  const sadrzaj = <>
    <div className="two">{polje("naziv", tr("Naziv"), { autoFocus: true, required: !uObrascu, "aria-invalid": pokusano && !d.naziv!.trim() })}{polje("oib", "OIB", { inputMode: "numeric", maxLength: 11 })}</div>
    <div className="cetiri"><PoljaAdrese x={x} v={d as unknown as Adresa} strana={d.drzava!.trim().toUpperCase() !== "HR"} promijeni={(a) => promijeni((s) => ({ ...s, ...a }))} /><Drzava naziv={tr("Država")} vrijednost={d.drzava!.trim().toUpperCase()} promijeni={(drzava) => promijeni({ ...d, drzava })} /></div>
    <div className="cetiri">{polje("straniPorezniBroj", tr("PDV broj izvan RH"))}{polje("email", tr("E-adresa"), { type: "email" })}{polje("iban", "IBAN")}{polje("rokPlacanja", tr("Rok plaćanja, dana"), { type: "number", min: 0, max: 365 })}</div>
    <label className="kvacica"><input type="checkbox" checked={potrosac} onChange={(e) => oznaci(e.target.checked)} /> {tr("Potrošač, građanin koji kupuje za sebe. Računi mu se fiskaliziraju")}</label>
    <Greska>{s.greska}</Greska>
    <div className="act"><button type={uObrascu ? "button" : "submit"} className="go" disabled={s.zauzet} onClick={uObrascu ? spremi : undefined}>{partner ? tr("Spremi") : tr("Dodaj partnera")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
  </>;
  return uObrascu ? <div className="obrazac">{sadrzaj}</div> : <form className="obrazac" onSubmit={(e: FormEvent) => { e.preventDefault(); spremi(); }}>{sadrzaj}</form>;
}

export function Partneri({ x, id }: X & { id: string | undefined }) {
  const p = usePodaci<Partner[]>(`${x.api}/partneri`), [trazi, postavi] = usePamti("trazi", ""), [nov, otvori] = useState(false), smije = x.tvrtka.razina === "knjizi";
  const poredak = useRedoslijed((y: Partner) => ({ naziv: y.naziv, oib: y.oib ?? y.straniPorezniBroj, mjesto: y.mjesto }), "naziv");
  return <Ucitano p={p}>{(svi) => {
    const odabran = svi.find((y) => y.id === id), vidljivi = svi.filter((y) => odgovara(`${y.naziv} ${y.oib ?? ""} ${y.mjesto ?? ""}`, trazi));
    if (odabran) return <KarticaPartnera key={id} x={x} p={odabran} promjena={p.osvjezi} />;
    return (
      <>
        <div className="bar"><h1>{tr("Partneri")}</h1><div className="act">
          <input className="trazi" type="search" placeholder={tr("Traži naziv, OIB ili mjesto")} aria-label={tr("Traži partnera")} value={trazi} onChange={(e) => postavi(e.target.value)} />
          {smije && <Radnja ikona="nova" className="go nova" naziv={tr("Novi partner")} aria-expanded={nov} onClick={() => otvori(!nov)} />}</div></div>
        {nov && <PartnerObrazac x={x} zatvori={() => otvori(false)} spremljeno={() => { otvori(false); p.osvjezi(); }} />}
        {!vidljivi.length ? <p className="mut">{svi.length ? tr("Nema takvog partnera.") : tr("Još nema partnera.")}</p> : (
          <table className="stack"><thead><tr><Stupac r={poredak} po="naziv">{tr("Naziv")}</Stupac><Stupac r={poredak} po="oib">{tr("OIB")}</Stupac><Stupac r={poredak} po="mjesto">{tr("Mjesto")}</Stupac></tr></thead>
            <tbody>{poredak.slozi(vidljivi).slice(0, 500).map((y) => <tr key={y.id}><td data-l={tr("Naziv")}><a href={`#/t/${x.tvrtka.id}/partneri/${y.id}`}>{y.naziv}</a></td><td data-l={tr("OIB")}>{y.oib ?? y.straniPorezniBroj}</td><td data-l={tr("Mjesto")}>{y.mjesto}</td></tr>)}</tbody></table>)}
        {vidljivi.length > 500 && <p className="mut dno">{tr`Prikazano je prvih 500 od ${vidljivi.length}. Suzite traženje.`}</p>}
      </>
    );
  }}</Ucitano>;
}

function KarticaPartnera({ x, p, promjena }: X & { p: Partner; promjena: () => void }) {
  const k = usePodaci<{ pocetni: Centi; redovi: RedKarticePartnera[] }>(`${x.api}/partneri/${p.id}/kartica${upit({ ...x.razdoblje })}`), [mijenja, otvori] = useState(false), poredak = useRedoslijed(poDatumu, "datum", "redoslijedKartice");
  return (
    <>
      <div className="bar"><h1>{p.naziv}</h1><div className="act">{x.tvrtka.razina === "knjizi" && <Radnja ikona="postavke" naziv={tr("Izmijeni podatke")} className="bez-ispisa" aria-expanded={mijenja} onClick={() => otvori(!mijenja)} />}<Ispis x={x} /></div></div>
      <p className="mut">{[p.oib && tr`OIB ${p.oib}`, p.potrosac && tr("potrošač"), p.straniPorezniBroj, p.adresa, [p.postanskiBroj, p.mjesto].filter(Boolean).join(" "), p.email, p.iban].filter(Boolean).join(", ")}</p>
      {mijenja && <PartnerObrazac x={x} partner={p} zatvori={() => otvori(false)} spremljeno={() => { otvori(false); promjena(); }} />}
      <Razdoblja x={x} />
      <Ucitano p={k}>{({ pocetni, redovi }) => {
        const pocetno = <tr><td data-l="" colSpan={5}>{tr("Početno stanje")}</td><Iznos oznaka={tr("Saldo")} c={pocetni} nula /></tr>;
        return (
        <table className="stack"><thead><tr><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><th>{tr("Opis")}</th><th>{tr("Konto")}</th><th className="n">{tr("Duguje")}</th><th className="n">{tr("Potražuje")}</th><th className="n">{tr("Saldo")}</th></tr></thead>
          <tbody>
            {!poredak.silazno && pocetno}
            {poredak.slozi(redovi).map((r, i) => <tr key={i}><td data-l={tr("Datum")}>{datum(r.datum)}</td><td data-l={tr("Opis")}>{r.opis}{r.veza && <small>{tr("Račun")} {r.veza}</small>}</td><td data-l={tr("Konto")}>{r.konto}</td><Iznos oznaka={tr("Duguje")} c={r.duguje} /><Iznos oznaka={tr("Potražuje")} c={r.potrazuje} /><Iznos oznaka={tr("Saldo")} c={r.saldo} nula /></tr>)}
            {poredak.silazno && pocetno}
          </tbody></table>);
      }}</Ucitano>
    </>
  );
}

const DOBI: [string, number][] = [[tr("Nije dospjelo"), 0], [tr("Do 30 dana"), 30], [tr("31 do 60"), 60], [tr("61 do 90"), 90], [tr("Više od 90"), Infinity]];

export function OtvoreneStavke({ x, dugujemo }: X & { dugujemo: boolean }) {
  const [dan, postaviDan] = usePamti("dan", danas()), [strana, odaberi] = usePamti<1 | -1>("strana", dugujemo ? -1 : 1), [placa, otvori] = useState<string | null>(null), [gotovo, zapamti] = useState("");
  const p = usePodaci<OtvorenaStavka[]>(`${x.api}/otvorene-stavke${upit({ naDan: dan })}`);
  const poredak = useRedoslijed((y: OtvorenaStavka) => ({ racun: y.veza, konto: y.konto, datum: y.datumRacuna, dospijece: y.dospijece, otvoreno: strana * y.saldo }));
  return (
    <>
      <div className="bar"><h1>{tr("Otvorene stavke")}</h1><Ispis x={x} /></div>
      <div className="raz"><div className="seg">
        <button type="button" aria-pressed={strana === 1} onClick={() => { odaberi(1); otvori(null); }}>{tr("Kupci duguju nama")}</button><button type="button" aria-pressed={strana === -1} onClick={() => { odaberi(-1); otvori(null); }}>{tr("Mi dugujemo")}</button></div>
        <Polje naziv={tr("Na dan")} type="date" value={dan} onChange={(e) => e.target.value && postaviDan(e.target.value)} /></div>
      {gotovo && <p role="status" className="dobro">{gotovo}</p>}
      <Razlike x={x} dan={dan} />
      <Ucitano p={p}>{(sve) => {
        const ove = sve.filter((o) => Math.sign(o.saldo) === strana), kasni = (o: OtvorenaStavka) => (o.dospijece ? Math.max(0, Math.round((Date.parse(dan) - Date.parse(o.dospijece)) / 86_400_000)) : 0);
        const partneri = new Map<string, OtvorenaStavka[]>();
        for (const o of ove) partneri.set(o.partnerId, [...(partneri.get(o.partnerId) ?? []), o]);
        const zbroj = (o: OtvorenaStavka[]) => o.reduce((a, y) => a + strana * y.saldo, 0);
        return !ove.length ? <p className="mut">{tr("Nema otvorenih računa.")}</p> : (
          <>
            <div className="brojke">{DOBI.map(([n, najvise], i) => <div key={n}><strong>{ispisi(zbroj(ove.filter((o) => kasni(o) <= najvise && (i === 0 || kasni(o) > DOBI[i - 1]![1]))))}</strong>{n}</div>)}</div>
            {[...partneri].map(([id, o]) => (
              <section key={id} className="razmak">
                <div className="bar"><h2><a href={`#/t/${x.tvrtka.id}/partneri/${id}`}>{o[0]!.partner}</a></h2><div className="act"><span>{ispisi(zbroj(o))}</span>
                  {x.tvrtka.razina === "knjizi" && placa !== id && <button type="button" className="bez-ispisa" onClick={() => { zapamti(""); otvori(id); }}>{strana === 1 ? tr("Upiši naplatu") : tr("Upiši plaćanje")}</button>}</div></div>
                {placa === id ? <Uplata x={x} partnerId={id} o={o} strana={strana} zatvori={() => otvori(null)} gotovo={(t) => { otvori(null); zapamti(t); p.osvjezi(); x.osvjezi(); }} /> : (
                  <table className="stack"><thead><tr><Stupac r={poredak} po="racun">{tr("Račun")}</Stupac><Stupac r={poredak} po="konto">{tr("Konto")}</Stupac><Stupac r={poredak} po="datum">{tr("Datum")}</Stupac><Stupac r={poredak} po="dospijece">{tr("Dospijeće")}</Stupac><th className="n">{tr("Kasni dana")}</th><Stupac r={poredak} po="otvoreno" n>{tr("Otvoreno")}</Stupac></tr></thead>
                    <tbody>{poredak.slozi(o).map((y) => <tr key={y.konto + y.veza}><td data-l={tr("Račun")}>{y.veza}</td><td data-l={tr("Konto")}>{y.konto}</td><td data-l={tr("Datum")}>{y.datumRacuna && datum(y.datumRacuna)}</td><td data-l={tr("Dospijeće")}>{y.dospijece && datum(y.dospijece)}</td>
                      <td className="n istaknuto" data-l={tr("Kasni")}>{kasni(y) || ""}</td><Iznos oznaka={tr("Otvoreno")} c={strana * y.saldo} nula /></tr>)}</tbody></table>)}
              </section>))}
          </>
        );
      }}</Ucitano>
    </>
  );
}

function Razlike({ x, dan }: X & { dan: string }) {
  const p = usePodaci<RazlikaKonta[]>(`${x.api}/otvorene-stavke/razlike${upit({ naDan: dan })}`), [otvoren, otvori] = usePamti<string | null>("razlika", null), smije = x.tvrtka.razina === "knjizi";
  if (p.greska) return <Greska>{p.greska}</Greska>;
  if (!p.podaci?.length) return null;
  return (
    <section className="pitanje razlike bez-ispisa">
      <p>{tr("Saldo konta razlikuje se od otvorenih stavki jer uz neka knjiženja nema partnera ili broja računa.")}</p>
      {p.podaci.map((k) => (
        <div key={k.konto}>
          <p><button type="button" className="lnk" aria-expanded={otvoren === k.konto} onClick={() => otvori(otvoren === k.konto ? null : k.konto)}>{k.konto} {x.konta.find((y) => y.broj === k.konto)?.naziv}</button>
            <small>{tr`Saldo ${ispisi(k.saldo)}, otvorene stavke ${ispisi(k.otvoreno)}, razlika ${ispisi(k.saldo - k.otvoreno)}`}</small></p>
          {otvoren === k.konto && <>
            <table className="stack"><thead><tr><th>{tr("Datum")}</th><th>{tr("Temeljnica")}</th><th>{tr("Opis")}</th><th className="n">{tr("Duguje")}</th><th className="n">{tr("Potražuje")}</th>{smije && <th><span className="skriveno">{tr("Poveži s partnerom")}</span></th>}</tr></thead>
              <tbody>{k.stavke.map((s) => (
                <tr key={s.temeljnicaId + s.rb}><td data-l={tr("Datum")}>{datum(s.datum)}</td><td data-l={tr("Temeljnica")}><a href={`#/t/${x.tvrtka.id}/temeljnice/${s.temeljnicaId}`}>{s.broj}/{s.godina}</a></td>
                  <td data-l={tr("Opis")}>{s.opis}{s.partner && <small>{tr`${s.partner}, bez broja računa`}</small>}</td><Iznos oznaka={tr("Duguje")} c={s.duguje} /><Iznos oznaka={tr("Potražuje")} c={s.potrazuje} />
                  {smije && <td className="n" data-l=""><a href={`#/t/${x.tvrtka.id}/nova/prijenos:${s.temeljnicaId}:${s.rb}`}>{tr("Poveži s partnerom")}</a></td>}</tr>))}</tbody></table>
            {k.koliko > k.stavke.length && <p className="mut">{tr`Prikazano je zadnjih ${k.stavke.length} od ${k.koliko}.`}</p>}
          </>}
        </div>))}
    </section>
  );
}

function Uplata({ x, partnerId, o, strana, zatvori, gotovo }: X & { partnerId: string; o: OtvorenaStavka[]; strana: 1 | -1; zatvori: () => void; gotovo: (t: string) => void }) {
  const s = useSlanje(), [iznosi, upisi] = useState(o.map((y) => ispisi(strana * y.saldo))), postavke = usePodaci<Postavke | null>(`${x.api}/postavke`), [konto, odaberi] = useState("");
  const c = iznosi.map((t) => procitaj(t)), ukupno = c.reduce<number>((a, y) => a + (y ?? 0), 0), odabrani = konto || postavke.podaci?.konta.banka || "";
  const krivo = c.some((y, i) => y === null || y > strana * o[i]!.saldo);
  return (
    <form className="stackv" onSubmit={(e) => {
      const f = polja(e);
      s.salji(async () => {
        if (krivo) throw new Error(tr("Iznos ne smije biti veći od otvorenog."));
        const stavke = o.map((y, i) => ({ konto: y.konto, veza: y.veza, iznos: strana * (c[i] ?? 0) })).filter((y) => y.iznos);
        const t = await posalji<{ broj: number; godina: number }>(`${x.api}/uplate`, { partnerId, datum: f.datum, isprava: f.isprava, konto: odabrani, stavke });
        gotovo(tr`Proknjižena je temeljnica ${t.broj}/${t.godina}.`);
      });
    }}>
      <div className="cetiri">
        <Polje naziv={tr("Datum")} name="datum" type="date" min={x.stanje.zakljucenoDo ? sutra(x.stanje.zakljucenoDo) : undefined} defaultValue={danas()} required />
        <Polje naziv={tr("Izvod ili druga isprava")} name="isprava" maxLength={100} autoFocus required />
        <Izbor obavezno naziv={tr("Konto novca")} vrijednost={odabrani} promijeni={odaberi} mogucnosti={uIzbor(x.konta)} />
      </div>
      <ul className="redovi">{o.map((y, i) => (
        <li key={y.konto + y.veza}><span>{y.veza}<span className="mut">{tr(", otvoreno")} {ispisi(strana * y.saldo)}</span></span>
          <input className="desno uski" inputMode="decimal" aria-label={tr`Iznos za račun ${y.veza}`} aria-invalid={c[i] === null || c[i]! > strana * y.saldo} required={!ukupno} value={iznosi[i]} onChange={(e) => upisi(iznosi.map((t, j) => (j === i ? e.target.value : t)))} /></li>))}</ul>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Proknjiži")} {ispisi(ukupno)}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />{krivo && <span className="mut">{tr("Iznos ne smije biti veći od otvorenog.")}</span>}</div>
    </form>
  );
}

export function Cjenik({ x }: X) {
  const p = usePodaci<Artikl[]>(`${x.api}/artikli`), [mijenja, otvori] = useState<string | null>(null), smije = x.tvrtka.razina === "knjizi";
  const gotovo = () => { otvori(null); p.osvjezi(); };
  return (
    <>
      <div className="bar"><h1>{tr("Cjenik")}</h1>{smije && <Radnja ikona="nova" className="go nova" naziv={tr("Nova stavka")} aria-expanded={mijenja === "nova"} onClick={() => otvori(mijenja === "nova" ? null : "nova")} />}</div>
      {mijenja === "nova" && <ArtiklObrazac x={x} gotovo={gotovo} zatvori={() => otvori(null)} />}
      <Ucitano p={p}>{(a) => !a.length ? <p className="mut">{tr("Cjenik je prazan. Stavke odavde brže se dodaju na račun.")}</p> : (
        <ul className="redovi">{a.map((y) => mijenja === y.id ? <li key={y.id}><ArtiklObrazac x={x} a={y} gotovo={gotovo} zatvori={() => otvori(null)} /></li> : (
          <li key={y.id}><span className={y.aktivan ? "" : "mut"}>{y.naziv}<span className="mut">, {y.jm}{tr(", PDV")} {tr(VRSTE_PDV[y.pdv].naziv)}{y.kpd && tr`, KPD ${y.kpd}`}{y.zaliha && tr(", vodi se na zalihi")}{!y.aktivan && tr(", ne koristi se")}</span></span>
            <span className="act">{ispisi(y.cijena, 4)}{smije && <Radnja ikona="postavke" naziv={tr("Izmijeni")} className="krajnji" onClick={() => otvori(y.id)} />}</span></li>))}</ul>)}</Ucitano>
    </>
  );
}

export function ArtiklObrazac({ x, a, naziv = "", uObrascu, gotovo, zatvori }: X & { a?: Artikl; naziv?: string; uObrascu?: boolean; gotovo: (id: string) => void; zatvori: () => void }) {
  const s = useSlanje(), [pokusano, pokusaj] = useState(false), [d, promijeni] = useState({ naziv: a?.naziv ?? naziv, jm: a?.jm ?? "kom", cijena: a ? ispisi(a.cijena, 4) : "", kpd: a?.kpd ?? "", pdv: a?.pdv ?? ("25" as VrstaPdv), konto: a?.konto ?? "", aktivan: a?.aktivan ?? true, zaliha: a?.zaliha ?? !!uObrascu, pnp: a?.pnp ?? false, povratnih: a?.povratnih ? String(a.povratnih) : "" }), postavke = usePodaci<Postavke | null>(`${x.api}/postavke`).podaci;
  const polje = (k: "naziv" | "cijena", n: string, o: React.ComponentProps<"input"> = {}) => <Polje naziv={n} value={d[k]} onChange={(e) => promijeni({ ...d, [k]: e.target.value })} {...o} />;
  const spremi = () => s.salji(async () => {
    pokusaj(true);
    if (!d.naziv.trim() || !d.jm.trim()) throw new Error(tr("Upišite naziv i jedinicu."));
    const cijena = procitaj(d.cijena, 4);
    if (cijena === null) throw new Error(tr("Cijenu upišite kao 1.234,56."));
    const povratnih = d.povratnih.trim() ? Number(d.povratnih) : 0;
    if (!Number.isInteger(povratnih) || povratnih < 0) throw new Error(tr("Broj povratnih boca upišite kao cijeli broj."));
    gotovo((await posalji<{ id: string }>(`${x.api}/artikli`, { ...d, povratnih, id: a?.id, cijena, kpd: ili(d.kpd), konto: d.konto || undefined })).id);
  });
  const sadrzaj = <>
    {polje("naziv", tr("Naziv"), { maxLength: 500, autoFocus: true, required: !uObrascu, "aria-invalid": pokusano && !d.naziv.trim() })}
    <div className="cetiri"><Upis naziv={tr("Jedinica")} izvor={`${x.api}/prijedlozi/jedinica`} value={d.jm} maxLength={20} required={!uObrascu} aria-invalid={pokusano && !d.jm.trim()} onChange={(e) => promijeni({ ...d, jm: e.target.value })} />{polje("cijena", tr("Prodajna cijena bez PDV-a"), { inputMode: "decimal", required: !uObrascu, "aria-invalid": procitaj(d.cijena, 4) === null })}
      <Kpd x={x} stavka={d.naziv} vrijednost={d.kpd} promijeni={(kpd) => promijeni({ ...d, kpd })} />
      {(!!postavke?.povratnaNaknada || !!a?.povratnih) && <Polje naziv={tr("Povratnih boca po jedinici")} inputMode="numeric" value={d.povratnih} onChange={(e) => promijeni({ ...d, povratnih: e.target.value })} />}</div>
    <div className="two"><Izbor naziv={tr("PDV")} vrijednost={d.pdv} promijeni={(v) => promijeni({ ...d, pdv: v as VrstaPdv })} mogucnosti={Object.entries(VRSTE_PDV).filter(([, v]) => v.smjer !== "ulazni").map(([id, v]) => ({ id, naziv: v.naziv }))} />
      <Izbor naziv={tr("Konto prihoda")} prazno={tr("Uobičajeni")} vrijednost={d.konto} promijeni={(konto) => promijeni({ ...d, konto })} mogucnosti={[{ id: "", naziv: tr("Uobičajeni") }, ...uIzbor(x.konta)]} /></div>
    <label className="kvacica"><input type="checkbox" checked={d.zaliha} onChange={(e) => promijeni({ ...d, zaliha: e.target.checked })} /> {tr("Roba ili materijal, vodi se na zalihi")}</label>
    {(!!postavke?.porezNaPotrosnju || a?.pnp) && <label className="kvacica"><input type="checkbox" checked={d.pnp} onChange={(e) => promijeni({ ...d, pnp: e.target.checked })} /> {tr("Piće, naplaćuje se porez na potrošnju")}</label>}
    <label className="kvacica"><input type="checkbox" checked={d.aktivan} onChange={(e) => promijeni({ ...d, aktivan: e.target.checked })} /> {tr("Nudi se na novim dokumentima")}</label>
    <Greska>{s.greska}</Greska>
    <div className="act"><button type={uObrascu ? "button" : "submit"} className="go" disabled={s.zauzet} onClick={uObrascu ? spremi : undefined}>{uObrascu ? tr("Dodaj artikl") : tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
  </>;
  return uObrascu ? <div className="obrazac">{sadrzaj}</div> : <form className="obrazac" onSubmit={(e: FormEvent) => { e.preventDefault(); spremi(); }}>{sadrzaj}</form>;
}

export function PodaciTvrtke({ x, administrator }: X & { administrator: boolean }) {
  const p = usePodaci<Postavke | null>(`${x.api}/postavke`), stara = usePodaci<StaraTvrtka | null>(x.stanje.preneseno && p.podaci === null ? `${x.api}/prijenos/tvrtka` : null);
  return <Ucitano p={p}>{(d) => d === null && x.stanje.preneseno && stara.podaci === undefined && !stara.greska ? null : <><PostavkeObrazac x={x} p={d} stara={d ? null : stara.podaci ?? null} administrator={administrator} promjena={() => { p.osvjezi(); x.osvjezi(); }} />{d && x.tvrtka.testna ? <section className="gore"><h2>{tr("Fiskalizacija i eRačuni")}</h2><p className="mut">{tr("Testna tvrtka se ne spaja s Poreznom upravom ni s posrednicima, pa iz nje ništa ne može otići.")}</p></section> : d && <><CertifikatTvrtke x={x} administrator={administrator} /><PosrednikTvrtke x={x} administrator={administrator} /></>}</>}</Ucitano>;
}

const PDV_KONTA = [["pdv", tr("Obveza za PDV")], ["pretporez", tr("Pretporez")]] as const;

const DODATNA = [["predujmovi", tr("Predujmovi kupaca")], ["napojnice", tr("Napojnice")], ["porezNaPotrosnju", tr("Porez na potrošnju")], ["povratnaNaknada", tr("Povratna naknada")]] as const;

function PostavkeObrazac({ x, p, stara, administrator, promjena }: X & { p: Postavke | null; stara: StaraTvrtka | null; administrator: boolean; promjena: () => void }) {
  const s = useSlanje(), [uPdvu, postaviPdv] = useState(p?.uSustavuPdv ?? true), [spremljeno, zapamti] = useState(false);
  const [adresa, uAdresu] = useState<Adresa>({ adresa: p?.adresa ?? stara?.adresa ?? "", postanskiBroj: p?.postanskiBroj ?? stara?.postanskiBroj ?? "", mjesto: p?.mjesto ?? stara?.mjesto ?? "" });
  const z = uobicajena(x, ZADANA_TVRTKE);
  const [k, promijeni] = useState<Record<string, string>>({
    ...Object.fromEntries(["kupci", "dobavljaci", "prihod", "banka", "blagajna"].map((v) => [v, (p ? p.konta[v as "kupci"] : z[v as "kupci"]) ?? ""])),
    ...Object.fromEntries(["pdvPrijenos", "pretporezPrijenos", "pdvObracun"].map((v) => [v, (p?.konta.pdv ? p.konta[v as "pdvObracun"] : z[v as "pdvObracun"]) ?? ""])),
    ...Object.fromEntries(PDV_KONTA.flatMap(([v]) => STOPE.map((t) => [v + t, (p?.konta[v] ? p.konta[v][t] : z[`${v}${t}`]) ?? ""]))),
    ...Object.fromEntries(DODATNA.map(([v]) => [v, p?.konta[v] ?? z[v] ?? ""])), stopaPotrosnje: p?.porezNaPotrosnju ? ispisi(p.porezNaPotrosnju, 2, 0) : "", naknada: p?.povratnaNaknada ? ispisi(p.povratnaNaknada) : "",
  });
  const ugostitelj = !!k.stopaPotrosnje!.trim(), opcine = useSifre(x, ugostitelj ? "opcine" : null), uMjestu = (opcine ?? []).filter((o) => o.naziv.toLowerCase() === adresa.mjesto.trim().toLowerCase());
  const konto = (id: string, naziv: string) => <Izbor key={id} obavezno={obavezna.includes(id)} naziv={naziv} vrijednost={k[id]!} promijeni={(b) => { zapamti(false); promijeni({ ...k, [id]: b }); }} mogucnosti={uIzbor(x.konta)} />;
  const stope = (v: string) => Object.fromEntries(STOPE.map((t) => [t, k[v + t]])) as Record<Stopa, string>;
  const razlika = p && x.tvrtka.razina === "knjizi" && (p.naziv !== x.tvrtka.naziv || (x.tvrtka.oib && p.oib !== x.tvrtka.oib)) && [x.tvrtka.naziv, x.tvrtka.oib].filter(Boolean).join(", ");
  const obavezna = ["kupci", "dobavljaci", "prihod", "banka", ...(uPdvu ? PDV_KONTA.flatMap(([v]) => STOPE.map((t) => v + t)) : [])];
  return (
    <form className="obrazac" onChange={() => zapamti(false)} onSubmit={(e) => {
      const f = polja(e);
      s.salji(async () => {
        const najvise = f.blagajnickiMaksimum?.trim() ? procitaj(f.blagajnickiMaksimum) : undefined;
        if (najvise === null) throw new Error(tr("Blagajnički maksimum upišite kao 1.234,56."));
        const porezNaPotrosnju = k.stopaPotrosnje!.trim() ? procitaj(k.stopaPotrosnje!) : undefined, povratnaNaknada = k.naknada!.trim() ? procitaj(k.naknada!) : undefined;
        if (porezNaPotrosnju === null || povratnaNaknada === null) throw new Error(tr("Porez na potrošnju i povratnu naknadu upišite kao 1.234,56."));
        await posalji(`${x.api}/postavke`, {
          blagajnickiMaksimum: najvise, porezNaPotrosnju: porezNaPotrosnju || undefined, povratnaNaknada: povratnaNaknada || undefined,
          naziv: f.naziv, oib: f.oib, adresa: f.adresa, postanskiBroj: f.postanskiBroj, mjesto: f.mjesto, iban: f.iban, email: ili(f.email), telefon: ili(f.telefon), uSustavuPdv: uPdvu, poNaplati: uPdvu && f.poNaplati === "on", razdobljePdv: f.tromjesecno === "on" ? "tromjesecje" : "mjesec", ispostava: "ispostava" in f ? ili(f.ispostava) : p?.ispostava, opcina: "opcina" in f ? ili(f.opcina) : p?.opcina,
          prostor: f.prostor, uredaj: f.uredaj, prviBroj: f.prviBroj ? { godina: Number(f.godina), broj: Number(f.prviBroj) } : undefined, rokPlacanja: Number(f.rokPlacanja), napomena: ili(f.napomena),
          konta: { kupci: k.kupci, dobavljaci: k.dobavljaci, prihod: k.prihod, banka: k.banka, blagajna: ili(k.blagajna), ...Object.fromEntries(DODATNA.map(([v]) => [v, ili(k[v])])), ...(uPdvu ? { pdv: stope("pdv"), pretporez: stope("pretporez"), pdvPrijenos: ili(k.pdvPrijenos), pretporezPrijenos: ili(k.pretporezPrijenos), pdvObracun: ili(k.pdvObracun) } : {}) },
        });
        zapamti(true);
        promjena();
      });
    }}>
      {razlika && <p className="pitanje">{tr`Na popisu klijenata piše: ${razlika}. Kad spremite, i ondje će pisati naziv i OIB odavde.`}</p>}
      <div className="two"><Polje naziv={tr("Naziv")} name="naziv" maxLength={200} defaultValue={p?.naziv ?? x.tvrtka.naziv} required /><Polje naziv={tr("OIB")} name="oib" defaultValue={p?.oib ?? x.tvrtka.oib ?? stara?.oib ?? ""} inputMode="numeric" maxLength={11} required /></div>
      <div className="cetiri"><PoljaAdrese x={x} v={adresa} obavezno imena promijeni={(a) => uAdresu((s) => ({ ...s, ...a }))} /></div>
      <div className="cetiri"><Polje naziv={tr("IBAN")} name="iban" defaultValue={p?.iban ?? stara?.iban} required /><Polje naziv={tr("E-adresa")} name="email" type="email" defaultValue={p?.email} /><Polje naziv={tr("Telefon")} name="telefon" defaultValue={p?.telefon} /></div>
      <h2>{tr("Računi")}</h2>
      <div className="cetiri"><Polje naziv={tr("Oznaka prostora")} name="prostor" defaultValue={p?.prostor ?? "1"} required /><Polje naziv={tr("Oznaka uređaja")} name="uredaj" inputMode="numeric" defaultValue={p?.uredaj ?? "1"} required /><Polje naziv={tr("Rok plaćanja, dana")} name="rokPlacanja" type="number" min={0} max={365} defaultValue={p?.rokPlacanja ?? 15} required /></div>
      <div className="two"><Polje naziv={tr("Prvi broj, ako usred godine prelazite iz drugog programa")} name="prviBroj" type="number" min={1} defaultValue={p?.prviBroj?.broj} /><Polje naziv={tr("U godini")} name="godina" type="number" min={2000} max={2100} defaultValue={p?.prviBroj?.godina ?? new Date().getFullYear()} /></div>
      <div className="two">{([["stopaPotrosnje", tr("Porez na potrošnju u %, samo za ugostitelje")], ["naknada", tr("Povratna naknada po boci, ako je naplaćujete")]] as const).map(([v, n]) => <Polje key={v} naziv={n} inputMode="decimal" value={k[v]} onChange={(e) => promijeni({ ...k, [v]: e.target.value })} />)}</div>
      {ugostitelj && <div className="two"><Opcina naziv={tr("Općina ili grad u kojem prodajete piće")} name="opcina" opcine={opcine} pocetna={p?.opcina ?? (uMjestu.length === 1 ? uMjestu[0]!.id : "")} promijeni={() => zapamti(false)} /></div>}
      <label><span className="naslov">{tr("Napomena na svakom računu")}</span><textarea name="napomena" rows={2} maxLength={2000} defaultValue={p?.napomena} /></label>
      <h2>{tr("PDV")}</h2>
      <label className="kvacica"><input type="checkbox" checked={uPdvu} onChange={(e) => postaviPdv(e.target.checked)} /> {tr("Tvrtka je u sustavu PDV-a")}</label>
      {uPdvu && <label className="kvacica"><input type="checkbox" name="poNaplati" defaultChecked={p?.poNaplati} /> {tr("Obračun prema naplaćenim naknadama")}</label>}
      {uPdvu && <label className="kvacica"><input type="checkbox" name="tromjesecno" defaultChecked={p?.razdobljePdv === "tromjesecje"} /> {tr("Prijava se predaje tromjesečno")}</label>}
      {(uPdvu || ugostitelj) && <div className="two"><Polje naziv={tr("Šifra ispostave Porezne uprave")} name="ispostava" inputMode="numeric" pattern="\d{4}" maxLength={4} title={tr("Četiri znamenke")} defaultValue={p?.ispostava} /></div>}
      <h2>{tr("Uobičajena konta")}</h2>
      <OUobicajenima x={x} nova={!p} />
      <div className="two">{konto("kupci", tr("Kupci"))}{konto("dobavljaci", tr("Dobavljači"))}{konto("prihod", tr("Prihod"))}{konto("banka", tr("Žiro račun"))}{konto("blagajna", tr("Blagajna, ako je tvrtka ima"))}
        <Polje naziv={tr("Blagajnički maksimum prema odluci tvrtke")} name="blagajnickiMaksimum" inputMode="decimal" defaultValue={p?.blagajnickiMaksimum === undefined ? "" : ispisi(p.blagajnickiMaksimum)} />
        {DODATNA.filter(([v]) => v === "predujmovi" || v === "napojnice" || k[v === "porezNaPotrosnju" ? "stopaPotrosnje" : "naknada"]!.trim()).map(([v, n]) => konto(v, n))}</div>
      {uPdvu && <><div className="two">{STOPE.flatMap((t) => PDV_KONTA.map(([v, n]) => konto(v + t, `${n}, ${t} %`)))}</div>
        <div className="two">{konto("pdvPrijenos", tr("Obveza kod prijenosa, neobavezno"))}{konto("pretporezPrijenos", tr("Pretporez kod prijenosa, neobavezno"))}{konto("pdvObracun", tr("Obveza ili povrat nakon obračuna PDV-a"))}</div></>}
      <Greska>{s.greska}</Greska>
      {spremljeno && <p role="status" className="dobro">{tr("Podaci su spremljeni.")}</p>}
      <div className="act">
        {x.tvrtka.razina === "knjizi" && <button className="go" disabled={s.zauzet}>{tr("Spremi")}</button>}
        {!p && administrator && <button type="button" disabled={s.zauzet} onClick={(e) => {
          const f = new FormData(e.currentTarget.form!);
          s.salji(async () => { await posalji(`/tvrtke/${x.tvrtka.id}`, { naziv: f.get("naziv"), oib: f.get("oib") || undefined, iskljuceni: x.tvrtka.iskljuceni }); zapamti(true); promjena(); });
        }}>{tr("Spremi samo naziv i OIB")}</button>}
      </div>
    </form>
  );
}
