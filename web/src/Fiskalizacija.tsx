import { useState } from "react";
import { renderSVG } from "uqr";
import { type FiskalniZapis, kanalRacuna, NACINI_PLACANJA, type NacinPlacanja, type Okolina, OKOLINE, poveznicaProvjere, rokNapojnice } from "../../src/fiskal.ts";
import type { Centi, Partner, Racun } from "../../src/knjige.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Certifikat } from "../../src/ured.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { nazivPosrednika, type Posrednici, StanjeERacuna } from "./ERacuni.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { danas, datum } from "./oblik.ts";
import { polja } from "./Prijava.tsx";

type Vidljivo = Omit<Certifikat, "kljuc" | "certifikat">;
export const useCertifikat = (x: Kontekst, treba = true) => usePodaci<Vidljivo | null>(treba ? `${x.api}/certifikat` : null);

const upozorenje = (partner: Partner, nacin: NacinPlacanja | undefined, imaCertifikat: boolean, imaPosrednika: boolean): string | null => {
  switch (kanalRacuna(partner, nacin)) {
    case "fiskalizacija": return imaCertifikat ? null : tr("Aldo ovaj račun ne fiskalizira, jer nema certifikata. Učitava ga administrator na kartici Podaci tvrtke u postavkama klijenta.");
    case "eracun": return imaPosrednika ? null : tr("Aldo ovaj račun ne šalje kao eRačun, jer posrednik nije odabran. Odabire ga administrator na kartici Podaci tvrtke u postavkama klijenta.");
    case "nepoznat": return tr("Kupac nema OIB. Upišite ga, ili kod partnera označite da je potrošač.");
    default: return null;
  }
};

export function PrijeIzdavanja({ partner, nacin, certifikat: c, posrednici: p }: { partner: Partner | undefined; nacin: NacinPlacanja; certifikat: Vidljivo | null | undefined; posrednici: Posrednici | undefined }) {
  if (!partner || c === undefined || !p) return null;
  const t = upozorenje(partner, nacin, !!c, !!p.odabran), kanal = kanalRacuna(partner, nacin);
  if (t) return <p className="pitanje">{t}</p>;
  if (kanal === "eracun") return <p className={p.odabran!.okolina === "test" ? "pitanje" : "mut"}>{tr`Račun se kupcu šalje kao eRačun čim ga izdate. Posrednik: ${nazivPosrednika(p)}.`}{p.odabran!.okolina === "test" && <> {tr("Ide u testnu okolinu, pa pravno ne vrijedi.")}</>}</p>;
  if (kanal !== "fiskalizacija") return null;
  return <p className={c!.okolina === "test" ? "pitanje" : "mut"}>{c!.okolina === "test" ? tr("Račun ide u testnu okolinu Porezne uprave, pa pravno ne vrijedi.") : tr("Račun se fiskalizira čim ga izdate.")}</p>;
}

export function StanjeSlanja({ x, r, osvjezi }: { x: Kontekst; r: Racun; osvjezi: () => void }) {
  const s = useSlanje(), f = r.fiskalni;
  if (r.eracun) return <StanjeERacuna x={x} r={r} osvjezi={osvjezi} />;
  if (!f) {
    const { partner, nacinPlacanja } = r.sadrzaj, t = r.storniran ? null : kanalRacuna(partner, nacinPlacanja) === "fiskalizacija" ? tr("Ovaj račun nije fiskaliziran iz Alda.") : kanalRacuna(partner, nacinPlacanja) === "eracun" ? tr("Ovaj račun nije poslan kao eRačun iz Alda.") : upozorenje(partner, nacinPlacanja, false, false);
    return t && <p className="pitanje bez-ispisa">{t}</p>;
  }
  if (f.jir) return null;
  return (
    <div className="pitanje bez-ispisa">
      <p>{f.trajna ? tr("Porezna uprava nije prihvatila račun. Ispravite uzrok pa ga pošaljite ponovno.") : tr("Račun je izdan, ali još nema JIR. Aldo ga šalje svakih deset minuta, a zakonski rok je dva radna dana.")}</p>
      {f.greska && <p className="mut">{f.greska}</p>}
      <Greska>{s.greska}</Greska>
      {x.tvrtka.razina === "knjizi" && <div className="act"><button type="button" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/racuni/izlazni/${r.id}/fiskaliziraj`); osvjezi(); })}>{s.zauzet ? tr("Šaljem") : tr("Pošalji sada")}</button></div>}
    </div>
  );
}

export function NapojnicaRacuna({ x, r, osvjezi }: { x: Kontekst; r: Racun; osvjezi: () => void }) {
  const s = useSlanje(), [otvoreno, otvori] = useState(false), n = r.napojnica, [iznos, upisi] = useState(n?.iznos ? ispisi(n.iznos) : ""), [nacin, placa] = useState<NacinPlacanja>(n?.nacin ?? r.sadrzaj.nacinPlacanja ?? "G");
  const smije = x.tvrtka.razina === "knjizi" && !!r.fiskalni && !r.storniran && !r.ispravlja && !r.predujam && r.iznos > 0 && danas() <= rokNapojnice(r.datum);
  if (!n?.iznos && !smije) return null;
  return (
    <section className="razmak-gore bez-ispisa">
      <div className="act">
        {!!n?.iznos && <span>{tr`Napojnica: ${ispisi(n.iznos)} EUR, ${tr(NACINI_PLACANJA[n.nacin])}.`} <span className={n.greska ? "istaknuto" : "mut"}>{n.poslano ? tr("Prijavljena je Poreznoj upravi.") : n.trajna ? tr("Nije prijavljena.") : tr("Čeka prijavu Poreznoj upravi.")}</span></span>}
        {smije && !otvoreno && <Radnja ikona={n?.iznos ? "ispravi" : "nova"} naziv={n?.iznos ? tr("Izmijeni napojnicu") : tr("Upiši napojnicu")} className="blago" onClick={() => otvori(true)} />}
      </div>
      {n?.greska && <p className="mut">{tr(n.greska)}</p>}
      {otvoreno && <form className="obrazac" onSubmit={(e) => {
        e.preventDefault();
        s.salji(async () => {
          const c = procitaj(iznos);
          if (c === null || iznos.trim() === "") throw new Error(tr("Iznos upišite kao 1.234,56."));
          await posalji(`${x.api}/racuni/izlazni/${r.id}/napojnica`, { iznos: c, nacin });
          otvori(false);
          osvjezi();
        });
      }}>
        <div className="cetiri"><Polje naziv={tr("Napojnica")} inputMode="decimal" autoFocus required value={iznos} onChange={(e) => upisi(e.target.value)} />
          <Izbor naziv={tr("Način plaćanja")} vrijednost={nacin} promijeni={(v) => placa(v as NacinPlacanja)} mogucnosti={Object.entries(NACINI_PLACANJA).map(([id, t]) => ({ id, naziv: tr(t) }))} /></div>
        <p className="mut">{tr`Upišite cijelu napojnicu uz ovaj račun, najkasnije ${datum(rokNapojnice(r.datum))}. Nula poništava pogrešan upis.`}</p>
        <Greska>{s.greska}</Greska>
        <div className="act"><button className="go" disabled={s.zauzet}>{tr("Upiši i prijavi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} /></div>
      </form>}
    </section>
  );
}

export const PodaciNaRacunu = ({ f, iznos }: { f: FiskalniZapis; iznos: Centi }) => (
  <div className="fiskalno">
    <div className="qr" role="img" aria-label={tr("QR kod za provjeru računa")} dangerouslySetInnerHTML={{ __html: renderSVG(poveznicaProvjere(f, iznos), { ecc: "L", border: 2 }) }} />
    <div>{f.okolina === "test" && <p><strong>PROBNI RAČUN, pravno ne vrijedi</strong></p>}<p>Provjera računa kod Porezne uprave</p><p>ZKI: {f.zki}</p>{f.jir && <p>JIR: {f.jir}</p>}</div>
  </div>);

export function CertifikatTvrtke({ x, administrator }: { x: Kontekst; administrator: boolean }) {
  const p = useCertifikat(x), [mijenja, otvori] = useState(false), [okolina, odaberi] = useState<Okolina>("produkcija"), [uklanja, potvrdi] = useState(false), s = useSlanje();
  const gotovo = () => { otvori(false); potvrdi(false); p.osvjezi(); };
  return (
    <section className="gore">
      <div className="bar"><h2>{tr("Fiskalizacija")}</h2>{administrator && <Radnja ikona="postavke" naziv={tr("Certifikat")} aria-expanded={mijenja} onClick={() => { otvori(!mijenja); potvrdi(false); }} />}</div>
      <Ucitano p={p}>{(c) => <>
        {!c ? <p className="mut">{tr("Certifikat nije učitan, pa Aldo račune potrošačima ne fiskalizira.")} {!administrator && tr("Učitava ga administrator.")}</p> : <>
          <p>{c.vlasnik}, {c.izdao}. {tr(OKOLINE[c.okolina])}.</p>
          <p className={c.vrijediDo < danas() ? "istaknuto" : "mut"}>{c.vrijediDo < danas() ? tr`Istekao je ${datum(c.vrijediDo)}` : tr`Vrijedi do ${datum(c.vrijediDo)}`}</p>
        </>}
        {mijenja && <form className="obrazac" onSubmit={(e) => {
          const datoteka = (e.currentTarget.elements.namedItem("p12") as HTMLInputElement).files?.[0], f = polja(e);
          s.salji(async () => {
            const b = new Uint8Array(await datoteka!.arrayBuffer());
            await posalji(`${x.api}/certifikat`, { okolina, lozinka: f.lozinka ?? "", p12: btoa(Array.from(b, (z) => String.fromCharCode(z)).join("")) });
            gotovo();
          });
        }}>
          <p className="mut">{tr("Datoteka .p12 ili .pfx dolazi s Fininim aplikacijskim certifikatom za fiskalizaciju. Ključ ostaje na računalu na kojem Aldo radi, a lozinka se ne sprema.")}</p>
          <div className="two">
            <Polje naziv={tr("Datoteka certifikata")} name="p12" type="file" accept=".p12,.pfx" required />
            <Polje naziv={tr("Lozinka certifikata")} name="lozinka" type="password" autoComplete="off" required />
            <Izbor naziv={tr("Okolina")} vrijednost={okolina} promijeni={(v) => odaberi(v as Okolina)} mogucnosti={Object.entries(OKOLINE).map(([id, n]) => ({ id, naziv: tr(n) }))} />
          </div>
          {okolina === "test" && <p className="pitanje">{tr("Za testnu okolinu treba Finin demo certifikat. Računi iz nje pravno ne vrijede, ali se knjiže i troše brojeve, pa za probu napravite zasebnog klijenta.")}</p>}
          <Greska>{s.greska}</Greska>
          <div className="act"><button className="go" disabled={s.zauzet}>{tr("Učitaj certifikat")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} />
            {c && (uklanja ? <button type="button" className="lnk" disabled={s.zauzet} onClick={() => s.salji(async () => { await posalji(`${x.api}/certifikat/ukloni`); gotovo(); })}>{tr("Potvrdi, novi se računi neće fiskalizirati")}</button>
              : <Radnja ikona="prekini" naziv={tr("Ukloni certifikat")} onClick={() => potvrdi(true)} />)}</div>
        </form>}
      </>}</Ucitano>
    </section>
  );
}
