import { type ReactNode, useEffect, useState } from "react";
import { type Korisnik, type ObrisaniKorisnik, type Razina, type Tvrtka, VRSTE_KLIJENATA, type VrstaKlijenta } from "../../src/ured.ts";
import { MODULI, type Modul, moduliZa, promijeniModul, SVI_MODULI, uskladiModule } from "../../src/moduli.ts";
import { type Brisanja, BrisanjeKlijenta, IzbaciTestnu, ObrisaniKlijenti, ZapisiBrisanja } from "./Brisanje.tsx";
import { posalji, usePodaci, useSlanje } from "./api.ts";
import { Greska, Ikona, ImeKlijenta, Polje, Radnja, Ucitano, Veza } from "./dijelovi.tsx";
import { Izbor } from "./Izbor.tsx";
import { kada, odgovara } from "./oblik.ts";
import { polja } from "./Prijava.tsx";
import { tr } from "./jezik.ts";
import { usePamti, zamijeni } from "./povratak.ts";
import { poRedu } from "./Red.tsx";

const vrstaKlijenta = (t: Pick<Tvrtka, "vrsta" | "testna">) => (t.testna ? tr("Testna tvrtka") : tr(VRSTE_KLIJENATA[t.vrsta]));

export function Klijenti({ tvrtke, provjera, administrator, nedostupna, promjena }: { tvrtke: Tvrtka[]; provjera: Record<string, number> | undefined; administrator: boolean; nedostupna: boolean; promjena: () => void }) {
  const [trazi, postavi] = usePamti("trazi", ""), [nova, otvori] = useState(false), [izbacuje, izbaci] = useState(false), [vrsta, odaberi] = useState<VrstaKlijenta>("tvrtka"), [iskljuceni, iskljuci] = useState<Modul[]>([]), s = useSlanje();
  const [kartica, otvoriKarticu] = usePamti<"klijenti" | "obrisani" | "zapisi">("kartica", "klijenti"), brisanja = usePodaci<Brisanja>(administrator ? "/obrisani" : null), obrisanih = brisanja.podaci?.klijenti.length ?? 0;
  const ponudeni = moduliZa(vrsta), broj = (t: Tvrtka) => provjera?.[t.id] ?? 0;
  const vidljive = tvrtke.filter((t) => odgovara(`${t.naziv} ${t.oib ?? ""} ${vrstaKlijenta(t)}`, trazi));
  const ceka = vidljive.filter(broj).sort((x, y) => broj(y) - broj(x)), mirni = vidljive.filter((t) => !broj(t));
  const skupina = (naslov: string, klijenti: Tvrtka[]) => klijenti.length > 0 && (
    <section className="skupina">
      <h2>{naslov} <span className="mut">{klijenti.length}</span></h2>
      <ul className="ceka" onKeyDown={poRedu}>{klijenti.map((t) => (
        <li key={t.id}>
          <a href={`#/t/${t.id}`}>
            <Ikona ime={t.vrsta} />
            <span className="sto"><strong>{t.naziv}</strong><small>{[vrstaKlijenta(t), t.oib ? `${tr("OIB")} ${t.oib}` : !t.testna && tr("OIB nije upisan"), t.razina === "cita" && tr("Samo pregled")].filter(Boolean).join(" · ")}</small></span>
          </a>
          <span className="uz">
            {broj(t) > 0 && <a className="treba dopuni" href={`#/t/${t.id}/provjera`} aria-label={`${tr`Na provjeri: ${broj(t)}`}, ${t.naziv}`}>{tr`Na provjeri: ${broj(t)}`}</a>}
            {administrator && t.testna && <Radnja ikona="prekini" naziv={tr("Izbaci testnu tvrtku")} aria-expanded={izbacuje} onClick={() => izbaci(!izbacuje)} />}
            <Veza ikona="postavke" naziv={tr("Postavke klijenta")} aria-label={tr`Postavke klijenta ${t.naziv}`} href={`#/klijenti/${t.id}`} />
          </span>
        </li>))}
      </ul>
      {izbacuje && klijenti.filter((t) => t.testna).map((t) => <div key={t.id} className="razmak-gore"><IzbaciTestnu naziv={t.naziv} odustani={() => izbaci(false)} gotovo={() => { izbaci(false); brisanja.osvjezi(); promjena(); }} /></div>)}
    </section>);
  return (
    <>
      <div className="bar">
        <h1>{tr("Svi klijenti")}</h1>
        {kartica === "klijenti" && <div className="act">
          {tvrtke.length > 0 && <input className="trazi" type="search" placeholder={tr("Traži po nazivu ili OIB-u")} aria-label={tr("Traži klijenta")} value={trazi} onChange={(e) => postavi(e.target.value)} />}
          {administrator && <Veza ikona="prijenos" naziv={tr("Prenesi iz drugog programa")} href="#/prijenos" />}
          {administrator && <Radnja ikona="nova" className="go nova" naziv={tr("Novi klijent")} aria-expanded={nova} onClick={() => { iskljuci([]); otvori(!nova); }} />}
        </div>}
      </div>
      {nedostupna && <Greska>{tr("Ta tvrtka ne postoji ili joj nemate pristup.")}</Greska>}
      {administrator && <div className="seg razmak">
        <button type="button" aria-pressed={kartica === "klijenti"} onClick={() => otvoriKarticu("klijenti")}>{tr("Klijenti")}</button>
        <button type="button" aria-pressed={kartica === "obrisani"} onClick={() => otvoriKarticu("obrisani")}>{tr("Obrisani")}{obrisanih ? ` (${obrisanih})` : ""}</button>
        <button type="button" aria-pressed={kartica === "zapisi"} onClick={() => otvoriKarticu("zapisi")}>{tr("Zapisi o brisanjima")}</button>
      </div>}
      {kartica === "obrisani" && <Ucitano p={brisanja}>{(b) => <ObrisaniKlijenti b={b} promjena={() => { brisanja.osvjezi(); promjena(); }} />}</Ucitano>}
      {kartica === "zapisi" && <Ucitano p={brisanja}>{(b) => <ZapisiBrisanja zapisi={b.povijest} />}</Ucitano>}
      {kartica === "klijenti" && <>
      {nova && (
        <form className="obrazac" onSubmit={(e) => {
          const p = polja(e);
          s.salji(async () => {
            const { id } = await posalji<{ id: string }>("/tvrtke", { naziv: p.naziv, oib: p.oib || undefined, vrsta, proba: p.proba === "on", iskljuceni: iskljuceni.filter((m) => ponudeni.includes(m)) });
            promjena();
            otvori(false);
            location.hash = `#/t/${id}${p.proba || vrsta === "pojedinac" ? "" : "/konta"}`;
          });
        }}>
          <div className="seg">{Object.entries(VRSTE_KLIJENATA).map(([v, n]) => <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => odaberi(v as VrstaKlijenta)}><ImeKlijenta naziv={tr(n)} vrsta={v as VrstaKlijenta} /></button>)}</div>
          <div className="two">
            <Polje naziv={vrsta === "pojedinac" ? tr("Ime i prezime") : tr("Naziv")} name="naziv" autoFocus required />
            <Polje naziv={tr("OIB")} name="oib" inputMode="numeric" pattern="\d{11}" title={tr("OIB ima 11 znamenki")} />
          </div>
          {vrsta !== "pojedinac" && <p className="mut">{tr("Klijent već ima knjige u drugom programu?")} <a href="#/prijenos">{tr("Prenesite ih")}</a></p>}
          {ponudeni.length > 1 && <OdabirModula naslov moduli={ponudeni} iskljuceni={iskljuceni} promijeni={iskljuci} />}
          <label className="kvacica"><input type="checkbox" name="proba" /> {tr("Ispuni izmišljenim podacima za probu")}</label>
          <Greska>{s.greska}</Greska>
          <button className="go" disabled={s.zauzet}>{{ tvrtka: tr("Dodaj tvrtku"), pojedinac: tr("Dodaj pojedinca"), proracunski: tr("Dodaj proračunskog korisnika") }[vrsta]}</button>
        </form>
      )}
      {!tvrtke.length && !nova && <p className="mut">{administrator ? tr("Još nema tvrtki. Dodajte prvu, može i s izmišljenim podacima za probu.") : tr("Još nemate pristup nijednoj tvrtki. Zatražite ga od administratora.")}</p>}
      {tvrtke.length > 0 && !vidljive.length && <p className="mut">{tr("Nema takvog klijenta.")}</p>}
      {!provjera ? <p className="mut" aria-busy="true">{tr("Učitavam")}</p> : <>
        {skupina(tr("Čekaju vas"), ceka)}
        {skupina(ceka.length ? tr("Ništa vas ne čeka") : tr("Klijenti"), mirni)}
      </>}
      </>}
    </>
  );
}

interface Sve { korisnici: Korisnik[]; pristupi: { korisnikId: string; tvrtkaId: string; razina: Razina }[]; tvrtke: Pick<Tvrtka, "id" | "naziv" | "vrsta">[]; obrisani: ObrisaniKorisnik[] }
const RAZINE = [["nema", tr("Bez pristupa")], ["cita", tr("Pregled")], ["predlaze", tr("Predlaganje")], ["knjizi", tr("Knjiženje")]] as const;

export function Korisnici({ ja, promjena }: { ja: string; promjena: () => void }) {
  const p = usePodaci<Sve>("/korisnici");
  return <Ucitano p={p}>{(sve) => <PopisKorisnika sve={sve} ja={ja} promjena={() => { p.osvjezi(); promjena(); }} />}</Ucitano>;
}

function PopisKorisnika({ sve, ja, promjena }: { sve: Sve; ja: string; promjena: () => void }) {
  const [nov, otvori] = useState(false), [izmjena, mijenjaj] = useState(false), [brise, brisi] = useState(false), [obrisan, javi] = useState(""), [tko, odaberi] = useState(ja), [trazi, postavi] = useState(""), pristup = useSlanje();
  const razina = (tvrtkaId: string) => sve.pristupi.find((x) => x.korisnikId === tko && x.tvrtkaId === tvrtkaId)?.razina ?? "nema";
  const odabran = sve.korisnici.find((k) => k.id === tko), agent = odabran?.vrsta === "agent";
  const vidljive = sve.tvrtke.filter((t) => odgovara(t.naziv, trazi));
  return (
    <>
      <div className="bar"><h1>{tr("Korisnici")}</h1><Radnja ikona="nova" className="go nova" naziv={tr("Novi korisnik")} aria-expanded={nov} onClick={() => { mijenjaj(false); brisi(false); javi(""); otvori(!nov); }} /></div>
      {obrisan && <p role="status" className="dobro">{tr`Korisnik ${obrisan} je obrisan.`}</p>}
      {nov && <PodaciKorisnika key="nov" zatvori={() => otvori(false)} spremljeno={(id) => { promjena(); odaberi(id); otvori(false); }} />}
      {!nov && <>
      <div className="raz">
        <div className="act">
          <div className="siroko"><Izbor naziv={tr("Korisnik")} vrijednost={tko} promijeni={(id) => { odaberi(id); mijenjaj(false); brisi(false); javi(""); }} mogucnosti={sve.korisnici.map((k) => ({ id: k.id, naziv: `${k.ime} (${k.korisnickoIme ?? "agent"})${k.administrator ? tr(", administrator") : ""}` }))} /></div>
          {!agent && <Radnja ikona="postavke" naziv={tr("Izmijeni podatke")} className="dolje" aria-expanded={izmjena} onClick={() => { brisi(false); mijenjaj(!izmjena); }} />}
          {tko !== ja && <Radnja ikona="prekini" naziv={tr("Obriši korisnika")} className="dolje" aria-expanded={brise} onClick={() => { mijenjaj(false); javi(""); brisi(!brise); }} />}
        </div>
      </div>
      {izmjena && <PodaciKorisnika key={tko} korisnik={sve.korisnici.find((k) => k.id === tko)} zatvori={() => mijenjaj(false)} spremljeno={() => { promjena(); mijenjaj(false); }} />}
      {brise && odabran && <BrisanjeKorisnika key={tko} korisnik={odabran} odustani={() => brisi(false)} gotovo={() => { brisi(false); javi(odabran.ime); odaberi(ja); promjena(); }} />}
      {odabran?.dvokorak && tko !== ja && <DrugiKorak key={tko} korisnik={odabran} gotovo={promjena} />}
      <Greska>{pristup.greska}</Greska>
      <h2>{tr("Moduli")}</h2>
      <p className="mut">{tr("Vrijede kod svih klijenata kojima korisnik ima pristup.")}</p>
      <div className="razmak"><OdabirModula moduli={SVI_MODULI} iskljuceni={odabran?.iskljuceni ?? []} zauzet={pristup.zauzet} promijeni={(iskljuceni) => pristup.salji(async () => { await posalji(`/korisnici/${tko}/moduli`, { iskljuceni }); promjena(); })} /></div>
      <div className="bar">
        <h2>{tr("Pristup tvrtkama")}</h2>
        {sve.tvrtke.length > 0 && <input className="trazi" type="search" placeholder={tr("Traži tvrtku")} aria-label={tr("Traži tvrtku")} value={trazi} onChange={(e) => postavi(e.target.value)} />}
      </div>
      {!sve.tvrtke.length && <p className="mut">{tr("Još nema tvrtki. Dodajte ih na ekranu Svi klijenti.")}</p>}
      <ul className="redovi">{vidljive.map((t) => (
        <li key={t.id}>
          <span><ImeKlijenta {...t} /></span>
          <div className="seg" role="group" aria-label={t.naziv}>{RAZINE.filter(([r]) => r !== (agent ? "knjizi" : "predlaze")).map(([r, n]) => (
            <button key={r} type="button" aria-pressed={razina(t.id) === r} disabled={pristup.zauzet}
              onClick={() => pristup.salji(async () => { await posalji(`/korisnici/${tko}/pristup`, { tvrtkaId: t.id, razina: r }); promjena(); })}>{n}</button>))}
          </div>
        </li>))}
      </ul>
      {sve.obrisani.length > 0 && (
        <details className="gore"><summary>{tr("Obrisani korisnici")}</summary>
          <table className="stack">
            <thead><tr><th>{tr("Ime")}</th><th>{tr("Kada")}</th><th>{tr("Obrisala osoba")}</th></tr></thead>
            <tbody>{sve.obrisani.map((k) => <tr key={k.id}><td data-l={tr("Ime")}>{k.ime}{k.vrsta === "agent" && " (agent)"}</td><td data-l={tr("Kada")}>{kada(k.obrisan)}</td><td data-l={tr("Obrisala osoba")}>{k.obrisao}</td></tr>)}</tbody>
          </table>
        </details>)}
      </>}
    </>
  );
}

function DrugiKorak({ korisnik: k, gotovo }: { korisnik: Korisnik; gotovo: () => void }) {
  const s = useSlanje(), [pita, pitaj] = useState(false);
  if (!pita) return <p className="mut razmak">{tr("Prijavljuje se u dva koraka.")} <button type="button" className="lnk" onClick={() => pitaj(true)}>{tr("Isključi drugi korak")}</button></p>;
  return (
    <form className="obrazac" onSubmit={(e) => { const p = polja(e); s.salji(async () => { await posalji(`/korisnici/${k.id}/dvokorak/iskljuci`, p); gotovo(); }); }}>
      <p>{tr`${k.ime} će se prijavljivati samo lozinkom. Isključite drugi korak samo ako vas je osoba to sama zamolila, jer je ostala bez mobitela i rezervnih kodova.`}</p>
      <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" autoFocus required />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Isključi drugi korak")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={() => pitaj(false)} /></div>
    </form>
  );
}

function BrisanjeKorisnika({ korisnik: k, odustani, gotovo }: { korisnik: Korisnik; odustani: () => void; gotovo: () => void }) {
  const s = useSlanje();
  return (
    <form className="obrazac" onSubmit={(e) => { const p = polja(e); s.salji(async () => { await posalji(`/korisnici/${k.id}/obrisi`, p); gotovo(); }); }}>
      <div className="pitanje stackv">
        <p>{k.vrsta === "agent" ? tr`${k.ime} odmah gubi ključ i pristup svim klijentima. To se ne može vratiti.` : tr`${k.ime} se više neće moći prijaviti i odmah gubi pristup svim klijentima. To se ne može vratiti, ali osobu možete ponovno dodati kao novog korisnika.`}</p>
        <p>{tr("Ime ostaje na temeljnicama i u povijesti.")}</p>
      </div>
      <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" autoFocus required />
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Obriši korisnika")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
}

function OdabirModula({ naslov, moduli, iskljuceni, promijeni, zauzet }: { naslov?: boolean; moduli: Modul[]; iskljuceni: Modul[]; promijeni: (m: Modul[]) => void; zauzet?: boolean }) {
  const [poruka, javi] = useState(""), svi = moduli.every((m) => !iskljuceni.includes(m));
  const odaberi = (m: Modul) => {
    const novi = promijeniModul(iskljuceni, m), ukljucen = !novi.includes(m), uz = moduli.filter((x) => x !== m && novi.includes(x) !== iskljuceni.includes(x)).map((x) => tr(MODULI[x]));
    javi(uz.length ? tr`Uz modul ${tr(MODULI[m])} ${ukljucen ? tr("uključeno je i") : tr("isključeno je i")}: ${uz.join(", ")}.` : "");
    promijeni(novi);
  };
  return (
    <div>
      {naslov && <span className="naslov">{tr("Moduli")}</span>}
      <div className="seg vise moduli" role="group" aria-label={tr("Moduli")}>
        {moduli.map((m) => <button key={m} type="button" aria-pressed={!iskljuceni.includes(m)} disabled={zauzet} onClick={() => odaberi(m)}>{tr(MODULI[m])}</button>)}
        <Radnja ikona={svi ? "prekini" : "potvrdi"} naziv={svi ? tr("Isključi sve") : tr("Uključi sve")} disabled={zauzet} onClick={() => { javi(""); promijeni(svi ? uskladiModule(moduli) : iskljuceni.filter((m) => !moduli.includes(m))); }} />
      </div>
      <p className="mut" role="status">{poruka}</p>
    </div>
  );
}

export function PostavkeKlijenta({ t, administrator, kartica, podaci, promjena }: { t: Tvrtka; administrator: boolean; kartica: string | undefined; podaci: ReactNode; promjena: () => void }) {
  const ime = <h1 className="razmak"><ImeKlijenta {...t} /></h1>, put = `#/klijenti/${t.id}`, naslov = t.vrsta === "pojedinac" ? tr("Osobni podaci") : tr("Podaci tvrtke");
  if (!administrator) return <>{ime}<h2>{naslov}</h2>{podaci}</>;
  const uredi = kartica === "klijent";
  return (
    <>
      {ime}
      <div className="seg razmak">
        <button type="button" aria-pressed={!uredi} onClick={() => zamijeni(put)}>{naslov}</button>
        <button type="button" aria-pressed={uredi} onClick={() => zamijeni(`${put}/klijent`)}>{tr("Moduli i brisanje")}</button>
      </div>
      {uredi ? <UredKlijenta t={t} promjena={promjena} /> : podaci}
    </>
  );
}

function UredKlijenta({ t, promjena }: { t: Tvrtka; promjena: () => void }) {
  const [spremljeno, zapamti] = useState(false);
  useEffect(() => {
    if (!spremljeno) return;
    const ceka = setTimeout(() => zapamti(false), 4000);
    return () => clearTimeout(ceka);
  }, [spremljeno]);
  return <><ModuliKlijenta t={t} spremljeno={() => { zapamti(true); promjena(); }} />{spremljeno && <p role="status" className="dobro">{tr("Podaci su spremljeni.")}</p>}<BrisanjeKlijenta t={t} promjena={promjena} /></>;
}

function ModuliKlijenta({ t, spremljeno }: { t: Tvrtka; spremljeno: () => void }) {
  const s = useSlanje(), [iskljuceni, postavi] = useState(t.iskljuceni);
  return (
    <form className="obrazac" onSubmit={(e) => { e.preventDefault(); s.salji(async () => { await posalji(`/tvrtke/${t.id}`, { iskljuceni }); spremljeno(); }); }}>
      <OdabirModula naslov moduli={moduliZa(t.vrsta)} iskljuceni={iskljuceni} promijeni={postavi} />
      <Greska>{s.greska}</Greska>
      <button className="go" disabled={s.zauzet}>{tr("Spremi")}</button>
    </form>
  );
}

function PodaciKorisnika({ korisnik: k, zatvori, spremljeno }: { korisnik?: Korisnik; zatvori: () => void; spremljeno: (id: string) => void }) {
  const s = useSlanje(), [iskljuceni, iskljuci] = useState<Modul[]>([]), [nova, upisi] = useState(false), [admin, postavi] = useState(!!k?.administrator);
  const potvrda = !k || nova || (admin && !k.administrator);
  return (
    <form className="obrazac" onSubmit={(e) => {
      const x = polja(e);
      s.salji(async () => {
        const podaci = { ime: x.ime, korisnickoIme: x.korisnickoIme, lozinka: x.lozinka || undefined, administrator: x.administrator === "on", oib: x.oib || undefined, mojaLozinka: x.mojaLozinka || undefined, ...(k ? {} : { iskljuceni }) };
        const nov = await posalji<{ id: string } | null>(k ? `/korisnici/${k.id}` : "/korisnici", podaci);
        spremljeno(k?.id ?? nov!.id);
      });
    }}>
      <div className="two">
        <Polje naziv={tr("Ime i prezime")} name="ime" defaultValue={k?.ime} autoComplete="off" autoFocus required />
        <Polje naziv={tr("Korisničko ime")} name="korisnickoIme" defaultValue={k?.korisnickoIme ?? ""} autoComplete="off" autoCapitalize="none" required />
        <Polje naziv={tr("OIB, ako izdaje račune")} name="oib" defaultValue={k?.oib} inputMode="numeric" pattern="\d{11}" title={tr("OIB ima 11 znamenki")} autoComplete="off" />
      </div>
      <Polje naziv={k ? tr("Nova lozinka, prazno ostavlja postojeću") : tr("Početna lozinka, barem 10 znakova")} name="lozinka" type="password" minLength={10} autoComplete="new-password" required={!k} onChange={(e) => upisi(!!e.target.value)} />
      <label className="kvacica"><input type="checkbox" name="administrator" checked={admin} onChange={() => postavi(!admin)} /> {tr("Administrator, smije dodavati tvrtke i korisnike")}</label>
      {!k && <OdabirModula naslov moduli={SVI_MODULI} iskljuceni={iskljuceni} promijeni={iskljuci} />}
      {k && <p className="mut">{tr("Novo ime pokazuje se i na ranijim temeljnicama, a prijašnje ostaje zapisano u knjigama. S novom lozinkom osoba se mora ponovno prijaviti.")}</p>}
      {potvrda && <Polje naziv={tr("Vaša lozinka za Aldo")} name="mojaLozinka" type="password" autoComplete="current-password" required />}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{k ? tr("Spremi") : tr("Dodaj korisnika")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
    </form>
  );
}
