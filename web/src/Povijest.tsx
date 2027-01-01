import { useEffect, useState } from "react";
import type { Odluka, VrstaZapisa, ZapisPovijesti } from "../../src/server/povijest.ts";
import { dohvati, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { kada } from "./oblik.ts";
import { tr, trPoruka } from "./jezik.ts";
import { usePamti } from "./povratak.ts";

interface Stranica { zapisi: ZapisPovijesti[]; sljedeci: number | null }

const VRSTE: [VrstaZapisa | "", string][] = [["", tr("Sve")], ["prijedlog", tr("Prijedlozi")], ["odluka", tr("Odluke osoba")], ["citanje", tr("Čitanja")], ["neuspjelo", tr("Neuspjelo")]];
const ODLUKE: Record<Odluka, string> = { odobreno: tr("Odobreno"), izmijenjeno: tr("Izmijenjeno"), vraceno: tr("Vraćeno agentu"), odbijeno: tr("Odbačeno"), obrisano: tr("Obrisano"), ponisteno: tr("Poništeno") };
const ponoc = (dan: string, pomak = 0) => { const [g, m, d] = dan.split("-").map(Number); return new Date(g!, m! - 1, d! + pomak).toISOString(); };

export function Povijest({ tvrtkaId }: { tvrtkaId: string }) {
  const [vrsta, promijeni] = usePamti<VrstaZapisa | "">("vrsta", ""), [od, postaviOd] = usePamti("od", ""), [do_, postaviDo] = usePamti("do", ""), [verzija, osvjezi] = useState(0);
  const filtar = { tvrtkaId, ...(vrsta && { vrsta }), ...(od && { od: ponoc(od) }), ...(do_ && { do: ponoc(do_, 1) }) };
  return (
    <>
      <div className="bar"><h1>{tr("Povijest")}</h1><Radnja ikona="osvjezi" naziv={tr("Osvježi")} onClick={() => osvjezi(verzija + 1)} /></div>
      <p className="mut razmak">{tr("Što je umjetna inteligencija čitala i predlagala, kroz povezivanje i kroz razgovor, i što je s prijedlozima odlučeno. Zapisi se ne mogu mijenjati ni brisati.")}</p>
      <div className="raz">
        <div className="seg">{VRSTE.map(([v, n]) => <button key={v} type="button" aria-pressed={v === vrsta} onClick={() => promijeni(v)}>{n}</button>)}</div>
        <div className="oddo">
          <Polje naziv={tr("Od")} type="date" value={od} max={do_ || undefined} onChange={(e) => postaviOd(e.target.value)} />
          <Polje naziv={tr("Do")} type="date" value={do_} min={od || undefined} onChange={(e) => postaviDo(e.target.value)} />
        </div>
      </div>
      <Popis key={JSON.stringify([filtar, verzija])} filtar={filtar} />
    </>
  );
}

export const OstaleRadnje = () => <Popis filtar={{ ostalo: "da", koliko: "20" }} sKlijentom />;

function Popis({ filtar, sKlijentom }: { filtar: Record<string, string>; sKlijentom?: boolean }) {
  const prva = usePodaci<Stranica>(`/povijest${upit(filtar)}`), [ostale, dodaj] = useState<Stranica[]>([]), [broj, zapamti] = usePamti(`stranice ${JSON.stringify(filtar)}`, 0), s = useSlanje();
  const jos = async (prije: number | null, koliko: number) => {
    const nove: Stranica[] = [];
    while (prije !== null && nove.length < koliko) { const n: Stranica = await dohvati(`/povijest${upit({ ...filtar, prije })}`); nove.push(n); prije = n.sljedeci; }
    dodaj((o) => [...o, ...nove]);
    zapamti(ostale.length + nove.length);
  };
  useEffect(() => { if (prva.podaci && broj && !ostale.length) s.salji(() => jos(prva.podaci!.sljedeci, broj)); }, [!prva.podaci]);
  return (
    <Ucitano p={prva}>{(p) => {
      const stranice = [p, ...ostale], zapisi = stranice.flatMap((y) => y.zapisi), { sljedeci } = stranice.at(-1)!;
      return !zapisi.length ? <p className="mut">{Object.keys(filtar).some((k) => k === "vrsta" || k === "od" || k === "do") ? tr("Za ovaj odabir nema zapisa.") : tr("Još ništa.")}</p> : (
        <>
          <table className="stack povijest">
            <thead><tr><th>{tr("Kada")}</th><th>{tr("Tko")}</th>{sKlijentom && <th>{tr("Klijent")}</th>}<th>{tr("Radnja")}</th><th>{tr("Ishod")}</th></tr></thead>
            <tbody>{zapisi.map((z) => (
              <tr key={z.id}>
                <td data-l={tr("Kada")}>{kada(z.kada)}</td><td data-l={tr("Tko")}>{z.ime}</td>{sKlijentom && <td data-l={tr("Klijent")}>{z.tvrtka ?? tr("bez klijenta")}</td>}
                <td data-l={tr("Radnja")}><Opis z={z} /></td><td data-l={tr("Ishod")}><Ishod z={z} /></td>
              </tr>))}
            </tbody>
          </table>
          <Greska>{s.greska}</Greska>
          {sljedeci !== null && <div className="dno"><Radnja ikona="vise" className="blago" naziv={tr("Prikaži još")} disabled={s.zauzet} onClick={() => s.salji(() => jos(sljedeci, 1))} /></div>}
        </>
      );
    }}</Ucitano>
  );
}

function Opis({ z }: { z: ZapisPovijesti }) {
  if (z.vrsta !== "odluka") return <details><summary>{tr(z.opis)}</summary><p className="kljuc mut">{z.radnja} {z.ulaz}</p></details>;
  const { komentar, razlog } = JSON.parse(z.ulaz) as { komentar?: string; razlog?: string };
  return <>{tr(z.opis)}{(komentar ?? razlog) && <small>{komentar ?? razlog}</small>}</>;
}

function Ishod({ z }: { z: ZapisPovijesti }) {
  if (z.greska !== null) return <span className="istaknuto">{trPoruka(z.greska)}</span>;
  if (z.vrsta === "citanje") return <span className="mut">{tr("Pročitano")}</span>;
  if (z.vrsta === "odluka") return <>{z.odluke.map((o) => ODLUKE[o.odluka])}</>;
  const put = z.ekran && !z.odluke.some((o) => o.odluka === "obrisano") ? `#/t/${z.tvrtkaId}/${z.ekran}` : undefined;
  const veza = (t: string) => (put ? <a href={put}>{t}</a> : t);
  if (!z.odluke.length) return z.predmeta ? veza(tr("Bez odluke")) : put ? veza(tr("Otvori")) : null;
  return <div>{z.odluke.map((o) => <div key={o.odluka + o.kada}>{veza(ODLUKE[o.odluka] + (z.predmeta > 1 ? ` ${o.koliko}/${z.predmeta}` : ""))}<small>{o.ime}, {kada(o.kada)}</small></div>)}</div>;
}
