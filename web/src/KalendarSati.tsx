import { type CSSProperties, type MouseEvent, useEffect, useState } from "react";
import { ispisi } from "../../src/iznos.ts";
import { type DanEvidencije, ODSUTNOSTI, VRSTE_SATI, vrstaDana, type VrstaSati, zbrojiSate } from "../../src/kadrovska.ts";
import { usePodaci } from "./api.ts";
import { Greska, Ikona } from "./dijelovi.tsx";
import { kalendar, mnozina, tr } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";

const sati = (n: number) => ispisi(Math.round(n * 100), 2, 0);
const uTjednu = (dan: string) => (new Date(dan).getUTCDay() + 6) % 7;
const LEGENDA = [["r1", tr("do 4 sata")], ["r2", tr("do 8")], ["r3", tr("do 10")], ["r4", tr("više od 10")], ["godisnji", tr("Godišnji odmor")], ["odsutan", tr("Druga odsutnost")], ["blagdan", tr("Blagdan")]] as const;

function opis(d: DanEvidencije): string {
  const rad = (Object.keys(VRSTE_SATI) as VrstaSati[]).filter((v) => d[v]).map((v) => `${tr(VRSTE_SATI[v]).toLowerCase()} ${sati(d[v])}`);
  const buduci = d.dan > danas() && !d.upisan && rad.length > 0, bezRada = d.odsutnost ? tr(ODSUTNOSTI[d.odsutnost].naziv) : d.vrsta === "blagdan" ? tr("Blagdan") : "";
  return [...(bezRada ? [bezRada] : []), ...(buduci ? [tr`predviđeno ${sati(d.redovni)}`] : rad)].join(", ") || tr("bez rada");
}

export function KalendarSati({ api, id, mjesec, put, izmjena, odaberi }: { api: string; id: string; mjesec: string; put: (mjesec: string) => string; izmjena: number; odaberi: (dan: string) => void }) {
  const godina = Number(mjesec.slice(0, 4)), p = usePodaci<DanEvidencije[]>(`${api}/kadrovska/vrijeme/godina/${godina}/radnici/${id}`), [nad, postavi] = useState<{ d: DanEvidencije; x: number; y: number; desno: boolean } | null>(null);
  useEffect(() => { if (izmjena) p.osvjezi(); }, [izmjena]);
  if (!p.podaci) return p.greska ? <Greska>{p.greska}</Greska> : <div className="kal-sati" aria-hidden="true" />;
  const dani = p.podaci, g = Number(dani[0]!.dan.slice(0, 4)), danasnji = danas(), z = zbrojiSate(dani.filter((d) => d.dan <= danasnji || d.upisan)), odmor = dani.filter((d) => d.odsutnost === "godisnji" && d.bezRada && d.dan <= danasnji).length;
  const mjeseci = Array.from({ length: 12 }, (_, i) => { const m = `${g}-${String(i + 1).padStart(2, "0")}`, svi = dani.filter((d) => d.dan.startsWith(m)); return { m, svi, prvi: uTjednu(svi[0]!.dan) }; });
  const danOd = (e: MouseEvent) => { const c = (e.target as HTMLElement).closest<HTMLElement>("[data-dan]"); return c && { c, d: dani.find((d) => d.dan === c.dataset.dan)! }; };
  const pokazi = (e: MouseEvent<HTMLElement>) => {
    const n = danOd(e);
    if (!n?.d.zaposlen) return postavi(null);
    const c = n.c.getBoundingClientRect(), o = e.currentTarget.getBoundingClientRect(), x = c.left - o.left + c.width / 2;
    postavi({ d: n.d, x: x > o.width / 2 ? o.width - x : x, y: o.bottom - c.top + 6, desno: x > o.width / 2 });
  };
  return (
    <section className="kal-sati bez-ispisa" aria-label={tr`Radno vrijeme u ${g}. godini`}>
      <div className="bar"><div className="uredu"><a className="iko" href={put(`${g - 1}-${mjesec.slice(5)}`)} aria-label={tr("Prethodna godina")}><Ikona ime="prije" /></a><span>{g}.</span><a className="iko" href={put(`${g + 1}-${mjesec.slice(5)}`)} aria-label={tr("Sljedeća godina")}><Ikona ime="poslije" /></a></div>
        <p className="mut">{[tr`Odrađeno ${sati(z.redovni + z.prekovremeni)} sati`, ...(z.prekovremeni ? [tr`prekovremeno ${sati(z.prekovremeni)}`] : []), ...(odmor ? [`${mnozina(odmor, "dan", "dana", "dana")} ${tr("godišnjeg odmora")}`] : [])].join(", ")}</p></div>
      <div className="kal-godina" onMouseOver={pokazi} onMouseLeave={() => postavi(null)} onClick={(e) => { const n = danOd(e); if (n?.d.zaposlen) odaberi(n.d.dan); }}>
        {mjeseci.map(({ m, svi, prvi }) => (
          <div key={m} className="kal-mjesec" style={{ "--tjedana": Math.ceil((prvi + svi.length) / 7) } as CSSProperties}>
            <a href={put(m)} aria-current={m === mjesec ? "true" : undefined}>{new Date(`${m}-15T12:00`).toLocaleDateString(kalendar, { month: "short" }).replace(".", "")}</a>
            <div className="kal-dani" aria-hidden="true">{svi.map((d, i) => <i key={d.dan} data-dan={d.dan} className={`${vrstaDana(d, danasnji)}${d.dan === danasnji ? " danas" : ""}`} style={i ? undefined : ({ "--prvi": prvi + 1 } as CSSProperties)} />)}</div>
          </div>))}
        {nad && <span className="kal-opis" style={{ [nad.desno ? "right" : "left"]: Math.max(0, nad.x - 24), bottom: nad.y }}>{new Date(`${nad.d.dan}T12:00`).toLocaleDateString(kalendar, { weekday: "short" })} {datum(nad.d.dan)} <b>{opis(nad.d)}</b></span>}
      </div>
      <p className="kal-legenda">{LEGENDA.map(([v, naziv]) => <span key={v}><i className={v} />{naziv}</span>)}</p>
    </section>);
}
