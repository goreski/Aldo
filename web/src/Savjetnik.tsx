import { useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Savjet } from "../../src/savjetnik.ts";
import { dvijeGodine, type GodinaUlaganja, type Polozaj } from "../../src/ulaganja.ts";
import { dohvati, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { tr } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";
import { usePamti } from "./povratak.ts";
import { polja } from "./Prijava.tsx";
import { komada, OVA } from "./Ulaganja.tsx";

export function Savjetnik({ x }: { x: Kontekst }) {
  const p = usePodaci<GodinaUlaganja>(`${x.api}/ulaganja/godina${upit({ godina: OVA })}`), [oznaka, odaberi] = usePamti("imovina", "");
  return (
    <>
      <h1>{tr("Porezni savjetnik")}</h1>
      <p className="mut razmak">{tr("Odaberite što biste prodali i za koliko. Aldo pokazuje porez ako prodate danas i ako pričekate. Ništa ne sprema i ne govori isplati li se prodati.")}</p>
      <Ucitano p={p}>{(d) => {
        const slobodno = d.gubici - d.priznatiGubici, odabran = d.polozaji.find((y) => y.oznaka === oznaka);
        return (
          <>
            {d.upozorenja.length > 0 && <ul className="pitanje upozorenja">{d.upozorenja.map((y) => <li key={y}>{tr(y)}</li>)}</ul>}
            <div className="brojke"><div><strong>{ispisi(d.dobici)}</strong>{tr("oporezivi dobici")}</div><div><strong>{ispisi(d.gubici)}</strong>{tr("gubici")}</div><div><strong>{d.porez === null ? tr("Nepoznato") : ispisi(d.porez)}</strong>{tr`porez za ${d.godina}.`}</div></div>
            {slobodno > 0 && <p className="pitanje razmak">{tr`Ove godine imate ${ispisi(slobodno)} EUR gubitka koji još nije umanjio porez. Vrijedi samo za dobitke ostvarene do kraja ${d.godina}., a poslije propada.`}</p>}
            {d.osnovica > 0 && <p className="mut razmak">{tr`Gubitak ostvaren do kraja ${d.godina}. smanjio bi porez na ove dobitke. Priznaje se samo za ono što držite do dvije godine.`}</p>}
            {odabran && <Prodaja key={odabran.oznaka} x={x} p={odabran} zatvori={() => odaberi("")} />}
            <h2>{tr("Kad prodaja postaje neoporeziva")}</h2>
            {!d.polozaji.length ? <p className="mut">{tr("Nema imovine.")}</p> : (
              <table className="stack"><thead><tr><th>{tr("Imovina")}</th><th>{tr("Nabavljeno")}</th><th className="n">{tr("Komada")}</th><th className="n">{tr("Nabavna, EUR")}</th><th>{tr("Bez poreza nakon")}</th><th /></tr></thead>
                <tbody>{d.polozaji.flatMap((y) => y.paketi.map((k, i) => {
                  const do_ = dvijeGodine(k.stecenoDana), slobodan = k.izuzeto || do_ < danas() || k.stecenoDana < "2016-01-01";
                  return <tr key={y.oznaka + i}><td data-l={tr("Imovina")}>{i ? "" : <>{y.oznaka}{y.naziv && <small>{y.naziv}</small>}</>}</td><td data-l={tr("Nabavljeno")}>{datum(k.stecenoDana)}</td><td className="n" data-l={tr("Komada")}>{komada(k.komada)}</td><Iznos oznaka={tr("Nabavna")} c={k.nabavna} nula />
                    <td data-l={tr("Bez poreza nakon")}>{slobodan ? tr("Već je bez poreza") : datum(do_)}</td><td className="n" data-l="">{!i && <button type="button" onClick={() => { odaberi(y.oznaka); scrollTo(0, 0); }}>{tr("Izračunaj porez")}</button>}</td></tr>;
                }))}</tbody></table>)}
          </>);
      }}</Ucitano>
    </>
  );
}

function Prodaja({ x, p, zatvori }: { x: Kontekst; p: Polozaj; zatvori: () => void }) {
  const s = useSlanje(), [r, postavi] = useState<Savjet | null>(null);
  return (
    <form className="obrazac" onSubmit={(e) => {
      const f = polja(e);
      s.salji(async () => {
        const k = procitaj(f.komada ?? "", 8), iznos = procitaj(f.iznos ?? "", 2);
        if (!k) throw new Error(tr`${tr("Broj komada")} upišite kao 1.234,56.`);
        if (iznos === null) throw new Error(tr`${tr("Iznos")} upišite kao 1.234,56.`);
        postavi(await dohvati<Savjet>(`${x.api}/ulaganja/savjet${upit({ oznaka: p.oznaka, komada: (k / 1e8).toFixed(8), iznos: (iznos / 100).toFixed(2) })}`));
      });
    }}>
      <h2>{tr`Prodaja: ${p.naziv ?? p.oznaka}`}</h2>
      <div className="cetiri"><Polje naziv={tr("Komada")} name="komada" className="desno" inputMode="decimal" defaultValue={komada(p.komada)} onChange={() => postavi(null)} required /><Polje naziv={tr("Dobili biste ukupno, EUR")} name="iznos" className="desno" inputMode="decimal" onChange={() => postavi(null)} autoFocus required /></div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Izračunaj")}</button><Radnja ikona="prekini" naziv={tr("Zatvori")} onClick={zatvori} /></div>
      {r && <>
        <p role="status">{r.gubitakDo ? tr`Ovo je gubitak. Porez može smanjiti samo ako prodate do ${datum(r.gubitakDo)}, dok imovinu još ne držite dulje od dvije godine, i samo na dobitke iste godine.`
          : r.najpovoljnije ? tr`Od ${datum(r.najpovoljnije)} porez bi uz istu cijenu bio manji za ${ispisi(r.usteda)} EUR.` : tr("Čekanje ne bi smanjilo porez.")}</p>
        <table className="stack"><thead><tr><th>{tr("Prodaja na dan")}</th><th className="n">{tr("Dobitak")}</th><th className="n">{tr("Od toga bez poreza")}</th><th className="n">{tr("Porez")}</th><th className="n">{tr("Ostaje vam")}</th><th>{tr("Porez se plaća do")}</th></tr></thead>
          <tbody>{r.dani.map((d, i) => <tr key={d.dan}><td data-l={tr("Prodaja na dan")}>{i ? datum(d.dan) : tr("Danas")}</td><Iznos oznaka={tr("Dobitak")} c={d.dobitak} nula /><Iznos oznaka={tr("Od toga bez poreza")} c={d.neoporezivo} nula /><Iznos oznaka={tr("Porez")} c={d.porez} nula /><Iznos oznaka={tr("Ostaje vam")} c={d.ostaje} nula /><td data-l={tr("Porez se plaća do")}>{d.porez > 0 ? datum(d.rok) : ""}</td></tr>)}</tbody></table>
        <p className="mut">{tr("Računa se s istom cijenom na sve dane, sa sadašnjom stopom i s onim što je dosad upisano. Cijena se do tada može promijeniti više od uštede na porezu.")}</p></>}
    </form>
  );
}
