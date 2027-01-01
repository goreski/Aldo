import { STANJA_DOKUMENTA, type StanjeDokumenta } from "../../src/preneseno.ts";
import type { PregledPrijenosa } from "../../src/server/pregledPrijenosa.ts";
import { dohvati, spremi, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { mnozina, tr, trPoruka } from "./jezik.ts";
import { datum } from "./oblik.ts";

const RAZRED: Record<StanjeDokumenta, string | undefined> = { preneseno: undefined, sastavljeno: undefined, nacrt: "istaknuto", nedostaje: "istaknuto", nema: "mut" };
const bajtovi = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

export function Prijenos({ x }: { x: Kontekst }) {
  const api = `${x.api}/prijenos`, p = usePodaci<PregledPrijenosa>(api), s = useSlanje(), klijent = `#/t/${x.tvrtka.id}`;
  const preuzmi = (put: string, vrsta: string) => s.salji(async () => { const d = await dohvati<{ naziv: string; sadrzaj: string }>(put); spremi(d.naziv, bajtovi(d.sadrzaj), vrsta); });
  return (
    <>
      <div className="bar"><h1>{tr("Prijenos")}</h1><div className="act bez-ispisa">{!!p.podaci?.godine.length && <Radnja ikona="preuzmi" className="go" naziv={tr("Preuzmi sve (ZIP)")} disabled={s.zauzet} onClick={() => preuzmi(`${api}/sve`, "application/zip")} />}</div></div>
      <Greska>{s.greska}</Greska>
      <Ucitano p={p}>{(d) => !d.izvori.length ? <p>{tr("U ovoj tvrtki nema prenesenih knjiga.")}</p> : (
        <>
          <p className="mut razmak">{tr("Dokumenti prenesenih godina, iz starog programa ili sastavljeni iz knjiga. Nijedan nije dokaz da je prijava predana. Dokazi su u ePoreznoj i na Fininu servisu e-RGFI.")}</p>
          <ul className="redovi razmak">
            {d.izvori.map((i) => <li key={i.program}><span>{i.program}<small className="mut"> {datum(i.od)} – {datum(i.do)}</small></span><span className="mut">{mnozina(i.temeljnica, "temeljnica", "temeljnice", "temeljnica")}</span></li>)}
            {d.provjereno.length > 0 && <li><span>{tr("Salda se slažu sa starim programom na dan")}</span><span className="mut">{d.provjereno.map(datum).join(", ")}</span></li>}
            {!d.podaciTvrtke && <li><span>{tr("Podaci tvrtke nisu dopunjeni")}</span><a href={`#/klijenti/${x.tvrtka.id}`}>{tr("Dopuni podatke")}</a></li>}
            {!!d.imovina?.ukupno && <li><span>{tr`Dugotrajna imovina: ${d.imovina.ukupno}`}{d.imovina.nepotvrdeno > 0 && <span className="istaknuto"> {tr`za potvrdu: ${d.imovina.nepotvrdeno}`}</span>}</span><a href={`${klijent}/imovina`}>{tr("Otvori")}</a></li>}
          </ul>
          {d.godine.map((g, i) => (
            <details key={g.godina} className="razmak" open={i === Math.max(d.godine.findIndex((y) => y.zavrsena), 0)}>
              <summary>{g.godina}. {!g.zavrsena && <span className="mut">{tr("Godina još traje")}</span>}</summary>
              <table className="stack razmak-gore">
                <thead><tr><th>{tr("Dokument")}</th><th>{tr("Stanje")}</th><th /></tr></thead>
                <tbody>{g.dokumenti.map((y) => (
                  <tr key={y.kljuc}>
                    <td data-l={tr("Dokument")}>{y.ekran ? <a href={`${klijent}/${y.ekran}`}>{tr(y.naziv)}</a> : tr(y.naziv)}</td>
                    <td data-l={tr("Stanje")}><span className={RAZRED[y.stanje]}>{tr(STANJA_DOKUMENTA[y.stanje])}</span>{y.poruke.map((t) => <small key={t.poruka}>{trPoruka(t.poruka)}</small>)}</td>
                    <td className="n">{y.datoteka && <div className="act u-redu bez-ispisa">{y.kljuc === "gfi-pod"
                      ? <Radnja ikona="preuzmi" naziv={tr("Preuzmi")} disabled={s.zauzet} onClick={() => preuzmi(`${api}/${g.godina}/dokument${upit({ kljuc: y.kljuc })}`, "application/octet-stream")} />
                      : <Ispis x={x} obrasci={[{ naziv: tr(y.naziv), put: `${api}/${g.godina}/dokument${upit({ kljuc: y.kljuc })}` }]} />}</div>}</td>
                  </tr>))}</tbody>
              </table>
            </details>))}
          {d.napomene.length > 0 && <section className="razmak-gore"><h2>{tr("Napomene uz prijenos")}</h2><ul className="redovi">{d.napomene.map((n) => <li key={n}>{trPoruka(n)}</li>)}</ul></section>}
        </>)}</Ucitano>
    </>
  );
}
