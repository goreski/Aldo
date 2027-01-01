import { type FormEvent, useRef, useState } from "react";
import { AUTONOMNOST, DODATNI, DODATNI_GRUPE, imaMaticu, maticaIzvana, MISLJENJA, type PregledPod, type SifrePod, STANDARDI, type UnosPod, VLASNISTVO } from "../../src/gfiPod.ts";
import { ispisi, procitaj } from "../../src/iznos.ts";
import { type PregledRgfi, SVRHE, type Svrha } from "../../src/rgfi.ts";
import { dohvati, posalji, spremi, uBase64, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import type { Kontekst } from "./Financijsko.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr, trPoruka } from "./jezik.ts";

const FINA_OBRASCI = "https://www.fina.hr/javne-usluge-za-poslovne-subjekte/registri/registar-godisnjih-financijskih-izvjestaja/obrasci-financijskih-izvjestaja";
type SPod = PregledRgfi & { pod: PregledPod };
type Iznosi = Record<string, string>;
const uMogucnosti = (o: Record<string, string>) => Object.entries(o).map(([id, n]) => ({ id, naziv: tr(n) }));
const uTekst = (d: Record<string, number>): Iznosi => Object.fromEntries(Object.entries(d).map(([a, c]) => [a, ispisi(c)]));

export function ObrazacGfiPod({ g, put, smije, svrha, odaberi, uredi }: { g: SPod; put: string; smije: boolean; svrha: Svrha; odaberi: (s: Svrha) => void; uredi: () => void }) {
  const s = useSlanje(), noviji = useRef<HTMLInputElement>(null), { pod } = g;
  const preuzmi = (datoteka?: File) => s.salji(async () => {
    const d = await posalji<{ naziv: string; sadrzaj: string }>(`${put}/pod/obrazac`, { svrha, ...(datoteka && { noviji: uBase64(new Uint8Array(await datoteka.arrayBuffer())) }) });
    spremi(d.naziv, Uint8Array.from(atob(d.sadrzaj), (c) => c.charCodeAt(0)), "application/vnd.ms-excel");
  });
  return (
    <section className="razmak">
      <h2>{tr("Obrazac GFI-POD")}</h2>
      <p className="mut razmak">{tr("Aldo u Finin obrazac upisuje bilancu, račun dobiti i gubitka, podatke o društvu i dodatne podatke za statistiku.")}</p>
      {!pod.spremljeno ? <p className="razmak">{tr("Prvo pregledajte podatke koje knjige ne znaju, na primjer vlasništvo i djelatnost. Dio dodatnih podataka Aldo predlaže iz knjiga.")}</p>
        : pod.nedostaje.length > 0 && <><p>{tr("Obrazac još nije potpun")}</p><ul className="redovi razmak">{pod.nedostaje.map((t) => <li key={t}>{trPoruka(t)}</li>)}</ul></>}
      {pod.spremljeno && pod.upozorenja.length > 0 && <ul className="pitanje upozorenja">{pod.upozorenja.map((t) => <li key={t}>{trPoruka(t)}</li>)}</ul>}
      {smije && <p className="bez-ispisa razmak"><button type="button" className={pod.spremljeno ? "" : "go"} onClick={uredi}>{pod.spremljeno ? tr("Uredi podatke za GFI-POD") : tr("Upiši podatke za GFI-POD")}</button></p>}
      {pod.spremljeno && <div className="bez-ispisa">
        <div className="sitno"><Izbor naziv={tr("Za što se predaje")} vrijednost={svrha} mogucnosti={uMogucnosti(SVRHE)} promijeni={(v) => odaberi(v as Svrha)} /></div>
        <p className="razmak-gore"><button type="button" className="go" disabled={s.zauzet} onClick={() => preuzmi()}>{tr("Preuzmi popunjeni GFI-POD")}</button></p>
        <Greska>{s.greska}</Greska>
        <ol className="koraci razmak-gore">
          <li>{tr("Preuzetu datoteku otvorite u Microsoft Excelu. LibreOffice i Google tablice Fina ne prihvaća.")}</li>
          <li>{tr("Pritisnite F9 i na listu Kont provjerite da nema pogrešaka.")}</li>
          <li>{tr("Spremite je u istom obliku, .xls. Bez toga je Fina ne može učitati.")}</li>
          <li>{tr("Spremljenu datoteku priložite ovdje među dokumente kao obrazac GFI-POD.")}</li>
        </ol>
        <p className="mut razmak-gore">{tr("Fina obrazac povremeno mijenja. Ako na njezinoj stranici postoji noviji, preuzmite ga i Aldo će popuniti njega.")} <a href={FINA_OBRASCI} target="_blank" rel="noreferrer">{tr("Obrasci na stranici Fine")}</a></p>
        <p className="razmak-gore"><input ref={noviji} type="file" accept=".xls" hidden onChange={(e) => { const d = e.target.files?.[0]; e.target.value = ""; if (d) void preuzmi(d); }} /><button type="button" disabled={s.zauzet} onClick={() => noviji.current?.click()}>{tr("Popuni noviji obrazac")}</button></p>
      </div>}
    </section>
  );
}

export function UnosGfiPod({ x, g, put, gotovo, odustani }: { x: Kontekst; g: SPod; put: string; gotovo: () => void; odustani: () => void }) {
  return <Ucitano p={usePodaci<SifrePod>(`${x.api}/rgfi-sifre`)}>{(sifre) => <Unos g={g} put={put} sifre={sifre} gotovo={gotovo} odustani={odustani} />}</Ucitano>;
}

function Unos({ g, put, sifre, gotovo, odustani }: { g: SPod; put: string; sifre: SifrePod; gotovo: () => void; odustani: () => void }) {
  const { pod, godina } = g, s = useSlanje(), [u, postavi] = useState<UnosPod>(pod.unos), [knjige, izKnjiga] = useState({ dodatni: pod.izKnjiga, dodatniPrije: pod.izKnjigaPrije });
  const [iznosi, upisi] = useState(() => ({ dodatni: uTekst(pod.spremljeno ? pod.unos.dodatni : pod.izKnjiga), dodatniPrije: uTekst(pod.spremljeno ? pod.unos.dodatniPrije : { ...pod.izKnjigaPrije, ...pod.unos.dodatniPrije }) }));
  const m = (d: Partial<UnosPod>) => postavi((y) => ({ ...y, ...d })), broj = (t: string) => (t === "" ? null : Number(t)), prije = (u.mjeseciPrije ?? 0) > 0, uGrupi = u.autonomnost !== "1";
  const stupci = ["dodatni", ...(prije ? ["dodatniPrije" as const] : [])] as ("dodatni" | "dodatniPrije")[], iznos = (k: "dodatni" | "dodatniPrije", a: number, t: string) => upisi((y) => ({ ...y, [k]: { ...y[k], [a]: t } }));
  const djelatnost = (nkd: string) => { m({ nkd }); void s.salji(async () => {
    const { pod: p } = await dohvati<SPod>(`${put}${upit({ nkd })}`), novo = { dodatni: p.izKnjiga, dodatniPrije: p.izKnjigaPrije };
    const uskladi = (t: Iznosi, staro: Record<string, number>, bit: Record<string, number>) => Object.fromEntries([...new Set([...Object.keys(t), ...Object.keys(bit)])].map((a) => [a, (procitaj(t[a] ?? "") ?? 0) === (staro[a] ?? 0) ? (bit[a] ? ispisi(bit[a]) : "") : t[a]!]));
    upisi((y) => ({ dodatni: uskladi(y.dodatni, knjige.dodatni, novo.dodatni), dodatniPrije: uskladi(y.dodatniPrije, knjige.dodatniPrije, novo.dodatniPrije) }));
    izKnjiga(novo);
  }); };
  const salji = (e: FormEvent) => { e.preventDefault(); void s.salji(async () => {
    const uCente = (t: Iznosi) => Object.fromEntries(Object.entries(t).flatMap(([a, y]) => { if (!y.trim() || (!uGrupi && DODATNI_GRUPE.includes(Number(a)))) return []; const c = procitaj(y, 2, true); if (c === null) throw new Error(tr`Iznos nije ispravan: ${y}`); return [[a, c]]; }));
    await posalji(`${put}/pod`, { ...u, nkd: u.nkd || undefined, pocetak: u.pocetak || undefined, oibRevizora: u.oibRevizora || undefined, dodatni: uCente(iznosi.dodatni), dodatniPrije: prije ? uCente(iznosi.dodatniPrije) : {} });
    gotovo();
  }); };
  const godinaStupca = (k: string) => (k === "dodatni" ? godina : godina - 1);
  return (
    <form className="obrazac" onSubmit={salji}>
      <h2>{tr("Podaci za obrazac GFI-POD")}</h2>
      <p className="mut">{tr("Naziv, adresa, matični brojevi, broj radnika i zastupnik uzimaju se iz podataka tvrtke i podataka o društvu za RGFI.")}</p>
      <div className="glavno">
        <Izbor naziv={tr("Glavna djelatnost, NKD 2025.")} vrijednost={u.nkd ?? ""} mogucnosti={sifre.nkd.map((y) => ({ id: y.id, naziv: `${y.id} ${y.naziv}` }))} promijeni={djelatnost} />
        <Izbor naziv={tr("Grad ili općina")} vrijednost={String(u.grad ?? "")} mogucnosti={sifre.gradovi} promijeni={(v) => m({ grad: Number(v) })} />
        <Izbor naziv={tr("Položaj u grupi")} vrijednost={u.autonomnost ?? ""} mogucnosti={uMogucnosti(AUTONOMNOST)} promijeni={(v) => m({ autonomnost: v as UnosPod["autonomnost"] })} />
        {imaMaticu(u) && <Polje naziv={tr("Matični broj nadređenog društva")} value={u.matica ?? ""} maxLength={30} onChange={(e) => m({ matica: e.target.value })} />}
        {maticaIzvana(u) && <Izbor naziv={tr("Zemlja nadređenog društva")} vrijednost={String(u.zemljaMatice ?? "")} mogucnosti={sifre.zemlje} promijeni={(v) => m({ zemljaMatice: Number(v) })} />}
        <Izbor naziv={tr("Vrsta vlasništva")} vrijednost={u.vlasnistvo ?? ""} mogucnosti={uMogucnosti(VLASNISTVO)} promijeni={(v) => m({ vlasnistvo: v as UnosPod["vlasnistvo"] })} />
        <Polje naziv={tr("Domaći kapital, %")} type="number" min={0} max={100} value={u.domaci ?? ""} onChange={(e) => m({ domaci: broj(e.target.value) })} />
        <Izbor naziv={tr("Standardi izvještavanja")} vrijednost={u.standard} mogucnosti={uMogucnosti(STANDARDI)} promijeni={(v) => m({ standard: v as UnosPod["standard"] })} />
        <Polje naziv={tr`Osnovano ${godina}., s početkom`} type="date" min={`${godina}-01-01`} max={`${godina}-12-31`} value={u.pocetak ?? ""} onChange={(e) => m({ pocetak: e.target.value, ...(e.target.value && { mjeseciPrije: 0 }) })} />
        <Polje naziv={tr`Mjeseci poslovanja ${godina - 1}.`} type="number" min={0} max={12} value={u.mjeseciPrije ?? ""} onChange={(e) => m({ mjeseciPrije: broj(e.target.value) })} />
        <Polje naziv={tr`Zaposleni prema satima rada ${godina}.`} type="number" min={0} value={u.sati ?? ""} onChange={(e) => m({ sati: broj(e.target.value) })} />
        {prije && <Polje naziv={tr`Zaposleni prema satima rada ${godina - 1}.`} type="number" min={0} value={u.satiPrije ?? ""} onChange={(e) => m({ satiPrije: broj(e.target.value) })} />}
        <Polje naziv={tr`Neplaćene osobe ${godina}.`} type="number" min={0} value={u.neplacenih ?? ""} onChange={(e) => m({ neplacenih: broj(e.target.value) })} />
        {prije && <Polje naziv={tr`Neplaćene osobe ${godina - 1}.`} type="number" min={0} value={u.neplacenihPrije ?? ""} onChange={(e) => m({ neplacenihPrije: broj(e.target.value) })} />}
        {g.revizija && <><Polje naziv={tr("OIB revizora")} value={u.oibRevizora ?? ""} maxLength={11} inputMode="numeric" onChange={(e) => m({ oibRevizora: e.target.value })} />
          <Izbor naziv={tr("Mišljenje revizora")} vrijednost={u.misljenje ?? ""} mogucnosti={uMogucnosti(MISLJENJA)} promijeni={(v) => m({ misljenje: v as UnosPod["misljenje"] })} /></>}
        <Polje naziv={tr("Web stranica")} value={u.web ?? ""} maxLength={200} onChange={(e) => m({ web: e.target.value })} />
      </div>
      <h2>{tr("Osoba za kontakt")}</h2>
      <div className="glavno">
        <Polje naziv={tr("Ime i prezime")} value={u.kontakt.osoba ?? ""} maxLength={100} onChange={(e) => m({ kontakt: { ...u.kontakt, osoba: e.target.value } })} />
        <Polje naziv={tr("Telefon")} type="tel" value={u.kontakt.telefon ?? ""} maxLength={30} placeholder={tr("Isti kao tvrtkin")} onChange={(e) => m({ kontakt: { ...u.kontakt, telefon: e.target.value } })} />
        <Polje naziv={tr("E-adresa")} type="email" value={u.kontakt.email ?? ""} maxLength={100} placeholder={tr("Ista kao tvrtkina")} onChange={(e) => m({ kontakt: { ...u.kontakt, email: e.target.value } })} />
        <Polje naziv={tr("Vanjsko računovodstvo")} value={u.servis.naziv ?? ""} maxLength={200} onChange={(e) => m({ servis: { ...u.servis, naziv: e.target.value } })} />
        <Polje naziv={tr("Matični broj vanjskog računovodstva")} value={u.servis.mb ?? ""} maxLength={20} inputMode="numeric" onChange={(e) => m({ servis: { ...u.servis, mb: e.target.value } })} />
      </div>
      <h2>{tr("Dodatni podaci za statistiku")}</h2>
      <p className="mut">{tr("Upisano je ono što Aldo može pročitati iz konta i dugotrajne imovine. Provjerite i dopunite ostalo, a prazno polje znači nulu.")}</p>
      {DODATNI.map((d) => { const redci = d.redci.filter(([a]) => uGrupi || !DODATNI_GRUPE.includes(a)); return (
        <div key={d.naslov}><h3>{tr(d.naslov)}</h3><table className="stack dodatni">
          <thead><tr><th>{tr("Podatak")}</th>{stupci.map((k) => <th key={k} className="n">{godinaStupca(k)}.</th>)}</tr></thead>
          <tbody>{redci.map(([a, naziv]) => <tr key={a}><td><span className="mut">{a}</span> {tr(naziv)}</td>{stupci.map((k) => {
            const t = iznosi[k][a] ?? "", c = knjige[k][a];
            return <td key={k} data-l={`${godinaStupca(k)}.`} className="n"><input className="desno" inputMode="decimal" aria-label={`${tr(naziv)}, ${godinaStupca(k)}.`} aria-invalid={procitaj(t, 2, true) === null && !!t.trim()} value={t} onChange={(e) => iznos(k, a, e.target.value)} />
              {!!c && procitaj(t, 2, true) !== c && <button type="button" className="lnk" onClick={() => iznos(k, a, ispisi(c))}>{tr`U knjigama ${ispisi(c)}`}</button>}</td>;
          })}</tr>)}</tbody>
        </table></div>); })}
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={odustani} /></div>
    </form>
  );
}
