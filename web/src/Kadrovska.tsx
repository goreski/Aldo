import { Fragment, type ReactNode, useEffect, useState } from "react";
import type { Dopuna } from "../../src/dopune.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import {
  danaOdsutnosti, type DanEvidencije, ODSUTNOSTI, type Rok, type StanjeOdmora, VRSTE_SATI, type VrstaOdsutnosti, type VrstaSati, type VrstaUgovora, type ZbrojSati,
} from "../../src/kadrovska.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Ikona, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { Izbor } from "./Izbor.tsx";
import { KalendarSati } from "./KalendarSati.tsx";
import { izvorno, kalendar, mnozina, tr } from "./jezik.ts";
import { danas, datum, kada, odgovara } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { usePamti } from "./povratak.ts";
import { Stupac, useRedoslijed } from "./Stupac.tsx";

interface X { x: Kontekst }
interface Osoba { id: string; sifra: string; ime: string; prezime: string }
interface Zaposleni extends Osoba {
  radnoMjesto?: string; zaposlenOd: string; zaposlenDo?: string; ugovor: VrstaUgovora; odmor: StanjeOdmora; rokovi: Rok[]; nedostaje: string[]; odsutan: { vrsta: VrstaOdsutnosti; do: string } | null;
}
interface Potvrda { potvrdio: string; kada: string }

const punoIme = (r: { ime: string; prezime: string }) => `${r.prezime} ${r.ime}`;
const ili = (t: string | undefined) => t?.trim() || undefined;
const dana = (n: number) => mnozina(n, "dan", "dana", "dana");
const satiIspis = (n: number) => ispisi(Math.round(n * 100), 2, 0);
const uIzbor = (r: Osoba[]) => r.map((y) => ({ id: y.id, naziv: `${punoIme(y)}, ${y.sifra}` }));

const Evidencija = ({ children }: { children: (p: typeof tr, na: string) => ReactNode }) =>
  kalendar === "hr-HR" ? children(tr, kalendar) : <><div className="bez-ispisa">{children(tr, kalendar)}</div><div className="samo-ispis">{children(izvorno, "hr-HR")}</div></>;

interface RedOdsutnosti { id: string; radnikId: string; sifra: string; vrsta: VrstaOdsutnosti; od: string; do: string; dana: number; napomena?: string; potvrdena: boolean; predlozio: string }

export function Odsutnosti({ x }: X) {
  const [godina, promijeni] = usePamti("godina", Number(danas().slice(0, 4))), [nova, otvori] = useState(false), [trazi, postavi] = usePamti("trazi", ""), s = useSlanje(), smije = x.tvrtka.razina === "knjizi";
  const p = usePodaci<RedOdsutnosti[]>(`${x.api}/kadrovska/odsutnosti${upit({ godina: String(godina) })}`), z = usePodaci<Zaposleni[]>(`${x.api}/kadrovska`), sada = Number(danas().slice(0, 4));
  const poredak = useRedoslijed((o: RedOdsutnosti) => { const r = z.podaci?.find((y) => y.id === o.radnikId); return { radnik: r && punoIme(r), vrsta: tr(ODSUTNOSTI[o.vrsta].naziv), od: o.od, do: o.do, dana: o.dana }; }, "-od");
  const obrisi = (o: RedOdsutnosti) => smije && <Radnja ikona="prekini" naziv={o.potvrdena ? tr("Obriši odsutnost") : tr("Odbaci prijedlog")} className="uzrub" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/kadrovska/odsutnosti/${o.id}/obrisi`); p.osvjezi(); })} />;
  return (
    <>
      <div className="bar"><h1>{tr("Odsutnosti")}</h1><div className="act bez-ispisa"><input className="trazi" type="search" placeholder={tr("Traži ime ili broj")} aria-label={tr("Traži radnika")} value={trazi} onChange={(e) => postavi(e.target.value)} />
        <Ispis x={x} />{smije && <Radnja ikona="nova" className="go nova" naziv={tr("Nova odsutnost")} aria-expanded={nova} onClick={() => otvori(!nova)} />}</div></div>
      <Ucitano p={z}>{(zaposleni) => (
        <>
          {nova && <NovaOdsutnost x={x} zaposleni={zaposleni} zatvori={() => otvori(false)} gotovo={(od) => { otvori(false); promijeni(Number(od.slice(0, 4))); p.osvjezi(); }} />}
          <div className="raz"><div className="seg">{[sada - 1, sada, sada + 1].map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => promijeni(g)}>{g}</button>)}</div></div>
          <Greska>{s.greska}</Greska>
          <Ucitano p={p}>{(sve) => {
            const ime = (o: RedOdsutnosti) => { const r = zaposleni.find((y) => y.id === o.radnikId); return r ? punoIme(r) : o.sifra; }, nadjene = sve.filter((o) => odgovara(`${o.sifra} ${ime(o)} ${tr(ODSUTNOSTI[o.vrsta].naziv)}`, trazi)), ceka = nadjene.filter((o) => !o.potvrdena), potvrdene = nadjene.filter((o) => o.potvrdena);
            return (
              <>
                {ceka.length > 0 && <section className="razmak bez-ispisa"><div className="bar"><h2>{tr("Čeka potvrdu")}</h2>{smije && <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/kadrovska/odsutnosti/potvrdi`, { odsutnosti: ceka.map((o) => o.id) }); p.osvjezi(); })}>{tr("Potvrdi sve")}</button>}</div>
                  <ul className="redovi">{ceka.map((o) => <li key={o.id}><span>{ime(o)}<span className="mut">, {tr(ODSUTNOSTI[o.vrsta].naziv)}, {tr("predložio korisnik")} {o.predlozio}</span></span><span className="uz-iznos">{datum(o.od)} {tr("do")} {datum(o.do)} {obrisi(o)}</span></li>)}</ul></section>}
                {!potvrdene.length ? <p className="mut">{tr("Nema upisanih odsutnosti.")}</p> : (
                  <table className="stack"><thead><tr><Stupac r={poredak} po="radnik">{tr("Radnik")}</Stupac><Stupac r={poredak} po="vrsta">{tr("Vrsta")}</Stupac><Stupac r={poredak} po="od">{tr("Od")}</Stupac><Stupac r={poredak} po="do">{tr("Do")}</Stupac><Stupac r={poredak} po="dana" n>{tr("Radnih dana")}</Stupac><th className="bez-ispisa" /></tr></thead>
                    <tbody>{poredak.slozi(potvrdene).map((o) => <tr key={o.id}><td data-l={tr("Radnik")}><a href={`#/t/${x.tvrtka.id}/osobe/${o.radnikId}`}>{ime(o)}</a></td><td data-l={tr("Vrsta")}>{tr(ODSUTNOSTI[o.vrsta].naziv)}{o.napomena && <small>{o.napomena}</small>}</td><td data-l={tr("Od")}>{datum(o.od)}</td><td data-l={tr("Do")}>{datum(o.do)}</td>
                      <td className="n" data-l={tr("Dana")}>{o.dana}</td><td className="radnje-retka bez-ispisa">{obrisi(o)}</td></tr>)}</tbody></table>)}
              </>
            );
          }}</Ucitano>
        </>)}</Ucitano>
    </>
  );
}

export function DopunaOdsutnosti({ x, d, gotovo }: X & { d: Dopuna; gotovo: () => Promise<void> }) {
  const p = usePodaci<Zaposleni[]>(`${x.api}/kadrovska`);
  return <Ucitano p={p}>{(z) => <NovaOdsutnost x={x} zaposleni={z} pocetno={d.podaci} gotovo={gotovo} />}</Ucitano>;
}

type PocetnaOdsutnost = Partial<Pick<RedOdsutnosti, "sifra" | "vrsta" | "od" | "do" | "napomena">>;
function NovaOdsutnost({ x, zaposleni, pocetno: p, zatvori, gotovo }: X & { zaposleni: Zaposleni[]; pocetno?: PocetnaOdsutnost; zatvori?: () => void; gotovo: (od: string) => void | Promise<void> }) {
  const s = useSlanje(), [radnikId, odaberi] = useState((p && zaposleni.find((y) => y.sifra === p.sifra)?.id) ?? ""), [vrsta, postavi] = useState<VrstaOdsutnosti>(p?.vrsta ?? "godisnji"), [r, promijeni] = useState({ od: p?.od ?? "", do: p?.do ?? "" }), radnik = zaposleni.find((y) => y.id === radnikId), n = r.od && r.do >= r.od ? danaOdsutnosti(r.od, r.do) : 0;
  return (
    <form className="obrazac" onSubmit={(e) => { const f = polja(e); s.salji(async () => {
      if (!radnikId) throw new Error(tr("Odaberite radnika."));
      await posalji(`${x.api}/kadrovska/odsutnosti`, { radnikId, vrsta, ...r, napomena: ili(f.napomena) });
      await gotovo(r.od);
    }); }}>
      <div className="two"><Izbor obavezno naziv={tr("Radnik")} mogucnosti={uIzbor(zaposleni.filter((y) => !y.zaposlenDo || y.zaposlenDo >= danas()))} vrijednost={radnikId} promijeni={odaberi} />
        <Izbor naziv={tr("Vrsta")} mogucnosti={Object.entries(ODSUTNOSTI).map(([id, o]) => ({ id, naziv: tr(o.naziv) }))} vrijednost={vrsta} promijeni={(v) => postavi(v as VrstaOdsutnosti)} /></div>
      <div className="cetiri"><Polje naziv={tr("Prvi dan")} type="date" value={r.od} onChange={(e) => promijeni({ od: e.target.value, do: r.do && r.do >= e.target.value ? r.do : e.target.value })} required /><Polje naziv={tr("Zadnji dan")} type="date" value={r.do} min={r.od} onChange={(e) => promijeni({ ...r, do: e.target.value })} required />
        <Polje naziv={tr("Napomena")} name="napomena" defaultValue={p?.napomena} maxLength={500} /></div>
      {n > 0 && <p className="mut">{tr("Bez vikenda i blagdana:")} {dana(n)}.{vrsta === "godisnji" && radnik && r.od.startsWith(String(radnik.odmor.godina)) && ` ${tr`Prije toga ostalo je ${radnik.odmor.ostalo}.`}`}</p>}
      {!ODSUTNOSTI[vrsta].placeno && <p className="mut">{tr("Te dane ne plaća poslodavac, pa je plaća za taj mjesec razmjerno manja.")}</p>}
      <Greska>{s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Upiši")}</button>{zatvori && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} />}</div>
    </form>
  );
}

interface RedVremena extends Osoba { zbroj: ZbrojSati; potvrda: Potvrda | null; upozorenja: string[] }
const pomak = (m: string, n: number) => { const d = new Date(`${m}-15T12:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const slovima = (m: string, na: string) => new Date(`${m}-15T12:00`).toLocaleDateString(na, { month: "long", year: "numeric" });
const zavrsio = (m: string) => m < danas().slice(0, 7);
const drugeOdsutnosti = (z: ZbrojSati) => Object.entries(z.odsutnosti).reduce((a, [v, n]) => (v === "godisnji" ? a : a + n), 0);

const Mjesec = ({ mjesec, na }: { mjesec: string; na: (m: string) => string }) => (
  <div className="uredu"><a className="iko" href={na(pomak(mjesec, -1))} aria-label={tr("Prethodni mjesec")}><Ikona ime="prije" /></a><span>{slovima(mjesec, kalendar)}</span><a className="iko" href={na(pomak(mjesec, 1))} aria-label={tr("Sljedeći mjesec")}><Ikona ime="poslije" /></a></div>);

export function RadnoVrijeme({ x, mjesec = danas().slice(0, 7) }: X & { mjesec?: string }) {
  const p = usePodaci<RedVremena[]>(`${x.api}/kadrovska/vrijeme/${mjesec}`), s = useSlanje(), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}/vrijeme`;
  return (
    <Ucitano p={p}>{(svi) => {
      const otvoreni = svi.filter((r) => !r.potvrda);
      return (
        <>
          <div className="bar"><h1>{tr("Radno vrijeme")}</h1><div className="act bez-ispisa"><Mjesec mjesec={mjesec} na={(m) => `${put}/${m}`} /><Ispis x={x} />
            {smije && zavrsio(mjesec) && otvoreni.length > 0 && <button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/kadrovska/vrijeme/${mjesec}/potvrdi`, { radnici: otvoreni.map(zaPotvrdu) }); p.osvjezi(); })}>{tr("Potvrdi mjesec")}</button>}</div></div>
          <p className="samo-ispis">{slovima(mjesec, kalendar)}</p>
          <Greska>{s.greska}</Greska>
          {!svi.length ? <p className="mut">{tr("Tog mjeseca nitko nije zaposlen.")}</p> : (
            <table className="stack"><thead><tr><th>{tr("Radnik")}</th><th className="n">{tr("Redovno")}</th><th className="n">{tr("Prekovremeno")}</th><th className="n">{tr("Blagdan")}</th><th className="n">{tr("Godišnji")}</th><th className="n">{tr("Druge odsutnosti")}</th><th>{tr("Stanje")}</th></tr></thead>
              <tbody>{svi.map((r) => <tr key={r.id}><td data-l={tr("Radnik")}><a href={`${put}/${mjesec}:${r.id}`}>{punoIme(r)}</a>{r.upozorenja.map((u) => <small key={u} className="istaknuto">{tr(u)}</small>)}</td>
                {([["Redovno", r.zbroj.redovni], ["Prekovremeno", r.zbroj.prekovremeni], ["Blagdan", r.zbroj.blagdan], ["Godišnji", r.zbroj.odsutnosti.godisnji ?? 0], ["Odsutan", drugeOdsutnosti(r.zbroj)]] as const).map(([n, h]) => <td key={n} className="n" data-l={tr(n)}>{h ? satiIspis(h) : ""}</td>)}
                <td data-l={tr("Stanje")}>{r.potvrda ? tr("Potvrđeno") : zavrsio(mjesec) ? <span className="istaknuto">{tr("Čeka potvrdu")}</span> : <span className="mut">{tr("U tijeku")}</span>}</td></tr>)}</tbody></table>)}
          <p className="mut razmak-gore bez-ispisa">{tr("Dani bez upisa računaju se prema tjednoj satnici, blagdanima i odsutnostima. Upišite samo ono što odstupa.")}</p>
        </>
      );
    }}</Ucitano>
  );
}
const zaPotvrdu = (r: { id: string; zbroj: ZbrojSati }) => ({ radnikId: r.id, sati: Math.round((r.zbroj.redovni + r.zbroj.prekovremeni) * 100) / 100 });

export function VrijemeRadnika({ x, mjesec: trazeni, id }: X & { mjesec: string; id: string }) {
  const p = usePodaci<{ radnik: Osoba; dani: DanEvidencije[]; zbroj: ZbrojSati; potvrda: Potvrda | null; upozorenja: string[] }>(`${x.api}/kadrovska/vrijeme/${trazeni}/radnici/${id}`), s = useSlanje(), [otvoren, otvori] = useState(""), [odabran, oznaci] = useState(""), [izmjena, promijenjeno] = useState(0), smije = x.tvrtka.razina === "knjizi", put = `#/t/${x.tvrtka.id}/vrijeme`;
  const ucitani = p.podaci?.dani[0]!.dan.slice(0, 7), otvoriDan = (dan: string) => { oznaci(dan); otvori(dan); if (dan.slice(0, 7) !== trazeni) location.hash = `${put}/${dan.slice(0, 7)}:${id}`; };
  useEffect(() => { if (odabran && odabran.slice(0, 7) === ucitani) document.getElementById(`dan-${odabran}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [odabran, ucitani]);
  return (
    <>
      <Ucitano p={p}>{({ radnik, dani, zbroj, potvrda, upozorenja }) => {
        const mjesec = dani[0]!.dan.slice(0, 7), mijenja = smije && !potvrda, vidljive = (Object.keys(VRSTE_SATI) as VrstaSati[]).filter((v) => v === "redovni" || v === "prekovremeni" || zbroj[v] > 0), sVremenom = dani.some((d) => d.pocetak || d.kraj);
        const salji = (put: string, tijelo?: object) => s.salji(async () => { await posalji(`${x.api}/kadrovska/vrijeme/${put}`, tijelo); otvori(""); promijenjeno((n) => n + 1); p.osvjezi(); });
        return (
          <>
            <div className="bar"><h1>{radnik.ime} {radnik.prezime}</h1><div className="act bez-ispisa"><Mjesec mjesec={mjesec} na={(m) => `${put}/${m}:${id}`} /><Ispis x={x} />
              {smije && potvrda && <Radnja ikona="storno" naziv={tr("Otvori za ispravak")} disabled={s.zauzet} onClick={() => salji(`${mjesec}/otvori`, { radnikId: id })} />}
              {mijenja && zavrsio(mjesec) && <button type="button" className="go" disabled={s.zauzet} onClick={() => salji(`${mjesec}/potvrdi`, { radnici: [zaPotvrdu({ id, zbroj })] })}>{tr("Potvrdi mjesec")}</button>}</div></div>
            {upozorenja.map((u) => <p key={u} className="pitanje razmak bez-ispisa">{tr(u)}</p>)}
            <Greska>{s.greska}</Greska>
            <KalendarSati api={x.api} id={id} mjesec={mjesec} put={(m) => `${put}/${m}:${id}`} izmjena={izmjena} odaberi={otvoriDan} />
            <Evidencija>{(p, na) => (
              <>
                <p className="samo-ispis">{p("Evidencija radnog vremena")}, {x.tvrtka.naziv}, {slovima(mjesec, na)}</p>
                <table className="stack"><thead><tr><th>{p("Dan")}</th>{sVremenom && <th>{p("Od i do")}</th>}{vidljive.map((v) => <th key={v} className="n">{p(VRSTE_SATI[v])}</th>)}<th>{p("Bez rada")}</th>{mijenja && <th className="bez-ispisa" />}</tr></thead>
                  <tbody>{dani.filter((d) => d.zaposlen).map((d) => (
                    <Fragment key={d.dan}>
                      <tr id={`dan-${d.dan}`} className={`${d.vrsta === "radni" || d.upisan ? "" : "mut"} ${d.dan === odabran ? "odabran" : ""}`}><td data-l={p("Dan")}>{Number(d.dan.slice(8))}. {new Date(`${d.dan}T12:00`).toLocaleDateString(na, { weekday: "short" })}</td>{sVremenom && <td data-l={p("Od i do")}>{[d.pocetak, d.kraj].filter(Boolean).join(" – ")}</td>}
                        {vidljive.map((v) => <td key={v} className="n" data-l={p(VRSTE_SATI[v])}>{d[v] ? satiIspis(d[v]) : ""}</td>)}<td data-l={p("Bez rada")}>{d.odsutnost ? p(ODSUTNOSTI[d.odsutnost].naziv) : d.vrsta === "blagdan" ? p("Blagdan") : ""}{d.bezRada > 0 && `, ${satiIspis(d.bezRada)}`}</td>
                        {mijenja && <td className="radnje-retka bez-ispisa">{d.upisan && <Radnja ikona="osvjezi" naziv={tr("Vrati uobičajene sate")} className="uzrub" disabled={s.zauzet} onClick={() => salji("dan", { radnikId: id, dan: d.dan, uobicajeno: true })} />}
                          <Radnja ikona="postavke" naziv={tr("Upiši sate")} className="uzrub" aria-expanded={otvoren === d.dan} onClick={() => otvori(otvoren === d.dan ? "" : d.dan)} /></td>}</tr>
                      {otvoren === d.dan && <tr className="detalj bez-ispisa"><td colSpan={9}><SatiDana d={d} s={s} odustani={() => otvori("")} spremi={(t) => salji("dan", { radnikId: id, dan: d.dan, ...t })} /></td></tr>}
                    </Fragment>))}</tbody>
                  <tfoot><tr><td data-l="">{p("Ukupno")}</td>{sVremenom && <td />}{vidljive.map((v) => <td key={v} className="n" data-l={p(VRSTE_SATI[v])}>{satiIspis(zbroj[v])}</td>)}<td data-l={p("Bez rada")}>{[...(zbroj.blagdan ? [`${p("Blagdan")} ${satiIspis(zbroj.blagdan)}`] : []), ...Object.entries(zbroj.odsutnosti).map(([v, n]) => `${p(ODSUTNOSTI[v as VrstaOdsutnosti].naziv)} ${satiIspis(n)}`)].join(", ")}</td>{mijenja && <td className="bez-ispisa" />}</tr></tfoot></table>
                {(zbroj.nedjeljom > 0 || zbroj.blagdanom > 0) && <p className="razmak-gore">{p`Rad nedjeljom: ${satiIspis(zbroj.nedjeljom)}, rad blagdanom: ${satiIspis(zbroj.blagdanom)}.`}</p>}
                {potvrda && <p className="mut razmak-gore">{p("Potvrdio")} {potvrda.potvrdio}, {kada(potvrda.kada)}</p>}
              </>)}</Evidencija>
          </>
        );
      }}</Ucitano>
    </>
  );
}

function SatiDana({ d, s, spremi, odustani }: { d: DanEvidencije; s: ReturnType<typeof useSlanje>; spremi: (t: object) => void; odustani: () => void }) {
  const [greska, javi] = useState(""), vrste = Object.keys(VRSTE_SATI) as VrstaSati[];
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e), sati = vrste.map((v) => [v, procitaj(f[v] ?? "")] as const), krivi = sati.find(([, c]) => c === null);
      if (krivi) return javi(tr`${tr(VRSTE_SATI[krivi[0]])} upišite kao 7,5.`);
      javi("");
      spremi({ pocetak: ili(f.pocetak), kraj: ili(f.kraj), ...Object.fromEntries(sati.map(([v, c]) => [v, c! / 100])) });
    }}>
      <div className="cetiri"><Polje naziv={tr("Početak")} name="pocetak" type="time" defaultValue={d.pocetak} /><Polje naziv={tr("Kraj")} name="kraj" type="time" defaultValue={d.kraj} />
        {vrste.map((v) => <Polje key={v} naziv={tr(VRSTE_SATI[v])} name={v} className="desno" inputMode="decimal" autoFocus={v === "redovni"} defaultValue={d[v] ? satiIspis(d[v]) : ""} />)}</div>
      <p className="mut">{tr("Noćni sati i teren dio su redovnih i prekovremenih sati.")}</p>
      <Greska>{greska || s.greska}</Greska><div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
}
