import type { Izvjesce, MjesecPotrosnje as Mjesec } from "../../src/potrosnja.ts";
import { ispisi } from "../../src/iznos.ts";
import { upit, usePodaci } from "./api.ts";
import { Iznos, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { tr } from "./jezik.ts";
import { datum, nazivMjeseca } from "./oblik.ts";
import { usePamti } from "./povratak.ts";

interface X { x: Kontekst }
interface RedMjeseca extends Mjesec { traje: boolean; osnovica: number; porez: number }

export function Potrosnja({ x }: X) {
  const ova = new Date().getFullYear(), [godina, odaberi] = usePamti("godina", ova), prva = Math.min(ova - 1, Number(x.stanje.prviDatum?.slice(0, 4) ?? ova));
  const p = usePodaci<{ obveznik: boolean; mjeseci: RedMjeseca[] }>(`${x.api}/potrosnja${upit({ godina: String(godina) })}`);
  return (
    <>
      <div className="bar"><h1>{tr("Porez na potrošnju")}</h1><Ispis x={x} /></div>
      <div className="raz"><div className="seg">{Array.from({ length: ova - prva + 1 }, (_, i) => ova - i).slice(0, 6).map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => odaberi(g)}>{g}</button>)}</div></div>
      <Ucitano p={p}>{(d) => !d.obveznik ? <p className="mut">{tr("Porez na potrošnju plaćaju ugostitelji. Stopa se upisuje u")} <a href={`#/klijenti/${x.tvrtka.id}`}>{tr("podacima tvrtke")}</a>.</p> : (
        <table className="stack">
          <thead><tr><th>{tr("Mjesec")}</th><th>{tr("Predati do")}</th><th>{tr("Platiti do")}</th><th className="n">{tr("Osnovica")}</th><th className="n">{tr("Porez")}</th></tr></thead>
          <tbody>{[...d.mjeseci].reverse().map((m) => (
            <tr key={m.oznaka}><td data-l={tr("Mjesec")}><a href={`#/t/${x.tvrtka.id}/potrosnja/${m.oznaka}`}>{nazivMjeseca(m.oznaka)}</a>{m.traje && <small>{tr("Još traje")}</small>}</td>
              <td data-l={tr("Predati do")}>{datum(m.rok)}</td><td data-l={tr("Platiti do")}>{datum(m.rokUplate)}</td><Iznos oznaka={tr("Osnovica")} c={m.osnovica} nula /><Iznos oznaka={tr("Porez")} c={m.porez} nula /></tr>))}</tbody>
        </table>)}</Ucitano>
    </>
  );
}

export function MjesecPotrosnje({ x, oznaka }: X & { oznaka: string }) {
  const put = `${x.api}/potrosnja/${encodeURIComponent(oznaka)}`, p = usePodaci<Izvjesce>(put);
  return (
    <Ucitano p={p}>{(d) => (
      <>
        <div className="bar"><h1>{tr("Porez na potrošnju,")} {nazivMjeseca(oznaka).toLowerCase()}</h1><div className="act bez-ispisa"><Ispis x={x} obrasci={[
          { naziv: tr("Obrazac PP-MI-PO"), put: `${put}/obrazac`, xml: x.tvrtka.razina === "knjizi" ? [{ naziv: tr("XML za ePoreznu"), put: `${put}/datoteka` }] : [] }]} /></div></div>
        <div className="brojke">
          <div><strong>{ispisi(d.porez)} {tr("EUR")}</strong>{tr("za uplatu")}</div>
          <div><strong>{datum(d.mjesec.rok)}</strong>{tr("rok za obrazac")}</div>
          <div><strong>{datum(d.mjesec.rokUplate)}</strong>{tr("rok za uplatu")}</div>
        </div>
        {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((u) => <li key={u}>{tr(u)}</li>)}</ul>}
        <table className="stack">
          <thead><tr><th>{tr("Općina ili grad")}</th><th className="n">{tr("Broj objekata")}</th><th className="n">{tr("Osnovica")}</th><th className="n">{tr("Stopa")}</th><th className="n">{tr("Porez")}</th></tr></thead>
          <tbody>{d.redci.map((r) => <tr key={`${r.opcina}/${r.postotak}`}><td data-l={tr("Općina ili grad")}>{r.opcina ? `${r.opcina} ${r.naziv}` : tr("Nije upisano")}</td><td className="n" data-l={tr("Broj objekata")}>{r.objekata}</td>
            <Iznos oznaka={tr("Osnovica")} c={r.osnovica} nula /><td className="n" data-l={tr("Stopa")}>{ispisi(r.postotak, 2, 0)} %</td><Iznos oznaka={tr("Porez")} c={r.porez} nula /></tr>)}</tbody>
        </table>
        {d.naplaceno !== d.porez && <p className="mut">{tr`Na računima je ukupno ${ispisi(d.naplaceno)}. Razlika je zaokruživanje, jer se na obrascu porez računa na zbroj osnovica.`}</p>}
        <p className="mut razmak-gore">{tr("Datoteku učitajte u ePoreznu. Ako općina ili grad sami utvrđuju porez, njima predajte ispisani obrazac, za svaki objekt posebno.")}</p>
        <h2 className="razmak-gore">{tr("Računi")}</h2>
        {!d.racuni.length ? <p className="mut">{tr("U ovom mjesecu nema računa s pićem na koje se plaća porez na potrošnju.")}</p> : (
          <table className="stack"><thead><tr><th>{tr("Račun")}</th><th>{tr("Datum")}</th><th className="n">{tr("Osnovica")}</th><th className="n">{tr("Porez")}</th></tr></thead>
            <tbody>{d.racuni.map((r) => <tr key={r.id}><td data-l={tr("Račun")}><a href={`#/t/${x.tvrtka.id}/izlazni/${r.id}`}>{r.oznaka}</a></td><td data-l={tr("Datum")}>{datum(r.datum)}</td><Iznos oznaka={tr("Osnovica")} c={r.osnovica} nula /><Iznos oznaka={tr("Porez")} c={r.porez} nula /></tr>)}</tbody></table>)}
      </>
    )}</Ucitano>
  );
}
