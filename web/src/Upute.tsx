import { useEffect, useMemo, useRef, useState } from "react";
import { jezikStranice } from "./prikaz.ts";
import { tr } from "./jezik.ts";
import { type Svoj, Tekst } from "./Tekst.tsx";
import { bezOznaka, odjeljci, redoslijed, sidro, trazi } from "./upute.ts";
import { usePamti } from "./povratak.ts";

const poNazivu = (d: Record<string, string>, nastavak: RegExp) => Object.fromEntries(Object.entries(d).map(([put, x]) => [put.split("/").at(-1)!.replace(nastavak, ""), x]));
const TEKSTOVI = poNazivu(import.meta.glob<string>("../upute/*.md", { query: "?raw", import: "default", eager: true }), /\.md$/);
const SLIKE = poNazivu(import.meta.glob<string>("../upute/slike/*.webp", { query: "?url", import: "default", eager: true }), /$/);
const { README = "" } = TEKSTOVI, REDOM = redoslijed(README).filter((p) => TEKSTOVI[p]);
const naslovPoglavlja = (p: string) => odjeljci(TEKSTOVI[p]!)[0]!.naslov;
const kamo = (poglavlje: string, naslov?: string) => `#/upute/${poglavlje}${naslov ? `/${naslov}` : ""}`;

const svoj = (poglavlje: string): Svoj => ({
  veza: (h, t) => {
    const m = /^([\w-]*)(?:\.md)?(?:#(.+))?$/.exec(h);
    return m ? <a href={kamo(m[1] || poglavlje, m[2])}>{t}</a> : <a href={h} target="_blank" rel="noreferrer">{t}</a>;
  },
  slika: (n, opis) => { const s = SLIKE[n.replace("slike/", "")]; return s && <a className="slika-uputa" href={s} target="_blank" rel="noreferrer" title={tr("Otvori u punoj veličini")}><img src={s} alt={opis} /></a>; },
  naslov: (razina, t) => { const id = sidro(bezOznaka(t)); return razina === 1 ? <h1>{t}</h1> : razina === 2 ? <h2 id={id}>{t}</h2> : <h3 id={id}>{t}</h3>; },
});

export default function Upute({ poglavlje, naslov }: { poglavlje: string | undefined; naslov: string | undefined }) {
  const [upit, postavi] = usePamti("trazi", "");
  const t = poglavlje && poglavlje !== "README" ? TEKSTOVI[poglavlje] : undefined;
  const napomena = jezikStranice() !== "hr" && <p className="mut">{tr("Upute su zasad samo na hrvatskom.")}</p>;
  if (t) return <Poglavlje key={poglavlje} p={poglavlje!} t={t} naslov={naslov} napomena={napomena} />;
  const nadjeno = upit.trim().length > 1 ? trazi(REDOM.map((p) => [p, TEKSTOVI[p]!]), upit) : null;
  return (
    <div className="upute" lang="hr">
      <div className="bar"><h1>{tr("Upute")}</h1><input className="trazi" type="search" placeholder={tr("Traži u uputama")} aria-label={tr("Traži u uputama")} value={upit} onChange={(e) => postavi(e.target.value)} /></div>
      {napomena}
      {!nadjeno ? <Tekst t={README.replace(/^# .*\n/, "")} svoj={svoj("README")} />
        : !nadjeno.length ? <p className="mut">{tr("U uputama toga nema.")}</p>
        : <ul className="redovi">{nadjeno.slice(0, 40).map((n) => <li key={n.poglavlje + n.naslov}><a href={kamo(n.poglavlje, n.naslov === n.naslovPoglavlja ? undefined : sidro(n.naslov))}>{n.naslov === n.naslovPoglavlja ? n.naslov : `${n.naslovPoglavlja}: ${n.naslov}`}<small>{n.isjecak}</small></a></li>)}</ul>}
    </div>
  );
}

function Poglavlje({ p, t, naslov, napomena }: { p: string; t: string; naslov: string | undefined; napomena: React.ReactNode }) {
  const okvir = useRef<HTMLDivElement>(null), dijelovi = useMemo(() => odjeljci(t).filter((o) => o.razina === 2), [t]);
  const i = REDOM.indexOf(p), prije = REDOM[i - 1], poslije = i < 0 ? undefined : REDOM[i + 1];
  useEffect(() => {
    if (!naslov) return;
    let vrijedi = true;
    void Promise.allSettled([...okvir.current!.querySelectorAll("img")].map((s) => s.decode())).then(() => { if (vrijedi) okvir.current?.querySelector(`#${CSS.escape(naslov)}`)?.scrollIntoView(); });
    return () => { vrijedi = false; };
  }, [naslov]);
  const [glava, ...ostalo] = t.split(/\n(?=## )/);
  return (
    <div className="upute" lang="hr" ref={okvir}>
      <Tekst t={glava!} svoj={svoj(p)} />
      {napomena}
      {dijelovi.length > 2 && <nav className="sadrzaj bez-ispisa" aria-label={tr("U ovom poglavlju")}><p className="mut">{tr("U ovom poglavlju")}</p><ul>{dijelovi.map((d) => <li key={d.naslov}><a href={kamo(p, sidro(d.naslov))}>{d.naslov}</a></li>)}</ul></nav>}
      <Tekst t={ostalo.join("\n")} svoj={svoj(p)} />
      <p className="bar gore bez-ispisa">{prije ? <a href={kamo(prije)}>← {naslovPoglavlja(prije)}</a> : <span />}{poslije && <a href={kamo(poslije)}>{naslovPoglavlja(poslije)} →</a>}</p>
    </div>
  );
}
