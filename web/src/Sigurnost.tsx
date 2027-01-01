import { useState } from "react";
import { renderSVG } from "uqr";
import type { IshodPrijave, OtvorenaPrijava, ZapisPrijave } from "../../src/ured.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";
import { kada } from "./oblik.ts";
import { polja } from "./Prijava.tsx";

interface Prijave { rezervnih: number | null; otvorene: (Omit<OtvorenaPrijava, "otisak"> & { id: string; ova: boolean })[]; zapisi: ZapisPrijave[]; svi: ZapisPrijave[] | null }

const ISHODI: Record<IshodPrijave, string> = { uspjela: tr("Prijava"), neuspjela: tr("Neuspjela prijava"), kod: tr("Ispravna lozinka, pogrešan kod"), lozinka: tr("Promijenjena lozinka"), dvokorak: tr("Uključen drugi korak"), "bez-dvokoraka": tr("Isključen drugi korak"), obnova: tr("Obnovljen pristup s računala na kojem Aldo radi") };
const trenutak = (t: number) => kada(new Date(t).toISOString());

export function Sigurnost() {
  const p = usePodaci<Prijave>("/ja/prijave"), s = useSlanje(), [svi, pokaziSve] = useState(false);
  const prekini = (id?: string) => s.salji(async () => { await posalji("/ja/prijave/prekini", { id }); p.osvjezi(); });
  return (
    <>
      <h1 className="razmak">{tr("Prijava i sigurnost")}</h1>
      <Lozinka promjena={p.osvjezi} />
      <Ucitano p={p}>{(d) => (
        <>
          <DvaKoraka rezervnih={d.rezervnih} promjena={p.osvjezi} />
          <div className="bar gore"><h2>{tr("Gdje ste prijavljeni")}</h2></div>
          <p className="mut razmak">{tr("Prijava prestaje nakon 12 sati bez rada, a najkasnije nakon 30 dana. Ako neku ne prepoznajete, prekinite je i promijenite lozinku.")}</p>
          <Greska>{s.greska}</Greska>
          <table className="stack">
            <thead><tr><th>{tr("Uređaj")}</th><th>{tr("Adresa")}</th><th>{tr("Prijavljen")}</th><th>{tr("Zadnje korištenje")}</th><th /></tr></thead>
            <tbody>{d.otvorene.map((o) => (
              <tr key={o.id}><td data-l={tr("Uređaj")}>{o.uredjaj || tr("nepoznat")}</td><td data-l={tr("Adresa")}>{o.adresa ?? "–"}</td><td data-l={tr("Prijavljen")}>{trenutak(o.stvorena)}</td><td data-l={tr("Zadnje korištenje")}>{o.ova ? tr("upravo sada") : trenutak(o.koristena)}</td>
                <td>{o.ova ? <span className="mut">{tr("ova prijava")}</span> : <Radnja ikona="prekini" naziv={tr("Prekini prijavu")} className="uzrub" disabled={s.zauzet} onClick={() => void prekini(o.id)} />}</td></tr>))}
            </tbody>
          </table>
          {d.otvorene.length > 1 && <div className="act razmak-gore"><button type="button" disabled={s.zauzet} onClick={() => void prekini()}>{tr("Prekini sve ostale")}</button></div>}
          <div className="bar gore"><h2>{tr("Povijest prijava")}</h2></div>
          {d.svi && <div className="seg razmak">
            <button type="button" aria-pressed={!svi} onClick={() => pokaziSve(false)}>{tr("Moje")}</button>
            <button type="button" aria-pressed={svi} onClick={() => pokaziSve(true)}>{tr("Svi korisnici")}</button>
          </div>}
          <Zapisi zapisi={(svi && d.svi) || d.zapisi} imena={svi && !!d.svi} />
        </>)}</Ucitano>
    </>
  );
}

function Zapisi({ zapisi, imena }: { zapisi: ZapisPrijave[]; imena: boolean }) {
  if (!zapisi.length) return <p className="mut">{tr("Još nema zapisa.")}</p>;
  return (
    <table className="stack">
      <thead><tr><th>{tr("Kada")}</th>{imena && <th>{tr("Korisnik")}</th>}<th>{tr("Što")}</th><th>{tr("Uređaj")}</th><th>{tr("Adresa")}</th></tr></thead>
      <tbody>{zapisi.map((z) => (
        <tr key={z.id}><td data-l={tr("Kada")}>{kada(z.kada)}</td>{imena && <td data-l={tr("Korisnik")}>{z.ime ?? tr("nepostojeće korisničko ime")}</td>}
          <td data-l={tr("Što")}>{["neuspjela", "kod", "obnova"].includes(z.ishod) ? <b>{ISHODI[z.ishod]}</b> : ISHODI[z.ishod]}</td><td data-l={tr("Uređaj")}>{z.uredjaj || tr("nepoznat")}</td><td data-l={tr("Adresa")}>{z.adresa ?? "–"}</td></tr>))}
      </tbody>
    </table>);
}

function DvaKoraka({ rezervnih, promjena }: { rezervnih: number | null; promjena: () => void }) {
  const [korak, idi] = useState<"" | "lozinka" | "iskljuci" | { tajna: string; poveznica: string } | { rezervni: string[] }>(""), s = useSlanje();
  const odustani = <Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => idi("")} />, moja = <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" autoFocus required />;
  return (
    <>
      <div className="bar gore"><h2>{tr("Prijava u dva koraka")}</h2></div>
      {typeof korak === "object" && "rezervni" in korak ? (
        <section className="obrazac stackv" role="status">
          <p className="dobro">{tr("Prijava u dva koraka je uključena.")}</p>
          <p>{tr("Spremite ove rezervne kodove izvan ovog računala, na primjer ispisane. Svaki vrijedi jednom, kad nemate mobitel. Više se neće prikazati.")}</p>
          <p className="dobro kljuc">{korak.rezervni.map((r) => <span key={r} style={{ display: "block" }}>{r}</span>)}</p>
          <div className="act"><button type="button" className="go" onClick={() => idi("")}>{tr("Kodovi su spremljeni")}</button><Radnja ikona="kopiraj" naziv={tr("Kopiraj kodove")} onClick={() => void navigator.clipboard.writeText(korak.rezervni.join("\n"))} /></div>
        </section>
      ) : typeof korak === "object" ? (
        <form key="kod" className="obrazac" onSubmit={(e) => { const x = polja(e); s.salji(async () => { idi(await posalji<{ rezervni: string[] }>("/ja/dvokorak/ukljuci", x)); promjena(); }); }}>
          <p>{tr("Skenirajte ovaj kod aplikacijom na mobitelu, na primjer Google Authenticatorom, pa upišite šest znamenki koje pokaže.")}</p>
          <div><div className="qr" style={{ width: "5cm" }} role="img" aria-label={tr("QR kod za aplikaciju na mobitelu")} dangerouslySetInnerHTML={{ __html: renderSVG(korak.poveznica, { ecc: "M", border: 2 }) }} /></div>
          <p className="mut">{tr("Ako ga ne možete skenirati, u aplikaciju upišite ovaj ključ:")} <span className="kljuc">{korak.tajna.match(/.{4}/g)!.join(" ")}</span></p>
          <Polje naziv={tr("Kod iz aplikacije na mobitelu")} name="kod" inputMode="numeric" autoComplete="one-time-code" autoFocus required />
          <Greska>{s.greska}</Greska>
          <div className="act"><button className="go" disabled={s.zauzet}>{tr("Uključi")}</button>{odustani}</div>
        </form>
      ) : korak ? (
        <form key={korak} className="obrazac" onSubmit={(e) => { const x = polja(e); s.salji(async () => {
          if (korak === "lozinka") return idi(await posalji<{ tajna: string; poveznica: string }>("/ja/dvokorak/pocni", x));
          await posalji("/ja/dvokorak/iskljuci", x);
          idi("");
          promjena();
        }); }}>
          {moja}
          {korak === "iskljuci" && <Polje naziv={tr("Kod iz aplikacije na mobitelu ili rezervni kod")} name="kod" autoComplete="one-time-code" autoCapitalize="none" required />}
          <Greska>{s.greska}</Greska>
          <div className="act"><button className="go" disabled={s.zauzet}>{korak === "lozinka" ? tr("Dalje") : tr("Isključi")}</button>{odustani}</div>
        </form>
      ) : rezervnih === null ? <>
        <p className="mut razmak">{tr("Uz lozinku se pri svakoj prijavi upisuje i kod iz aplikacije na mobitelu, pa tko sazna samo lozinku ne može ući.")}</p>
        <button type="button" onClick={() => idi("lozinka")}>{tr("Uključi prijavu u dva koraka")}</button>
      </> : <>
        <p className="razmak">{tr`Uključena je. Preostalo rezervnih kodova: ${rezervnih}. Nove dobijete kad je isključite i ponovno uključite.`}</p>
        <button type="button" onClick={() => idi("iskljuci")}>{tr("Isključi prijavu u dva koraka")}</button>
      </>}
    </>
  );
}

function Lozinka({ promjena }: { promjena: () => void }) {
  const [otvoreno, otvori] = useState(false), [gotovo, zapamti] = useState(false), s = useSlanje();
  if (!otvoreno) return <>{gotovo && <p role="status" className="dobro">{tr("Lozinka je promijenjena, a ostale prijave su prekinute.")}</p>}<button type="button" onClick={() => { zapamti(false); otvori(true); }}>{tr("Promijeni lozinku")}</button></>;
  return (
    <form className="obrazac" onSubmit={(e) => {
      const { mojaLozinka, lozinka, ponovno } = polja(e);
      s.salji(async () => {
        if (lozinka !== ponovno) throw new Error(tr("Nove lozinke nisu jednake."));
        await posalji("/ja/lozinka", { mojaLozinka, lozinka });
        otvori(false);
        zapamti(true);
        promjena();
      });
    }}>
      <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" autoFocus required />
      <div className="two">
        <Polje naziv={tr("Nova lozinka, barem 10 znakova")} name="lozinka" type="password" minLength={10} maxLength={200} autoComplete="new-password" required />
        <Polje naziv={tr("Ponovite novu lozinku")} name="ponovno" type="password" autoComplete="new-password" required />
      </div>
      <p className="mut">{tr("Najbolje je nekoliko nepovezanih riječi. Na ostalim uređajima morat ćete se ponovno prijaviti.")}</p>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => otvori(false)} /></div>
    </form>
  );
}
