import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { posalji, uBase64, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { Izbor } from "./Izbor.tsx";
import { naslikajStranicu, otvoriPdf, type Pdf } from "./Ispis.tsx";
import { tr } from "./jezik.ts";
import { datum, kada } from "./oblik.ts";

interface PoljeUnosa { ime: string; naziv: string; tajno?: boolean; neobvezno?: boolean; datoteka?: string }
interface Opis { vlasnik: string; izdao: string; vrijediDo: string; kvalificiran: boolean }
interface Moji {
  nacini: { vrsta: string; naziv: string; opis: string; polja: PoljeUnosa[] }[];
  certifikati: (Opis & { id: string; nacin: string; uzPotpis: PoljeUnosa[]; upotrebljiv: boolean })[];
}
const OZNAKA = { w: 200, h: 54 };
interface Mjesto { stranica: number; x: number; y: number }
interface List { w: number; h: number }

const uGranicama = (x: number, y: number, l: List) => ({ x: Math.max(0, Math.min(x, 1 - OZNAKA.w / l.w)), y: Math.max(0, Math.min(y, 1 - OZNAKA.h / l.h)) });

async function unosIz(f: HTMLFormElement, polja: PoljeUnosa[]): Promise<Record<string, string>> {
  const d = new FormData(f), u: Record<string, string> = {};
  for (const { ime } of polja) { const v = d.get(ime); if (v instanceof File) u[ime] = uBase64(new Uint8Array(await v.arrayBuffer())); else if (v) u[ime] = v; }
  return u;
}
const Unos = ({ polja }: { polja: PoljeUnosa[] }) => polja.map((y) => <Polje key={y.ime} naziv={tr(y.naziv)} name={y.ime} type={y.datoteka ? "file" : y.tajno ? "password" : "text"} accept={y.datoteka} autoComplete="off" required={!y.neobvezno} />);
const opisCertifikata = (c: Opis) => `${c.izdao}, ${tr`vrijedi do ${datum(c.vrijediDo.slice(0, 10))}`}${c.kvalificiran ? `, ${tr("kvalificirani")}` : ""}`;

export function Potpisivanje({ api, naziv, ucitaj, dokumentId, zatvori, potpisano }: { api: string; naziv: string; ucitaj: () => Promise<Pdf>; dokumentId?: string; zatvori: () => void; potpisano?: () => void }) {
  const okvir = useRef<HTMLDialogElement>(null), dokument = useRef<PDFDocumentProxy | null>(null), p = usePodaci<Moji>("/ja/potpisi"), s = useSlanje();
  const [pdf, zapamti] = useState<Pdf>(), [listovi, sloziListove] = useState<List[]>([]), [greska, javi] = useState<string>();
  const [odabran, odaberi] = useState(""), [dodaje, dodaj] = useState(false), [vidljivo, prikazi] = useState(true), [mjesto, smjesti] = useState<Mjesto>(), [gotov, zavrsi] = useState<{ dokumentId: string; naziv: string }>();
  useEffect(() => { okvir.current!.showModal(); }, []);
  useEffect(() => {
    let vrijedi = true;
    (async () => {
      const x = await ucitaj(), d = await otvoriPdf(x);
      if (!vrijedi) return void d.loadingTask.destroy();
      dokument.current = d;
      const l: List[] = [];
      for (let i = 1; i <= d.numPages; i++) { const v = (await d.getPage(i)).getViewport({ scale: 1 }); l.push({ w: v.width, h: v.height }); }
      if (!vrijedi) return;
      const zadnji = l.at(-1)!;
      zapamti(x); sloziListove(l);
      smjesti({ stranica: l.length, ...uGranicama(1 - (OZNAKA.w + 40) / zadnji.w, 1 - (OZNAKA.h + 60) / zadnji.h, zadnji) });
    })().catch((e) => { if (vrijedi) javi((e as Error).message); });
    return () => { vrijedi = false; dokument.current?.loadingTask.destroy(); dokument.current = null; };
  }, []);

  const upotrebljivi = p.podaci?.certifikati.filter((c) => c.upotrebljiv) ?? [], c = upotrebljivi.find((x) => x.id === odabran) ?? upotrebljivi[0];
  const potpisi = (f: HTMLFormElement) => s.salji(async () => {
    const uz = await unosIz(f, c!.uzPotpis);
    zavrsi(await posalji(`${api}/potpisi`, { certifikatId: c!.id, uz, ...(dokumentId ? { dokumentId } : { naziv: pdf!.naziv, pdf: pdf!.sadrzaj }), ...(vidljivo && { mjesto }) }));
    potpisano?.();
  });
  return createPortal(
    <dialog ref={okvir} className="pregled" aria-label={tr("Digitalni potpis")} onClose={(e) => { if (e.target === e.currentTarget) zatvori(); }} onCancel={(e) => { if (s.zauzet) e.preventDefault(); }}>
      <div className="bar"><strong>{gotov ? gotov.naziv : naziv}</strong><div className="act"><Radnja ikona="prekini" naziv={tr("Zatvori")} className="krajnji" disabled={s.zauzet} onClick={() => okvir.current!.close()} /></div></div>
      {gotov ? (
        <div className="obrazac">
          <p role="status">{tr("Dokument je potpisan i spremljen na ekranu Dokumenti.")}</p>
          <div className="act"><a className="gumb go" href={`/api/v1${api}/dokumenti/${gotov.dokumentId}`} download>{tr("Preuzmi potpisani PDF")}</a><Radnja ikona="prekini" naziv={tr("Zatvori")} onClick={() => okvir.current!.close()} /></div>
        </div>
      ) : <>
        <Ucitano p={p}>{(m) => dodaje || !m.certifikati.length ? <NoviCertifikat nacini={m.nacini} odustani={m.certifikati.length ? () => dodaj(false) : undefined} gotovo={(id) => { odaberi(id); dodaj(false); p.osvjezi(); }} /> : (
          <form className="obrazac" onSubmit={(e) => { e.preventDefault(); potpisi(e.currentTarget); }}>
            {c ? <>
              <div className="two">
                <div><Izbor naziv={tr("Potpisuje")} vrijednost={c.id} promijeni={odaberi} mogucnosti={upotrebljivi.map((y) => ({ id: y.id, naziv: y.vlasnik, opis: `${tr(y.nacin)}, ${opisCertifikata(y)}` }))} /><p className="mut sitno-slovo">{opisCertifikata(c)}</p></div>
                <Unos key={c.id} polja={c.uzPotpis} />
              </div>
              <label className="kvacica"><input type="checkbox" checked={vidljivo} onChange={(e) => prikazi(e.target.checked)} /> {tr("Vidljiva oznaka na dokumentu")}</label>
              {vidljivo && <p className="mut">{tr("Kliknite na stranicu gdje želite oznaku.")}</p>}
            </> : <p className="mut">{tr("Vaši certifikati su istekli ili se na ovom računalu ne mogu koristiti.")}</p>}
            <Greska>{s.greska}</Greska>
            <div className="act">
              {c && <button className="go" disabled={s.zauzet || !pdf}>{s.zauzet ? tr("Potpisujem") : tr("Potpiši")}</button>}
              <button type="button" disabled={s.zauzet} onClick={() => dodaj(true)}>{tr("Dodaj certifikat")}</button>
              {(c ?? m.certifikati[0]) && <Radnja ikona="prekini" naziv={tr("Ukloni certifikat iz Alda")} disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`/ja/potpisi/${(c ?? m.certifikati[0]!).id}/ukloni`); odaberi(""); p.osvjezi(); })} />}
            </div>
          </form>)}</Ucitano>
        <Greska>{greska}</Greska>
        {!pdf && !greska && <p className="mut" aria-busy="true">{tr("Učitavam")}</p>}
        <div className="listovi">{listovi.map((l, i) => (
          <Stranica key={i} d={dokument} broj={i + 1} l={l} ukupno={listovi.length} mjesto={vidljivo && c && !dodaje && mjesto?.stranica === i + 1 ? mjesto : undefined} ime={c?.vlasnik ?? ""}
            postavi={vidljivo && c && !dodaje ? (x, y) => smjesti({ stranica: i + 1, ...uGranicama(x - OZNAKA.w / l.w / 2, y - OZNAKA.h / l.h / 2, l) }) : undefined} />))}</div>
      </>}
    </dialog>, document.body);
}

function Stranica({ d, broj, l, ukupno, mjesto, ime, postavi }: { d: React.RefObject<PDFDocumentProxy | null>; broj: number; l: List; ukupno: number; mjesto?: Mjesto; ime: string; postavi?: (x: number, y: number) => void }) {
  const platno = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (d.current) naslikajStranicu(d.current, broj, platno.current!, 2).catch(() => { }); }, []);
  return (
    <div className={`za-potpis ${postavi ? "bira" : ""}`} onClick={postavi && ((e) => { const o = platno.current!.getBoundingClientRect(); postavi((e.clientX - o.left) / o.width, (e.clientY - o.top) / o.height); })}>
      <canvas ref={platno} style={{ aspectRatio: `${l.w} / ${l.h}` }} role="img" aria-label={tr`Stranica ${broj} od ${ukupno}`} />
      {mjesto && <div className="oznaka-potpisa" style={{ left: `${mjesto.x * 100}%`, top: `${mjesto.y * 100}%`, width: `${(OZNAKA.w / l.w) * 100}%`, height: `${(OZNAKA.h / l.h) * 100}%` }}><strong>{ime}</strong></div>}
    </div>);
}

function NoviCertifikat({ nacini, gotovo, odustani }: { nacini: Moji["nacini"]; gotovo: (id: string) => void; odustani?: () => void }) {
  const [vrsta, odaberi] = useState(nacini[0]!.vrsta), [nadjeni, ponudi] = useState<{ svi: (Opis & { otisak: string })[]; unos: Record<string, string> }>(), [otisak, izaberi] = useState(""), s = useSlanje(), n = nacini.find((y) => y.vrsta === vrsta)!;
  const dodaj = async (o: string, unos: Record<string, string>) => gotovo((await posalji<{ id: string }>("/ja/potpisi", { nacin: vrsta, unos, otisak: o })).id);
  return (
    <form className="obrazac" onSubmit={(e) => {
      e.preventDefault();
      const f = e.currentTarget;
      s.salji(async () => {
        if (nadjeni) return dodaj(otisak, nadjeni.unos);
        const unos = await unosIz(f, n.polja), svi = await posalji<(Opis & { otisak: string })[]>("/ja/potpisi/pronadji", { nacin: vrsta, unos });
        if (svi.length === 1) return dodaj(svi[0]!.otisak, unos);
        ponudi({ svi, unos }); izaberi(svi[0]!.otisak);
      });
    }}>
      <h2>{tr("Dodaj certifikat")}</h2>
      {nacini.length > 1 && !nadjeni && <div className="seg">{nacini.map((y) => <button key={y.vrsta} type="button" aria-pressed={y.vrsta === vrsta} disabled={s.zauzet} onClick={() => odaberi(y.vrsta)}>{tr(y.naziv)}</button>)}</div>}
      {nadjeni ? <Izbor naziv={tr("Certifikat")} vrijednost={otisak} promijeni={izaberi} mogucnosti={nadjeni.svi.map((y) => ({ id: y.otisak, naziv: y.vlasnik, opis: opisCertifikata(y) }))} />
        : <><p className="mut">{tr(n.opis)}</p><div className="two" key={vrsta}><Unos polja={n.polja} /></div></>}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{s.zauzet ? tr("Tražim") : nadjeni || n.polja.length ? tr("Dodaj") : tr("Pronađi certifikate")}</button>{(odustani || nadjeni) && <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => (nadjeni ? ponudi(undefined) : odustani!())} />}</div>
    </form>);
}

export interface PotpisDokumenta { vlasnik: string | null; izdao: string | null; kada: string | null; ispravan: boolean | null; zadnji: boolean }
export function Potpisi({ potpisi }: { potpisi: PotpisDokumenta[] | null }) {
  if (!potpisi) return <p className="pitanje">{tr("Potpise u ovom dokumentu Aldo ne može provjeriti.")}</p>;
  if (!potpisi.length) return null;
  return (
    <div className="razmak">
      <ul className="redovi">{potpisi.map((y, i) => (
        <li key={i}><span>{y.vlasnik ?? tr("Nepoznat potpisnik")}<small className="mut"> {[y.izdao, y.kada && kada(y.kada)].filter(Boolean).join(", ")}</small></span>
          <span className={y.ispravan && y.zadnji ? "mut" : "istaknuto"}>{y.ispravan === null ? tr("Aldo ne može provjeriti ovaj potpis") : !y.ispravan ? tr("Potpis ne vrijedi, dokument je mijenjan") : y.zadnji ? tr("Dokument nije mijenjan od potpisa") : tr("Dokument je nakon potpisa dopunjen")}</span></li>))}</ul>
      <p className="mut sitno-slovo">{tr("Aldo provjerava je li dokument mijenjan, ali ne i je li certifikat opozvan ni tko mu jamči.")}</p>
    </div>);
}
