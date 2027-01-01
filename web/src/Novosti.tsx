import { datum } from "./oblik.ts";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ispisi } from "../../src/iznos.ts";
import { OBVEZE_NAJMA } from "../../src/najam.ts";
import type { Novost } from "../../src/novosti.ts";
import { Ikona, type ImeIkone, Radnja } from "./dijelovi.tsx";
import { mnozina, tr } from "./jezik.ts";
import { VERZIJA } from "./OAplikaciji.tsx";
import { type Dogadaj, type Sklonjeno, uskladi, vidljivi } from "./sklonjeno.ts";

interface Stavka extends Dogadaj { ikona: ImeIkone; tekst: string; put: string; hitno?: boolean; klik?: () => void }

const dan = (d: string) => datum(d).slice(0, 6);
const razdoblje = (o: string) => { const [g, d] = o.split("-") as [string, string]; return d.startsWith("T") ? tr`${d.slice(1)}. tromjesečje ${g}.` : `${Number(d)}/${g}`; };
const racuna = (n: number) => mnozina(n, "račun", "računa", "računa");

function uStavku(n: Novost): Stavka {
  const jedna = (kljuc: string) => ({ kljuc, koliko: 1 }), vise = (koliko: number) => ({ kljuc: n.vrsta, koliko });
  switch (n.vrsta) {
    case "pdv-kasni": return { ...vise(n.koliko), ikona: "pdv", hitno: true, put: "pdv", tekst: tr`Nezaključen PDV nakon roka: ${n.koliko}` };
    case "pdv-rok": return { ...jedna(`pdv ${n.oznaka}`), ikona: "pdv", put: `pdv/${n.oznaka}`, tekst: tr`PDV za ${razdoblje(n.oznaka)}: predati do ${dan(n.rok)}` };
    case "joppd": return { ...jedna(`joppd ${n.isplata}`), ikona: "place", put: `place/joppd:${n.isplata}`, tekst: tr`JOPPD za isplatu ${dan(n.isplata)}: predati do ${dan(n.rok)}` };
    case "neposlani": return { ...vise(n.koliko), ikona: "izlazni", hitno: true, put: "izlazni", tekst: tr`Računi koji nisu prošli slanje: ${n.koliko}` };
    case "odbijen": return { ...jedna(`odbijen ${n.id}`), ikona: "izlazni", hitno: true, put: `izlazni/${n.id}`, tekst: tr`Kupac je odbio račun ${n.oznaka}` };
    case "certifikat": return { ...jedna(`certifikat ${n.do} ${n.istekao}`), ikona: "potpis", hitno: n.istekao, put: "#/klijenti", tekst: n.istekao ? tr`Certifikat za fiskalizaciju istekao je ${dan(n.do)}` : tr`Certifikat za fiskalizaciju vrijedi do ${dan(n.do)}` };
    case "pitanja": return { ...vise(n.koliko), ikona: "dokumenti", put: "dokumenti", tekst: tr`Pitanja o dokumentima: ${n.koliko}` };
    case "istek": return { ...jedna(`istek ${n.id} ${n.do} ${n.isteklo}`), ikona: "arhiv", hitno: n.isteklo, put: `arhiv/${n.id}`, tekst: n.isteklo ? tr`Isteklo ${dan(n.do)}: ${n.naziv}` : tr`Istječe ${dan(n.do)}: ${n.naziv}` };
    case "najam-kasni": return { ...vise(n.koliko), ikona: "najmovi", hitno: true, put: "najmovi", tekst: tr`Najmoprimci kasne: ${ispisi(n.iznos)} EUR` };
    case "najam-istjece": return { ...jedna(`najam-istjece ${n.id} ${n.do}`), ikona: "najmovi", put: `najmovi/${n.id}`, tekst: tr`Ugovor o najmu istječe ${dan(n.do)}: ${n.najmoprimac}` };
    case "najam-rok": return { ...jedna(n.kljuc), ikona: "najam", put: "najam", tekst: n.iznos === null ? tr`${tr(OBVEZE_NAJMA[n.obveza].naziv)}: do ${dan(n.rok)}` : tr`${tr(OBVEZE_NAJMA[n.obveza].naziv)}, ${ispisi(n.iznos)} EUR: do ${dan(n.rok)}` };
    case "kupci-kasne": return { ...vise(n.koliko), ikona: "otvorene", put: "otvorene", tekst: tr`Kupci kasne: ${racuna(n.koliko)}, ${ispisi(n.iznos)} EUR` };
    case "nase-dospjelo": return { ...vise(n.koliko), ikona: "otvorene", put: "otvorene/dugujemo", tekst: tr`Dospjelo za plaćanje: ${racuna(n.koliko)}, ${ispisi(n.iznos)} EUR` };
  }
}

const citaj = <T,>(k: string, inace: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return inace; } };

function useNadogradnja(korisnikId: string): Stavka | null {
  const sada = VERZIJA.commit ?? VERZIJA.broj, k = `verzija ${korisnikId}`, [prije, zapamti] = useState(() => localStorage.getItem(k));
  const vidjeno = () => { localStorage.setItem(k, sada); zapamti(sada); };
  useEffect(() => { if (!prije) vidjeno(); }, []);
  return prije && prije !== sada ? { kljuc: "nadogradnja", koliko: 1, ikona: "o-aplikaciji", tekst: tr("Aldo je nadograđen"), put: "#/o-aplikaciji", klik: vidjeno } : null;
}

export function Novosti({ korisnikId, tvrtkaId, novosti, naProvjeri, kljuc }: { korisnikId: string; tvrtkaId: string | undefined; novosti: Novost[] | undefined; naProvjeri: number; kljuc: string }) {
  const spremnik = `novosti ${korisnikId} ${tvrtkaId ?? ""}`, nadogradnja = useNadogradnja(korisnikId);
  const [s, postavi] = useState<{ spremnik: string; sklonjeno: Sklonjeno }>({ spremnik: "", sklonjeno: {} });
  const [otvoren, otvori] = useState(false), okvir = useRef<HTMLElement>(null), red = useRef<HTMLUListElement>(null), [stane, izmjeri] = useState(99);
  const sklonjeno = s.spremnik === spremnik ? s.sklonjeno : citaj<Sklonjeno>(spremnik, {});
  const spremi = (x: Sklonjeno) => { localStorage.setItem(spremnik, JSON.stringify(x)); postavi({ spremnik, sklonjeno: x }); };

  const klijenta: Stavka[] = !tvrtkaId || !novosti ? [] : [
    ...novosti.map(uStavku), ...(naProvjeri ? [{ kljuc: "provjera", koliko: naProvjeri, ikona: "provjera" as const, put: "provjera", tekst: tr`Čeka vas: ${naProvjeri}` }] : []),
  ].map((x) => ({ ...x, put: x.put === "#/klijenti" ? `#/klijenti/${tvrtkaId}` : `#/t/${tvrtkaId}/${x.put}` }));
  const vaznost = (x: Stavka) => (x.hitno ? 0 : x.kljuc === "provjera" ? 1 : 2);
  const sve = [...klijenta].sort((a, b) => vaznost(a) - vaznost(b)), stavke = [...vidljivi(sklonjeno, sve), ...(nadogradnja ? [nadogradnja] : [])];
  const potpis = sve.map((x) => `${x.kljuc}=${x.koliko}`).join();
  useEffect(() => { if (novosti) { const x = uskladi(sklonjeno, sve); if (JSON.stringify(x) !== JSON.stringify(sklonjeno)) spremi(x); } }, [spremnik, potpis, !novosti]);
  const skloni = (x: Stavka) => { if (x.klik) x.klik(); else spremi({ ...sklonjeno, [x.kljuc]: x.koliko }); };
  const sklonjenih = sve.length - vidljivi(sklonjeno, sve).length, ima = stavke.length > 0;

  useEffect(() => otvori(false), [kljuc]);
  useEffect(() => {
    if (!otvoren) return;
    const kraj = new AbortController(), o = { signal: kraj.signal };
    addEventListener("keydown", (e) => { if (e.key === "Escape") { otvori(false); okvir.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus(); } }, o);
    addEventListener("pointerdown", (e) => { if (!okvir.current?.contains(e.target as Node)) otvori(false); }, o);
    return () => kraj.abort();
  }, [otvoren]);
  useLayoutEffect(() => {
    const u = red.current;
    if (!u) return;
    const mjeri = () => { const d = [...u.children] as HTMLElement[]; izmjeri(d.filter((x) => x.offsetTop === d[0]?.offsetTop).length); };
    mjeri();
    const r = new ResizeObserver(mjeri);
    r.observe(u);
    return () => r.disconnect();
  }, [potpis, stavke.length]);

  const redak = (x: Stavka, i: number, sakriven = false): ReactNode => (
    <li key={x.kljuc} className={x.hitno ? "hitno" : undefined} inert={sakriven}><a href={x.put} title={x.tekst} onClick={x.klik}><Ikona ime={x.ikona} /><span>{x.tekst}</span></a>
      <Radnja ikona="prekini" naziv={tr("Skloni")} aria-label={tr`Skloni: ${x.tekst}`} onClick={() => skloni(x)} /></li>);
  const jos = Math.max(0, stavke.length - stane), sklopka = stavke.length > 1 || sklonjenih > 0;
  return (
    <section ref={okvir} className={`novosti bez-ispisa${ima ? "" : " prazno"}`} aria-label={tr("Novosti")}>
      {ima ? <ul ref={red}>{stavke.map((x, i) => redak(x, i, i >= stane))}</ul> : novosti || !tvrtkaId ? <p className="mut">{tr("Nema novosti")}</p> : null}
      {sklopka && <button type="button" className="iko" aria-expanded={otvoren} aria-label={tr("Sve novosti")} onClick={() => otvori(!otvoren)}>{jos > 0 && !otvoren ? `+${jos}` : <Ikona ime="vise" />}<span className="tip" aria-hidden="true">{tr("Sve novosti")}</span></button>}
      {otvoren && <div className="sve"><ul>{stavke.map((x, i) => redak(x, i))}</ul>
        {!ima && <p className="mut">{tr("Nema novosti")}</p>}
        {sklonjenih > 0 && <p><button type="button" className="lnk" onClick={() => spremi({})}>{tr`Vrati sklonjeno (${sklonjenih})`}</button></p>}</div>}
    </section>
  );
}
