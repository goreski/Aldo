import type { ReactNode } from "react";
import type { OAplikaciji as Podaci } from "../../src/server/oAplikaciji.ts";
import { usePodaci } from "./api.ts";
import { Baza } from "./Baza.tsx";
import { Radnja, Ucitano } from "./dijelovi.tsx";
import logo from "./logo.svg?raw";
import { tr } from "./jezik.ts";
import { Kopija } from "./Kopija.tsx";
import { datum, kada } from "./oblik.ts";

export const BETA = true;
export const Logo = () => <span className="znak"><span dangerouslySetInnerHTML={{ __html: logo }} />
  {BETA && <small className="beta bez-ispisa">beta<span className="tip" role="note">{tr("Probna verzija, još nije za stvarni rad")}</span></small>}</span>;

export const Slogan = () => <span className="mut slogan"><span>{tr("AI-first knjigovodstvo.")}</span> <span>{tr("Zauvijek otvorenog koda.")}</span></span>;

export const { VERZIJA } = (import.meta as unknown as { env: { VERZIJA: { broj: string; commit?: string; datum?: string; izmijenjeno?: boolean; repozitorij: string } } }).env;
const OCJENE = { izvorno: () => tr("jednako izvornom izdanju"), izmijenjeno: () => tr("kod je izmijenjen"), nepotpisano: () => tr("nije potpisano izdanje") };
export type Ocjena = { stanje: keyof typeof OCJENE; izdanje?: string } | null | undefined;
const POTPIS = "Developed by community";
const naziv = `${VERZIJA.broj}${BETA ? " beta" : ""}`, uRepozitoriju = (put: string) => `${VERZIJA.repozitorij}/${put}`;
const Van = ({ href, children, title }: { href: string; children: ReactNode; title?: string }) => <a href={href} title={title} target="_blank" rel="noreferrer">{children}</a>;

export const Podnozje = ({ izvornost, prijavljen = false }: { izvornost: Ocjena; prijavljen?: boolean }) => (
  <footer className="potpis bez-ispisa">© {new Date().getFullYear()} · {prijavljen ? <a href="#/o-aplikaciji">Aldo {naziv}</a> : <>Aldo {naziv}</>}
    {VERZIJA.commit && <> · <Van href={uRepozitoriju(`commit/${VERZIJA.commit}`)}>{VERZIJA.commit.slice(0, 7)}</Van>{!izvornost && VERZIJA.izmijenjeno && ` (${tr("kod je izmijenjen")})`}</>}
    {izvornost && <> · <Van href={uRepozitoriju("blob/main/SECURITY.md")} title={tr("Kako to sami provjeriti")}>{OCJENE[izvornost.stanje]()}</Van></>}
    {" · "}<Van href={VERZIJA.repozitorij}>AGPL-3.0</Van>
    {` · ${POTPIS}`}</footer>);


const zaPodrsku = (s: Podaci["sustav"], izvornost: Ocjena) => [
  `Aldo ${naziv}`, `Commit: ${VERZIJA.commit ?? "-"}`, `Datum: ${VERZIJA.datum ?? "-"}`, `Kod: ${izvornost ? [izvornost.stanje, izvornost.izdanje].filter(Boolean).join(" ") : VERZIJA.izmijenjeno ? "izmijenjeno" : "nije provjereno"}`,
  ...(s ? [...(s.node ? [`Node.js: ${s.node}`] : []), `Baza: ${s.baza} (${s.sheme})`, `Računalo: ${s.racunalo}`, `Pokrenuto: ${s.pokrenuto}`] : []), `Preglednik: ${navigator.userAgent}`,
].join("\n");

export function OAplikaciji({ izvornost, administrator }: { izvornost: Ocjena; administrator: boolean }) {
  const p = usePodaci<Podaci>("/o-aplikaciji"), kopiraj = (t: string) => void navigator.clipboard.writeText(t);
  return (
    <>
      <div className="bar"><h1>{tr("O aplikaciji")}</h1><Radnja ikona="kopiraj" naziv={tr("Kopiraj podatke za podršku")} disabled={!p.podaci} onClick={() => kopiraj(zaPodrsku(p.podaci!.sustav, izvornost))} /></div>
      <div className="veliki"><Logo /><Slogan /></div>
      <p className="mut razmak">{POTPIS}</p>
      <dl className="opis">
        <dt>{tr("Verzija")}</dt><dd>{naziv}</dd>
        {VERZIJA.datum && <><dt>{tr("Datum verzije")}</dt><dd>{kada(VERZIJA.datum)}</dd></>}
        {VERZIJA.commit && <><dt>Commit</dt><dd className="uredu"><span className="kljuc"><Van href={uRepozitoriju(`commit/${VERZIJA.commit}`)}>{VERZIJA.commit}</Van></span><Radnja ikona="kopiraj" naziv={tr("Kopiraj commit")} onClick={() => kopiraj(VERZIJA.commit!)} /></dd></>}
        <dt>{tr("Izvornost")}</dt>
        <dd>{izvornost ? <>{OCJENE[izvornost.stanje]()}{izvornost.izdanje && ` (${izvornost.izdanje})`}</> : VERZIJA.izmijenjeno ? tr("kod je izmijenjen") : tr("još se ne može provjeriti, jer izdanja nisu potpisana")}
          <br /><small className="mut">{tr("Ovo javlja sam program, pa nije dokaz.")} <Van href={uRepozitoriju("blob/main/SECURITY.md")}>{tr("Kako to sami provjeriti")}</Van></small></dd>
        <dt>{tr("Izvorni kod")}</dt><dd><Van href={VERZIJA.repozitorij}>{VERZIJA.repozitorij.replace("https://", "")}</Van></dd>
        <dt>{tr("Licenca")}</dt><dd><Van href={uRepozitoriju("blob/main/LICENSE")}>GNU AGPL 3.0</Van><br /><small className="mut">{tr("Smijete ga koristiti, mijenjati i dijeliti pod istom licencom. Dolazi bez ikakvog jamstva.")}</small></dd>
        <dt>{tr("Autori")}</dt><dd>{tr("Goran Oreški i zajednica")}</dd>
        {p.podaci && <><dt>{tr("Popis adresa")}</dt><dd>{p.podaci.adrese.izvor}{p.podaci.adrese.stanje && <><br /><small className="mut">{tr`Stanje na dan ${datum(p.podaci.adrese.stanje)}`}</small></>}</dd></>}
        <dt>{tr("Popis šifri KPD")}</dt><dd>{tr("KPD 2025., Državni zavod za statistiku i NN 119/2026")}</dd>
      </dl>
      {administrator && <><Baza /><Kopija /></>}
      <Ucitano p={p}>{({ sustav, paketi }) => (
        <>
          {administrator && sustav && <>
            <h2 className="gore razmak">{tr("Na ovom računalu")}</h2>
            <dl className="opis">
              <dt>{tr("Mapa s podacima")}</dt><dd className="uredu"><span className="kljuc">{sustav.mapa}</span><Radnja ikona="kopiraj" naziv={tr("Kopiraj putanju")} onClick={() => kopiraj(sustav.mapa)} /></dd>
              <dt>{tr("Shema baze")}</dt><dd>{sustav.sheme}</dd>
              {sustav.node && <><dt>Node.js</dt><dd>{sustav.node}</dd></>}
              <dt>{tr("Sustav")}</dt><dd>{sustav.racunalo}</dd>
              <dt>{tr("Pokrenuto")}</dt><dd>{kada(sustav.pokrenuto)}</dd>
            </dl>
          </>}
          {paketi.length > 0 && <details className="gore">
            <summary>{tr("Otvoreni paketi na kojima Aldo radi")} ({paketi.length})</summary>
            <table className="stack razmak-gore">
              <thead><tr><th>{tr("Paket")}</th><th>{tr("Verzija")}</th><th>{tr("Licenca")}</th></tr></thead>
              <tbody>{paketi.map((y) => <tr key={y.naziv + y.verzija}><td data-l={tr("Paket")}><Van href={`https://www.npmjs.com/package/${y.naziv}`}>{y.naziv}</Van></td><td data-l={tr("Verzija")}>{y.verzija}</td><td data-l={tr("Licenca")}>{y.licenca}</td></tr>)}</tbody>
            </table>
          </details>}
        </>
      )}</Ucitano>
    </>
  );
}
