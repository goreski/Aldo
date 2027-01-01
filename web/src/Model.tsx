import { useState } from "react";
import type { Potrosnja, PostavkeModela } from "../../src/razgovor.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Tvrtka } from "../../src/ured.ts";
import { tr } from "./jezik.ts";
import { OdabirTvrtki } from "./OdabirTvrtki.tsx";
import { polja } from "./Prijava.tsx";
import { OSOBNI } from "./osobni.ts";

interface Stanje { postavke: Omit<PostavkeModela, "kljuc"> | null; potrosnja: Potrosnja; tvrtke: Pick<Tvrtka, "id" | "naziv" | "vrsta">[] }
const cijeli = (n: number) => n.toLocaleString("hr-HR");

export function Model({ promjena }: { promjena: () => void }) {
  const p = usePodaci<Stanje>("/model"), [uredi, otvori] = useState(false), s = useSlanje();
  const gotovo = () => { otvori(false); p.osvjezi(); promjena(); };
  return (
    <section className="gore">
      <div className="bar"><h2>{tr("Razgovor u Aldu")}</h2><Radnja ikona="postavke" naziv={tr("Postavke razgovora")} aria-expanded={uredi} onClick={() => otvori(!uredi)} /></div>
      <Ucitano p={p}>{({ postavke: m, potrosnja: y, tvrtke }) => uredi ? <Obrazac m={m} tvrtke={tvrtke} gotovo={gotovo} /> : !m
        ? <p className="mut">{tr("Uz razgovor u Aldu ne treba Claude Desktop ni drugi program. Model radi kod pružatelja kojeg vi odaberete, na primjer u Francuskoj, a plaća se po potrošnji. Nije uključen.")}</p>
        : <>
          <p>{m.model}, {URL.parse(m.adresa)?.host}</p>
          <p className="mut">{tr`Ovaj mjesec ${cijeli(y.ulaz + y.izlaz)} od ${cijeli(m.granica)} tokena. Klijenata: ${m.tvrtke.length}.`}</p>
          <Greska>{s.greska}</Greska>
        </>}</Ucitano>
    </section>
  );
}

function Obrazac({ m, tvrtke, gotovo }: { m: Stanje["postavke"]; tvrtke: Stanje["tvrtke"]; gotovo: () => void }) {
  const [odabrane, odaberi] = useState(new Set(m?.tvrtke)), s = useSlanje(), [gasi, potvrdi] = useState(false);
  return (
    <form className="obrazac" onSubmit={(e) => {
      const y = polja(e);
      s.salji(async () => {
        await posalji("/model", { adresa: y.adresa, model: y.model, modelSlika: y.modelSlika, kljuc: y.kljuc, granica: Number(y.granica!.replace(/\D/g, "")), tvrtke: [...odabrane], osobni: y.osobni === "on" });
        gotovo();
      });
    }}>
      <p className="mut">{tr("Pitanje i ono što model pročita iz knjiga odlaze pružatelju. Radnike u plaćama vidi samo po evidencijskom broju, ali imena iz dokumenata i opisa knjiženja vidi. Prije stvarnih klijenata sklopite s pružateljem ugovor o obradi podataka.")}</p>
      <Polje naziv={tr("Adresa pružatelja")} name="adresa" type="url" defaultValue={m?.adresa ?? "https://api.scaleway.ai/v1"} required />
      <div className="two">
        <Polje naziv={tr("Model")} name="model" defaultValue={m?.model ?? "deepseek-v4.1-flash-1017"} required />
        <Polje naziv={tr("Model za skenove i slike, neobavezno")} name="modelSlika" defaultValue={m ? m.modelSlika ?? "" : "qwen3.8-27b"} />
        <Polje naziv={m ? tr("Novi ključ, ako ga mijenjate") : tr("Ključ pružatelja")} name="kljuc" type="password" autoComplete="off" required={!m} />
        <Polje naziv={tr("Najviše tokena mjesečno")} name="granica" inputMode="numeric" defaultValue={cijeli(m?.granica ?? 20_000_000)} required />
      </div>
      <OdabirTvrtki naslov={tr("Klijenti o kojima se smije razgovarati, odabrano")} tvrtke={tvrtke} odabrane={odabrane} odaberi={odaberi} />
      <label className="kvacica"><input type="checkbox" name="osobni" defaultChecked={m?.osobni} /> <span>{tr("Smije vidjeti osobne podatke i plaće")}<small>{tr(OSOBNI)}</small></span></label>
      <Greska>{s.greska}</Greska>
      <div className="act">
        <button className="go" disabled={s.zauzet}>{s.zauzet ? tr("Provjeravam model") : tr("Spremi")}</button>
        {m && (gasi ? <button type="button" className="lnk" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji("/model/iskljuci"); gotovo(); })}>{tr("Potvrdi, ključ se briše")}</button>
          : <Radnja ikona="prekini" naziv={tr("Isključi razgovor")} onClick={() => potvrdi(true)} />)}
      </div>
    </form>
  );
}
