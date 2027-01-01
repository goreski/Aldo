import { useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { PoljeIzmjene, PregledIzmjene, Vrijednost } from "../../src/izmjene.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Datum, Greska, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst, uIzbor } from "./Financijsko.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr, trPoruka } from "./jezik.ts";
import { datum, kada } from "./oblik.ts";
import { nazivPolja, nepopunjena } from "./poljaIzmjene.ts";
import { vratiSeNa } from "./povratak.ts";
import { slozi } from "./Red.tsx";
import { dalje } from "./slijed.ts";

export function EkranIzmjene({ x, id, promjena }: { x: Kontekst; id: string; promjena: () => void }) {
  const p = usePodaci<PregledIzmjene>(`${x.api}/izmjene/${id}`);
  return <Ucitano p={p}>{(d) => <Izmjena key={d.verzija} x={x} d={d} osvjezi={p.osvjezi} zatvori={async (ishod) => { const popis = `#/t/${x.tvrtka.id}/provjera`; promjena(); await dalje(x.api, popis, (n) => slozi(x, n), ishod, () => vratiSeNa(popis)); x.osvjezi(); }} />}</Ucitano>;
}

const DA_NE = [{ id: "da", naziv: tr("Da") }, { id: "ne", naziv: tr("Ne") }];
const ispis = (x: Kontekst, p: PoljeIzmjene, v: Vrijednost): string => {
  if (v === null) return "";
  switch (p.vrsta) {
    case "iznos": return ispisi(v as number, p.decimala);
    case "datum": return datum(v as string);
    case "da-ne": return v ? tr("Da") : tr("Ne");
    case "izbor": return tr(p.mogucnosti!.find((m) => m.id === String(v))?.naziv ?? String(v));
    case "konto": return [v, x.konta.find((k) => k.broj === v)?.naziv].filter(Boolean).join(" ");
    case "popis": return (v as string[]).map((y) => tr(y)).join(", ") || tr("Ništa");
    default: return String(v);
  }
};
const uPolje = (p: PoljeIzmjene, v: Vrijednost): string => (v === null ? "" : p.vrsta === "iznos" ? ispisi(v as number, p.decimala) : p.vrsta === "da-ne" ? (v ? "da" : "ne") : String(v));

function Izmjena({ x, d, osvjezi, zatvori }: { x: Kontekst; d: PregledIzmjene; osvjezi: () => void; zatvori: (ishod: string) => Promise<void> }) {
  const s = useSlanje(), [odbija, odbij] = useState(false), [komentar, pisi] = useState(""), smije = !d.zapreka;
  const [upis, upisi] = useState<Record<string, string>>(() => Object.fromEntries(d.polja.map((p) => [p.put, uPolje(p, p.bit)])));
  const naziv = (p: PoljeIzmjene) => nazivPolja(d.radnja, p.put) ?? p.put, sve = d.polja.every((p) => p.sada === null);
  const promijenjeno = () => Object.fromEntries(d.polja.filter((p) => p.vrsta !== "popis" && p.vrsta !== "oznaka" && upis[p.put] !== uPolje(p, p.bit)).map((p): [string, Vrijednost] => {
    const t = upis[p.put]!.trim();
    if (!t) return [p.put, null];
    if (p.vrsta === "da-ne") return [p.put, t === "da"];
    if (p.vrsta === "iznos" || p.vrsta === "broj") {
      const n = procitaj(t, p.decimala ?? 0, true);
      if (n === null) throw new Error(tr`${naziv(p)}: broj nije ispravan`);
      return [p.put, n];
    }
    return [p.put, t];
  }));
  const unos = (p: PoljeIzmjene) => {
    const v = upis[p.put]!, promijeni = (n: string) => upisi((u) => ({ ...u, [p.put]: n }));
    if (!smije || p.vrsta === "popis" || p.vrsta === "oznaka") return ispis(x, p, p.bit) || <span className="mut">{tr("Briše se")}</span>;
    if (p.vrsta === "konto") return <Izbor naziv={naziv(p)} skriNaziv obavezno={p.obavezno} vrijednost={v} promijeni={promijeni} mogucnosti={uIzbor(x.konta)} />;
    if (p.vrsta === "izbor" || p.vrsta === "da-ne") return (
      <select aria-label={naziv(p)} value={v} required={p.obavezno} onChange={(e) => promijeni(e.target.value)}>
        {!(p.obavezno && v) && <option value="">{p.obavezno ? tr("Odaberite") : ""}</option>}{(p.vrsta === "izbor" ? p.mogucnosti! : DA_NE).map((m) => <option key={m.id} value={m.id}>{tr(m.naziv)}</option>)}
      </select>);
    if (p.vrsta === "datum") return <Datum naziv={naziv(p)} vrsta="date" value={v} required={p.obavezno} onChange={(e) => promijeni(e.target.value)} />;
    return <input aria-label={naziv(p)} value={v} required={p.obavezno} inputMode={p.vrsta === "iznos" ? "decimal" : p.vrsta === "broj" ? "numeric" : undefined} onChange={(e) => promijeni(e.target.value)} />;
  };
  const nedostaje = d.polja.filter((p) => p.obavezno && p.bit === null);
  return (
    <form className="obrazac siri praznine" onSubmit={(e) => { e.preventDefault(); s.salji(async () => {
      const prazna = nepopunjena(d.polja, upis);
      if (prazna.length) throw new Error(tr`Još nedostaje: ${prazna.map(naziv).join(", ")}`);
      await posalji(`${x.api}/izmjene/${d.id}/odobri`, { verzija: d.verzija, polja: promijenjeno() }); await zatvori(tr("Odobreno"));
    }); }}>
      <div className="bar"><h1>{tr(d.naziv)}{d.predmet && `: ${d.predmet}`}</h1><Radnja ikona="osvjezi" naziv={tr("Osvježi")} onClick={osvjezi} /></div>
      <p className="mut">{tr`Pripremio ${d.predlozio}, ${kada(d.kada)}.`} {smije && tr("Provjerite, po potrebi ispravite i odobrite. Do tada se ništa ne mijenja.")}</p>
      {d.razlog && <p className="redci">{d.razlog}</p>}
      {nedostaje.length > 0 && <p className="pitanje"><strong>{tr("Nedostaje:")}</strong> {nedostaje.map(naziv).join(", ")}.</p>}
      {d.upozorenja.map((u) => <p key={u} className="pitanje">{trPoruka(u)}.</p>)}
      {d.trajno && <p className="pitanje"><strong>{tr("Ovo se ne može poništiti.")}</strong></p>}
      {d.polja.length > 0 && <table className="stack izmjena">
        <thead><tr><th>{tr("Podatak")}</th>{!sve && <th>{tr("Sada")}</th>}<th>{sve ? tr("Upisuje se") : tr("Bit će")}</th></tr></thead>
        <tbody>{d.polja.map((p) => (
          <tr key={p.put}><td data-l={tr("Podatak")}>{naziv(p)}</td>{!sve && <td data-l={tr("Sada")} className="mut">{ispis(x, p, p.sada)}</td>}<td data-l={sve ? tr("Upisuje se") : tr("Bit će")}>{unos(p)}</td></tr>))}</tbody>
      </table>}
      <Greska>{s.greska}</Greska>
      {!smije ? <p className="mut">{trPoruka(d.zapreka!)}</p> : odbija ? <>
        <label><span className="naslov">{tr("Zašto odbacujete? Agent to čita, a smije ostati prazno")}</span><textarea rows={2} maxLength={1000} value={komentar} autoFocus onChange={(e) => pisi(e.target.value)} /></label>
        <div className="act"><button type="button" className="go" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/izmjene/${d.id}/odbij`, komentar.trim() ? { komentar } : {}); await zatvori(tr("Odbačeno")); })}>{tr("Odbaci prijedlog")}</button><button type="button" className="lnk" onClick={() => odbij(false)}>{tr("Odustani")}</button></div>
      </> : <div className="act"><button className="go" disabled={s.zauzet}>{tr("Odobri")}</button><button type="button" className="lnk" onClick={() => odbij(true)}>{tr("Odbaci")}</button></div>}
    </form>
  );
}
