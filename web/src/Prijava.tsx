import { type FormEvent, useEffect, useId, useState } from "react";
import type { Pokretanje } from "../../src/ured.ts";
import { posalji, useSlanje, vratiKopiju } from "./api.ts";
import { Greska, Ikona, type ImeIkone, Polje, Radnja } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";

export const polja = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};

function PoljePrijave({ ikona, naziv, type, ...x }: { ikona: ImeIkone; naziv: string } & React.ComponentProps<"input">) {
  const [vidi, pokazi] = useState(false), id = useId();
  return (
    <div>
      <label className="naslov" htmlFor={id}>{naziv}</label>
      <span className="s-ikonom"><Ikona ime={ikona} /><input id={id} type={vidi ? "text" : type} {...x} />
        {type === "password" && <Radnja ikona={vidi ? "oko-skriveno" : "oko"} naziv={vidi ? tr("Sakrij lozinku") : tr("Prikaži lozinku")} onClick={() => pokazi(!vidi)} />}</span>
    </div>);
}

export function Prijava({ pokretanje, gotovo }: { pokretanje: Pokretanje; gotovo: () => void }) {
  const s = useSlanje(), [upisano, zapamti] = useState<Record<string, string> | null>(null), [pomoc, pokaziPomoc] = useState(false);
  const salji = (p: Record<string, string>) => s.salji(async () => { if ((await posalji<{ trebaKod: true } | null>("/prijava", p))?.trebaKod) zapamti(p); else gotovo(); });
  if (pomoc) return (
    <div className="stackv">
      <h1>{tr("Ne možete se prijaviti")}</h1>
      <p>{tr("Novu lozinku postavlja vam administrator, a on isključuje i drugi korak ako ste ostali bez mobitela.")}</p>
      <p>{tr("Ako ste jedini administrator:")} {pokretanje === "program" ? tr("u izborniku „Aldo” na vrhu odaberite „Obnovi pristup”.")
        : pokretanje === "server" ? tr("na serveru, u mapi server, pokrenite ovu naredbu i otvorite poveznicu koju ispiše.")
          : tr("na računalu na kojem Aldo radi, u njegovoj mapi, pokrenite ovu naredbu i otvorite poveznicu koju ispiše.")}</p>
      {pokretanje !== "program" && <p className="kljuc">{pokretanje === "server" ? "docker compose exec aldo node src/obnovi.ts" : "npm run obnova"}</p>}
      <button type="button" className="lnk" onClick={() => pokaziPomoc(false)}>{tr("Natrag")}</button>
    </div>
  );
  if (upisano) return (
    <form key="kod" className="stackv" onSubmit={(e) => void salji({ ...upisano, ...polja(e) })}>
      <h1>{tr("Drugi korak prijave")}</h1>
      <PoljePrijave ikona="sigurnost" naziv={tr("Kod iz aplikacije na mobitelu")} name="kod" autoComplete="one-time-code" autoCapitalize="none" autoFocus required />
      <p className="mut">{tr("Bez mobitela upišite jedan od rezervnih kodova.")}</p>
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet}>{tr("Prijavi se")}</button>
      <button type="button" className="lnk" onClick={() => zapamti(null)}>{tr("Natrag")}</button>
    </form>
  );
  return (
    <form className="stackv" onSubmit={(e) => void salji(polja(e))}>
      <h1>{tr("Prijava u Aldo")}</h1>
      <PoljePrijave ikona="pojedinac" naziv={tr("Korisničko ime")} name="korisnickoIme" autoComplete="username" autoCapitalize="none" autoFocus required />
      <PoljePrijave ikona="lozinka" naziv={tr("Lozinka")} name="lozinka" type="password" autoComplete="current-password" required />
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet}>{tr("Prijavi se")}</button>
      <button type="button" className="lnk" onClick={() => pokaziPomoc(true)}>{tr("Ne mogu se prijaviti")}</button>
    </form>
  );
}

export function Obnova({ kod, gotovo }: { kod: string; gotovo: () => void }) {
  const s = useSlanje(), [svi, postavi] = useState<{ ime: string; korisnickoIme: string }[]>(), [greska, javi] = useState<string>();
  useEffect(() => { posalji<{ administratori: { ime: string; korisnickoIme: string }[] }>("/obnova/provjeri", { kod }).then((o) => postavi(o.administratori), (e: Error) => javi(e.message)); }, [kod]);
  if (!svi) return (
    <div className="stackv">
      <h1>{tr("Obnova pristupa")}</h1>
      <Greska>{greska}</Greska>
      {greska && <button type="button" className="lnk" onClick={() => { location.hash = "#/"; }}>{tr("Nastavi na prijavu")}</button>}
    </div>
  );
  return (
    <form className="stackv" onSubmit={(e) => {
      const { korisnickoIme, lozinka, ponovno } = polja(e);
      void s.salji(async () => {
        if (lozinka !== ponovno) throw new Error(tr("Nove lozinke nisu jednake."));
        await posalji("/obnova", { kod, korisnickoIme, lozinka });
        location.hash = "#/sigurnost";
        gotovo();
      });
    }}>
      <h1>{tr("Obnova pristupa")}</h1>
      <p className="mut">{tr("Postavite novu lozinku administratora. Drugi korak prijave se isključuje, a sve dosadašnje prijave prekidaju. Kad uđete, ponovno uključite drugi korak.")}</p>
      {svi.length === 1 ? <p>{svi[0]!.ime} ({svi[0]!.korisnickoIme})<input type="hidden" name="korisnickoIme" value={svi[0]!.korisnickoIme} /></p>
        : <PoljePrijave ikona="pojedinac" naziv={tr("Korisničko ime administratora")} name="korisnickoIme" autoComplete="username" autoCapitalize="none" list="administratori" required />}
      <datalist id="administratori">{svi.map((a) => <option key={a.korisnickoIme} value={a.korisnickoIme}>{a.ime}</option>)}</datalist>
      <PoljePrijave ikona="lozinka" naziv={tr("Nova lozinka, barem 10 znakova")} name="lozinka" type="password" minLength={10} maxLength={200} autoComplete="new-password" autoFocus required />
      <PoljePrijave ikona="lozinka" naziv={tr("Ponovite novu lozinku")} name="ponovno" type="password" autoComplete="new-password" required />
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet}>{tr("Postavi lozinku i prijavi me")}</button>
    </form>
  );
}

export function Postavljanje({ kod, gotovo }: { kod: string; gotovo: () => void }) {
  const s = useSlanje(), [upisan, upisi] = useState(kod), [izKopije, prebaci] = useState(false), [neispravni, javi] = useState<string[]>([]), [zakljucana, jest] = useState(true);
  const zavrsi = () => { location.hash = "#/"; gotovo(); };
  const poljeKoda = !kod && <Polje naziv={tr("Kod koji je Aldo ispisao pri pokretanju")} value={upisan} onChange={(e) => upisi(e.target.value)} autoComplete="off" required />;
  if (neispravni.length) return (
    <div className="stackv">
      <h1>{tr("Podaci su vraćeni")}</h1>
      <p className="istaknuto">{tr`Knjige ovih klijenata u kopiji nisu ispravne: ${neispravni.join(", ")}. Pokušajte s drugom kopijom ili se javite podršci.`}</p>
      <button type="button" className="go" onClick={zavrsi}>{tr("Nastavi na prijavu")}</button>
    </div>
  );
  if (izKopije) return (
    <form key="kopija" className="stackv" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), d = f.get("kopija") as File, lozinka = String(f.get("lozinkaKopije") ?? "");
      void s.salji(async () => { const n = (await vratiKopiju(upisan.trim(), d, lozinka)).neispravni; if (n.length) javi(n); else zavrsi(); });
    }}>
      <h1>{tr("Vraćanje iz kopije")}</h1>
      <p className="mut">{tr("Vraćaju se svi klijenti, dokumenti i korisnici. Prijavit ćete se istim korisničkim imenom i lozinkom kao prije.")}</p>
      {poljeKoda}
      <Polje naziv={tr("Sigurnosna kopija (aldo-kopija-…)")} name="kopija" type="file" accept=".age,.zip" required onChange={(e) => jest(!e.target.files?.[0]?.name.endsWith(".zip"))} />
      {zakljucana ? <PoljePrijave ikona="lozinka" naziv={tr("Lozinka kopije")} name="lozinkaKopije" type="password" autoComplete="off" required />
        : <p className="mut">{tr("Ova je kopija iz starije verzije i nema lozinku.")}</p>}
      <p className="mut">{tr("Nakon selidbe radite samo u novom Aldu. Dva Alda s istim podacima mogla bi isti račun poslati dvaput.")}</p>
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet}>{s.zauzet ? tr("Vraćam podatke") : tr("Vrati podatke")}</button>
      <button type="button" className="lnk" disabled={s.zauzet} onClick={() => prebaci(false)}>{tr("Natrag")}</button>
    </form>
  );
  return (
    <form className="stackv" onSubmit={(e) => {
      const p = polja(e);
      s.salji(async () => {
        await posalji("/postavljanje", { ...p, kod: upisan.trim() });
        zavrsi();
      });
    }}>
      <h1>{tr("Prvo postavljanje")}</h1>
      <p className="mut">{tr("Napravite svoj račun. Bit ćete administrator, pa ćete moći dodavati tvrtke i druge korisnike.")}</p>
      {poljeKoda}
      <Polje naziv={tr("Ime i prezime")} name="ime" autoComplete="name" required />
      <PoljePrijave ikona="pojedinac" naziv={tr("Korisničko ime")} name="korisnickoIme" autoComplete="username" autoCapitalize="none" required />
      <PoljePrijave ikona="lozinka" naziv={tr("Lozinka, barem 10 znakova")} name="lozinka" type="password" minLength={10} autoComplete="new-password" required />
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet}>{tr("Napravi račun")}</button>
      <button type="button" className="lnk" onClick={() => prebaci(true)}>{tr("Već imam Aldo, vrati iz kopije")}</button>
    </form>
  );
}
