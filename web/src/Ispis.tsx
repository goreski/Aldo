import type { PDFDocumentProxy } from "pdfjs-dist";
import radnik from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { dohvati, posalji, preuzmi, spremi } from "./api.ts";
import { Greska, Radnja } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";
import { Potpisivanje } from "./Potpis.tsx";
import { snimi } from "./snimka.ts";
import { zaIspis } from "./uIspisu.ts";

export interface Obrazac { naziv: string; put: string; xml?: { naziv: string; put: string }[] }
export interface Pdf { naziv: string; sadrzaj: string }

const bajtovi = (b: string) => Uint8Array.from(atob(b), (z) => z.charCodeAt(0));

export async function otvoriPdf(p: Pdf): Promise<PDFDocumentProxy> {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = radnik;
  return getDocument({ data: bajtovi(p.sadrzaj) }).promise;
}
export async function naslikajStranicu(d: PDFDocumentProxy, broj: number, c: HTMLCanvasElement, mjera: number): Promise<{ polozeno: boolean }> {
  const s = await d.getPage(broj), v = s.getViewport({ scale: mjera });
  c.width = v.width; c.height = v.height;
  await s.render({ canvas: c, viewport: v }).promise;
  return { polozeno: v.width > v.height };
}
async function naslikaj(d: PDFDocumentProxy, u: HTMLElement, mjera: number): Promise<void> {
  const platna: HTMLCanvasElement[] = [];
  for (let i = 1; i <= d.numPages; i++) {
    const c = document.createElement("canvas");
    c.setAttribute("role", "img"); c.setAttribute("aria-label", tr`Stranica ${i} od ${d.numPages}`);
    c.className = (await naslikajStranicu(d, i, c, mjera)).polozeno ? "list polozeno" : "list";
    platna.push(c);
  }
  u.replaceChildren(...platna);
}

export function Ispis({ obrasci, x }: { obrasci?: Obrazac[]; x: { api: string; tvrtka: { razina: string } } }) {
  const [otvoren, otvori] = useState(false), [greska, javi] = useState<string>();
  const datoteke = obrasci?.flatMap((o) => o.xml ?? []) ?? [];
  return (
    <>
      <Radnja ikona="ispis" naziv={tr("Ispiši")} className="bez-ispisa krajnji" aria-haspopup="dialog" onClick={() => { javi(undefined); otvori(true); }} />
      {datoteke.map((d) => <Radnja key={d.put} ikona="xml" naziv={d.naziv} className="bez-ispisa krajnji" onClick={() => preuzmi(d.put).catch((e) => { javi((e as Error).message); otvori(true); })} />)}
      {otvoren && <Pregled api={x.api} potpisuje={x.tvrtka.razina !== "cita"} obrasci={obrasci} greska={greska} zatvori={() => otvori(false)} />}
    </>
  );
}

function Pregled({ api, potpisuje, obrasci, greska: pocetna, zatvori }: { api: string; potpisuje: boolean; obrasci?: Obrazac[]; greska?: string; zatvori: () => void }) {
  const okvir = useRef<HTMLDialogElement>(null), listovi = useRef<HTMLDivElement>(null), dokument = useRef<PDFDocumentProxy | null>(null);
  const [koji, odaberi] = useState(0), [pdf, zapamti] = useState<Pdf | null>(null), [greska, javi] = useState(pocetna), [stanje, postavi] = useState<"ucitava" | "spremno" | "ispis" | "greska">("ucitava"), [potpis, otvoriPotpis] = useState(false);
  const o = obrasci?.[koji], put = o?.put;
  useEffect(() => { okvir.current!.showModal(); }, []);
  useEffect(() => {
    let vrijedi = true;
    postavi("ucitava"); zapamti(null);
    const naslov = document.querySelector("#app h1")?.textContent?.trim() || "Aldo";
    (async () => {
      const p = put ? await dohvati<Pdf>(put) : await posalji<Pdf>(`${api}/ispis`, { naslov, stranice: await zaIspis(snimi) });
      const d = await otvoriPdf(p);
      if (!vrijedi) return void d.loadingTask.destroy();
      dokument.current = d;
      await naslikaj(d, listovi.current!, 2);
      if (vrijedi) { zapamti(p); postavi("spremno"); }
    })().catch((e) => { if (vrijedi) { javi((e as Error).message); postavi("greska"); listovi.current?.replaceChildren(); } });
    return () => { vrijedi = false; dokument.current?.loadingTask.destroy(); dokument.current = null; };
  }, [api, put]);
  const ispisi = async () => {
    postavi("ispis");
    try {
      if (dokument.current!.numPages <= 30) await naslikaj(dokument.current!, listovi.current!, 3.5);
      flushSync(() => postavi("spremno"));
      print();
    } catch (e) { javi((e as Error).message); postavi("spremno"); }
  };
  return createPortal(
    <dialog ref={okvir} className="pregled" aria-label={tr("Pregled ispisa")} onClose={(e) => { if (e.target === e.currentTarget) zatvori(); }} onClick={(e) => { if (e.target === e.currentTarget) okvir.current!.close(); }}>
      <div className="bar">
        {obrasci && obrasci.length > 1 ? <div className="seg">{obrasci.map((y, i) => <button key={y.put} type="button" aria-pressed={i === koji} onClick={() => { javi(undefined); odaberi(i); }}>{y.naziv}</button>)}</div> : <strong>{o?.naziv ?? tr("Pregled ispisa")}</strong>}
        <div className="act">
          {o?.xml?.map((d) => <Radnja key={d.put} ikona="xml" naziv={d.naziv} onClick={() => preuzmi(d.put).catch((e) => javi((e as Error).message))} />)}
          {potpisuje && <Radnja ikona="potpis" naziv={tr("Potpiši")} disabled={!pdf} onClick={() => otvoriPotpis(true)} />}
          <Radnja ikona="preuzmi" naziv={tr("Preuzmi PDF")} disabled={!pdf} onClick={() => spremi(pdf!.naziv, bajtovi(pdf!.sadrzaj), "application/pdf")} />
          <Radnja ikona="ispis" className="go" naziv={tr("Ispiši")} autoFocus disabled={stanje !== "spremno"} onClick={ispisi} />
          <Radnja ikona="prekini" naziv={tr("Zatvori")} className="krajnji" onClick={() => okvir.current!.close()} />
        </div>
      </div>
      <Greska>{greska}</Greska>
      {stanje === "ucitava" && <p className="mut" aria-busy="true">{tr("Učitavam")}</p>}
      <div ref={listovi} className="listovi" />
      {potpis && <Potpisivanje api={api} naziv={o?.naziv ?? pdf!.naziv} ucitaj={async () => pdf!} zatvori={() => otvoriPotpis(false)} />}
    </dialog>, document.body);
}
