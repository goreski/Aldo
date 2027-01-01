import { type MouseEvent, useEffect, useState } from "react";
import { Radnja } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";
import { mjesta, vratiSeNa } from "./povratak.ts";
import { Video } from "./Video.tsx";

export interface Dio { naziv: string; put: string }

function useNaslov(kljuc: string): string {
  const [n, postavi] = useState({ kljuc: "", naslov: "" });
  useEffect(() => {
    const okvir = document.querySelector("main.body")!;
    const f = () => {
      const h = okvir.querySelector("h1")?.cloneNode(true) as HTMLElement | undefined;
      h?.querySelectorAll(".samo-ispis").forEach((y) => y.remove());
      const naslov = h?.textContent?.trim() ?? "";
      postavi((s) => (s.kljuc === kljuc && s.naslov === naslov ? s : { kljuc, naslov }));
    };
    f();
    const m = new MutationObserver(f);
    m.observe(okvir, { childList: true, subtree: true, characterData: true });
    return () => m.disconnect();
  }, [kljuc]);
  return n.kljuc === kljuc ? n.naslov : "";
}

export function Putanja({ kljuc, dijelovi, zadnji, klijent, video }: { kljuc: string; video: string; dijelovi: Dio[]; zadnji: string | undefined; klijent: string }) {
  const naslov = useNaslov(kljuc), ekran = dijelovi.at(-1)!;
  const ovdje = zadnji ?? (naslov === ekran.naziv ? "" : naslov), svi = ovdje ? [...dijelovi, { naziv: ovdje, put: "" }] : dijelovi;
  useEffect(() => mjesta.nazovi(zadnji ? `${ekran.naziv} ${zadnji}` : ovdje || ekran.naziv, klijent), [kljuc, zadnji, ovdje, ekran.naziv, klijent]);
  const { prije, imaPrije } = mjesta, iznad = svi.at(-2);
  const naziv = prije?.naziv ? tr`Natrag: ${prije.klijent === klijent || !prije.klijent ? prije.naziv : `${prije.naziv}, ${prije.klijent}`}` : imaPrije || !iznad ? tr("Natrag") : tr`Natrag: ${iznad.naziv}`;
  const idi = (put: string) => (e: MouseEvent) => { if (e.ctrlKey || e.metaKey || e.shiftKey || mjesta.prije?.put !== put) return; e.preventDefault(); history.back(); };
  return (
    <div className="putanja bez-ispisa">
      <Radnja ikona="prije" naziv={naziv} disabled={!imaPrije && !iznad} onClick={() => { if (imaPrije) history.back(); else vratiSeNa(iznad!.put); }} />
      <nav aria-label={tr("Putanja")}><ol>{svi.map((d, i) => (
        <li key={i}>{i === svi.length - 1 ? <span aria-current="page" title={d.naziv}>{d.naziv}</span> : <a href={d.put} onClick={idi(d.put)}>{d.naziv}</a>}</li>))}</ol></nav>
      <Video ekran={video} />
    </div>
  );
}
