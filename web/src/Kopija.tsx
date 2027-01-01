import { type FormEvent, type ReactNode, useState } from "react";
import type { Kopija as Napravljena, StanjeKopija, Tvrtka } from "../../src/ured.ts";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr } from "./jezik.ts";
import { kada, velicina } from "./oblik.ts";
import { polja } from "./Prijava.tsx";

interface Pripremljeno { naziv: string; velicina: number; zeton: string; minuta: number }
type Kopirano = Pripremljeno & Napravljena;
type Izvezeno = Pripremljeno & { manjkaju: string[] };

const poveznica = (p: Pripremljeno) => ({ href: `/api/v1/preuzimanja/${p.zeton}`, download: p.naziv });
const pokreni = (p: Pripremljeno) => Object.assign(document.createElement("a"), poveznica(p)).click();

export function Kopija() {
  const stanje = usePodaci<StanjeKopija>("/kopija"), klijenti = usePodaci<Tvrtka[]>("/tvrtke");
  const [otvoreno, otvori] = useState<"kopija" | "izvoz" | null>(null), [klijent, odaberi] = useState(""), [kopija, napravljena] = useState<Kopirano>(), [izvoz, izvezeno] = useState<Izvezeno>();
  const zatvori = () => otvori(null);
  return (
    <section>
      <h2 className="gore razmak">{tr("Kopija i izvoz podataka")}</h2>
      <Ucitano p={stanje}>{(s) => (
        <dl className="opis">
          <dt>{tr("Sigurnosna kopija")}</dt>
          <dd>
            <p>{tr("Svi klijenti, dokumenti i korisnici u jednoj datoteci, iz koje se Aldo može vratiti. Zaključana je lozinkom koju sami odredite.")}</p>
            <p className="mut razmak">{s.zadnja ? tr`Zadnja je napravljena ${kada(s.zadnja.kada)} (${velicina(s.zadnja.velicina)}).` : tr("Još nije napravljena nijedna.")}</p>
            {kopija && <div role="status" className="razmak">
              {kopija.upozorenja.length ? <p className="istaknuto">{tr("Kopija je napravljena, ali nije sve u redu:")}</p> : <p className="dobro">{tr("Kopija je napravljena i provjerena.")}</p>}
              <p className="kljuc">{kopija.put}</p>
              {kopija.upozorenja.map((u) => <p key={u} className="istaknuto">{tr(u)}</p>)}
              <p>{tr("Spremite je i na drugi disk ili računalo, jer kvar ovog diska uništava i kopiju na njemu.")}</p>
              <Preuzimanje p={kopija}>{tr("Preuzmi kopiju")}</Preuzimanje>
            </div>}
            {otvoreno === "kopija" ? <Potvrda gumb={tr("Napravi kopiju")} radi={tr("Izrađujem kopiju")} odustani={zatvori} posao={async ({ mojaLozinka, lozinka, ponovno }) => {
                if (lozinka !== ponovno) throw new Error(tr("Lozinke kopije nisu jednake."));
                napravljena(await posalji<Kopirano>("/kopija", { mojaLozinka, lozinka }));
                zatvori();
                stanje.osvjezi();
              }}>
                <div className="two">
                  <Polje naziv={tr("Lozinka kopije, barem 10 znakova")} name="lozinka" type="password" minLength={10} maxLength={200} autoComplete="new-password" autoFocus required />
                  <Polje naziv={tr("Ponovite lozinku kopije")} name="ponovno" type="password" autoComplete="new-password" required />
                </div>
                <p className="istaknuto">{tr("Zapišite je i čuvajte izvan ovog računala. Bez nje kopiju ne može otvoriti nitko, ni podrška.")}</p>
              </Potvrda>
              : <button type="button" onClick={() => { napravljena(undefined); otvori("kopija"); }}>{tr("Napravi sigurnosnu kopiju")}</button>}
          </dd>
          <dt>{tr("Izvoz podataka")}</dt>
          <dd>
            <p className="razmak">{tr("Podaci jednog klijenta za Excel ili drugi program, zajedno s izvornim dokumentima. Klijent se iz izvoza može i vratiti u Aldo, na ekranu Prijenos iz drugog programa.")}</p>
            {izvoz && <div role="status" className="razmak">
              <p className="dobro">{tr`Izvoz je spreman i preuzima se: ${izvoz.naziv}`}</p>
              {izvoz.manjkaju.length > 0 && <p className="istaknuto">{tr`Ovih dokumenata nema na disku, pa nisu izvezeni: ${izvoz.manjkaju.join(", ")}`}</p>}
              <Preuzimanje p={izvoz}>{tr("Preuzmi ponovno")}</Preuzimanje>
            </div>}
            {otvoreno === "izvoz" ? <Potvrda gumb={tr("Izvezi")} radi={tr("Pripremam izvoz")} moze={!!klijent} odustani={zatvori} posao={async ({ mojaLozinka }) => { const p = await posalji<Izvezeno>(`/tvrtke/${klijent}/izvoz`, { mojaLozinka }); izvezeno(p); zatvori(); pokreni(p); }}>
                <Izbor naziv={tr("Klijent")} obavezno vrijednost={klijent} promijeni={odaberi} mogucnosti={(klijenti.podaci ?? []).map((t) => ({ id: t.id, naziv: t.naziv, opis: t.oib }))} />
                <Greska>{klijenti.greska}</Greska>
              </Potvrda>
              : <button type="button" onClick={() => { izvezeno(undefined); otvori("izvoz"); }}>{tr("Izvezi podatke klijenta")}</button>}
          </dd>
        </dl>)}</Ucitano>
    </section>
  );
}

const Preuzimanje = ({ p, children }: { p: Pripremljeno; children: ReactNode }) => (
  <p><a {...poveznica(p)}>{children}</a> <span className="mut">{tr`${velicina(p.velicina)}, poveznica vrijedi ${p.minuta} minuta`}</span></p>);

export function Potvrda({ gumb, radi, moze = true, posao, odustani, children }: { gumb: string; radi: string; moze?: boolean; posao: (upisano: Record<string, string>) => Promise<void>; odustani: () => void; children?: ReactNode }) {
  const s = useSlanje();
  return (
    <form className="obrazac" onSubmit={(e: FormEvent<HTMLFormElement>) => { const p = polja(e); s.salji(() => posao(p)); }}>
      {children}
      <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" autoFocus={!children} required />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet || !moze}>{s.zauzet ? radi : gumb}</button><Radnja ikona="prekini" naziv={tr("Odustani")} disabled={s.zauzet} onClick={odustani} /></div>
    </form>
  );
}
