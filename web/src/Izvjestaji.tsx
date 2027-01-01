import { Fragment, useState } from "react";
import { ispisi, procitaj } from "../../src/iznos.ts";
import type { Partner } from "../../src/knjige.ts";
import { type GodisnjiIzvjestaji, POZICIJE, type PozicijaKonta } from "../../src/izvjestaji.ts";
import { NOVI_PD, type PrijavaPd, redomPd, type RucniPd, rucniPd, type UnosPd, ZADNJA_PD } from "../../src/pd.ts";
import { posalji, upit, usePodaci, useSlanje } from "./api.ts";
import { Greska, Iznos, Polje, Radnja, Ucitano } from "./dijelovi.tsx";
import { type Kontekst, uIzbor } from "./Financijsko.tsx";
import { Ispis } from "./Ispis.tsx";
import { ponudiKonta, Upis } from "./Upis.tsx";
import { Izbor } from "./Izbor.tsx";
import { tr, trPoruka } from "./jezik.ts";
import { IzKataloga } from "./Sifre.tsx";
import { datum } from "./oblik.ts";
import { usePamti } from "./povratak.ts";

interface X { x: Kontekst }
const uCente = (t: string) => (t.trim() ? procitaj(t) : 0);

function Godine({ x, godina, odaberi }: X & { godina: number; odaberi: (g: number) => void }) {
  const ova = new Date().getFullYear(), prva = Math.min(ova - 1, Number(x.stanje.prviDatum?.slice(0, 4) ?? ova));
  return <div className="raz bez-ispisa"><div className="seg">{Array.from({ length: ova - prva + 1 }, (_, i) => ova - i).slice(0, 6).map((g) => <button key={g} type="button" aria-pressed={g === godina} onClick={() => odaberi(g)}>{g}</button>)}</div></div>;
}
const Upozorenja = ({ u }: { u: string[] }) => (u.length ? <ul className="pitanje upozorenja">{u.map((t) => <li key={t}>{trPoruka(t)}</li>)}</ul> : null);

export function GodisnjiIzvjestaj({ x, vrsta }: X & { vrsta: "bilanca" | "rdg" }) {
  const [godina, odaberi] = usePamti("godina", new Date().getFullYear()), [sve, prikazi] = usePamti("sve", false), [otvorena, otvori] = usePamti<string | null>("otvorena", null), [mijenja, uredi] = useState(false);
  const p = usePodaci<GodisnjiIzvjestaji>(`${x.api}/izvjestaji/${godina}`), put = (v: string) => `${x.api}/izvjestaji/${godina}/obrazac${upit({ vrsta: v })}`, smije = x.tvrtka.razina === "knjizi";
  const obrasci = [{ naziv: tr("Bilanca"), put: put("bilanca") }, { naziv: tr("Račun dobiti i gubitka"), put: put("rdg") }];
  return (
    <>
      <div className="bar"><h1>{vrsta === "bilanca" ? tr("Bilanca") : tr("Račun dobiti i gubitka")}</h1><div className="act bez-ispisa">{smije && <Radnja ikona="postavke" naziv={tr("Raspored konta")} aria-expanded={mijenja} onClick={() => uredi(!mijenja)} />}<Ispis key={vrsta} x={x} obrasci={vrsta === "bilanca" ? obrasci : obrasci.reverse()} /></div></div>
      <Godine x={x} godina={godina} odaberi={odaberi} />
      <Ucitano p={p}>{(g) => {
        const redovi = POZICIJE.filter((z) => (vrsta === "bilanca" ? z.dio !== "rdg" : z.dio === "rdg")).filter((z) => sve || (z.oznaka && (g.tekuca[z.id] || g.prethodna[z.id])));
        return (
          <>
            <Upozorenja u={g.upozorenja} />
            {g.nerasporedeno.length > 0 && <ul className="redovi razmak">{g.nerasporedeno.map((k) => <li key={k.konto}><span>{k.konto} {k.naziv}</span><span>{ispisi(k.saldo)}</span></li>)}</ul>}
            {mijenja && <RasporedKonta x={x} gotovo={() => { uredi(false); p.osvjezi(); }} zatvori={() => uredi(false)} />}
            {!redovi.length ? <p className="mut">{tr("U ovoj godini nema knjiženja.")}</p> : (
              <table className="stack pozicije">
                <thead><tr><th>{tr("Oznaka")}</th><th>{tr("Pozicija")}</th><th className="n">{tr("Prethodna godina")}</th><th className="n">{tr("Tekuća godina")}</th></tr></thead>
                <tbody>{redovi.map((z, i) => {
                  const konta = g.konta.filter((k) => k.pozicija === z.id);
                  return (
                    <Fragment key={z.id}>
                      {vrsta === "bilanca" && z.dio !== redovi[i - 1]?.dio && <tr className="zb"><td /><td colSpan={3}><strong>{z.dio === "aktiva" ? tr("Aktiva") : tr("Pasiva")}</strong></td></tr>}
                      <tr className={z.razina < 2 ? "zb" : undefined}><td data-l={tr("Oznaka")}>{z.oznaka}</td><td data-l={tr("Pozicija")}>{konta.length ? <button type="button" className="lnk" aria-expanded={otvorena === z.id} onClick={() => otvori(otvorena === z.id ? null : z.id)}>{z.naziv}</button> : z.naziv}</td>
                        <Iznos oznaka={tr("Prethodna")} c={g.prethodna[z.id] ?? 0} nula={z.razina < 2} /><Iznos oznaka={tr("Tekuća")} c={g.tekuca[z.id] ?? 0} nula={z.razina < 2} /></tr>
                      {otvorena === z.id && konta.map((k) => <tr key={k.konto} className="mut"><td /><td data-l={tr("Konto")}><a href={`#/t/${x.tvrtka.id}/kartica/${k.konto}`}>{k.konto} {k.naziv}</a></td><td /><Iznos oznaka={tr("Iznos")} c={k.iznos} /></tr>)}
                    </Fragment>);
                })}</tbody>
              </table>)}
            <p className="bez-ispisa"><button type="button" className="lnk" onClick={() => prikazi(!sve)}>{sve ? tr("Sakrij prazne pozicije") : tr("Prikaži sve pozicije")}</button></p>
            <p className="mut razmak-gore">{tr`Stanje na dan ${datum(g.naDan)} prema glavnoj knjizi. Godišnje izvještaje predajete Fini kroz njezinu aplikaciju.`}</p>
          </>);
      }}</Ucitano>
    </>
  );
}

const MOGUCE = POZICIJE.filter((p) => !p.zbroj).map((p) => ({ id: p.id, naziv: p.naziv, opis: `${{ aktiva: "Aktiva", pasiva: "Pasiva", rdg: "RDG" }[p.dio]} ${p.id.split(":")[1]}` }));

function RasporedKonta({ x, gotovo, zatvori }: X & { gotovo: () => void; zatvori: () => void }) {
  const p = usePodaci<PozicijaKonta[]>(`${x.api}/izvjestaji/raspored/konta`);
  return <Ucitano p={p}>{(r) => <UnosRasporeda x={x} pocetno={r} gotovo={gotovo} zatvori={zatvori} />}</Ucitano>;
}
function UnosRasporeda({ x, pocetno, gotovo, zatvori }: X & { pocetno: PozicijaKonta[]; gotovo: () => void; zatvori: () => void }) {
  const [redovi, postavi] = useState<PozicijaKonta[]>(pocetno.length ? pocetno : [{ konto: "", pozicija: "" }]), s = useSlanje();
  const promijeni = (i: number, d: Partial<PozicijaKonta>) => postavi(redovi.map((r, j) => (j === i ? { ...r, ...d } : r)));
  return (
    <form className="obrazac" onSubmit={(e) => { e.preventDefault(); s.salji(async () => { await posalji(`${x.api}/izvjestaji/raspored/konta`, { raspored: redovi.filter((r) => r.konto && r.pozicija) }); gotovo(); }); }}>
      <p className="mut">{tr("Konta se raspoređuju prema računskom planu za poduzetnike. Ovdje upišite samo ono što je kod ovog klijenta drukčije. Vrijedi najdulji početak konta.")}</p>
      {redovi.map((r, i) => (
        <fieldset key={i} className="stavka"><legend className="skriveno">{tr`${i + 1}. redak`}</legend>
          <div className="glavno"><Upis naziv={tr("Konto počinje s")} ponuda={ponudiKonta(x.konta)} value={r.konto} inputMode="numeric" pattern="\d{1,8}" maxLength={8} onChange={(e) => promijeni(i, { konto: e.target.value })} /><Izbor naziv={tr("Pozicija")} mogucnosti={MOGUCE} vrijednost={r.pozicija} promijeni={(pozicija) => promijeni(i, { pozicija })} /></div>
          <div className="sitno"><Izbor naziv={tr("Kad je saldo na suprotnoj strani")} mogucnosti={[{ id: "", naziv: tr("Ista pozicija") }, ...MOGUCE]} vrijednost={r.suprotno ?? ""} promijeni={(v) => promijeni(i, { suprotno: v || undefined })} /><Radnja ikona="prekini" naziv={tr("Ukloni redak")} className="dolje krajnji" onClick={() => postavi(redovi.filter((_, j) => j !== i))} /></div>
        </fieldset>))}
      <div><Radnja ikona="nova" className="blago" naziv={tr("Dodaj redak")} onClick={() => postavi([...redovi, { konto: "", pozicija: "" }])} /></div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
    </form>
  );
}

const NAZIVI_PD: Record<string, string> = {
  1: tr("Ukupni prihodi"), 2: tr("Ukupni rashodi"), 3: tr("Dobit"), 4: tr("Gubitak"), 5: tr("Nepriznata amortizacija"), 6: tr("50 % troškova reprezentacije"), 7: tr("Nepriznati troškovi osobnog prijevoza"), 8: tr("Manjkovi iznad dopuštene visine"), 9: tr("Rashodi iz nadzora, prisilne naplate i zatezne kamate povezanih osoba"),
  10: tr("Dobit kontroliranog inozemnog društva"), 11: tr("Kazne za prekršaje i prijestupe"), 12: tr("Prekoračeni troškovi zaduživanja"), 13: tr("Povlastice i drugi oblici imovinskih koristi"), 14: tr("Darovanja iznad propisanih svota"), 15: tr("Kamate na zajmove članova društva"), 16: tr("Kamate između povezanih osoba"),
  17: tr("Rashodi od nerealiziranih gubitaka"), 18: tr("Amortizacija iznad propisanih stopa"), 19: tr("Promjena metode utvrđivanja osnovice, povećanje"), 20: tr("Vrijednosno usklađenje i otpis potraživanja"), 21: tr("Vrijednosno usklađenje zaliha"), 22: tr("Vrijednosno usklađenje financijske imovine"), 23: tr("Troškovi rezerviranja"),
  24: tr("Svi drugi nepriznati rashodi"), 25: tr("Ostala povećanja dobiti"), 26: tr("Ukupna povećanja"), 27: tr("Prihodi od dividendi i udjela u dobiti"), 28: tr("Potpore u posebnim okolnostima"), 29: tr("Naplaćena otpisana potraživanja"), 30: tr("Nerealizirani dobici i rashodi ranijih razdoblja"), 31: tr("Ostala smanjenja dobiti"),
  32: tr("Promjena metode utvrđivanja osnovice, smanjenje"), 33: tr("Amortizacija koja ranije nije bila priznata"), "33.a": tr("Sponzorstva za općekorisne svrhe"), 34: tr("Državne potpore"), "34.1": tr("Potpora za obrazovanje i izobrazbu"), "34.2": tr("Potpora za istraživačko-razvojne projekte"), 35: tr("Ukupna smanjenja"), 36: tr("Dobit nakon povećanja i smanjenja"), 37: tr("Preneseni porezni gubitak"),
  38: tr("Porezna osnovica"), 39: tr("Dobit ili gubitak nakon povećanja i smanjenja"), 40: tr("Preneseni porezni gubitak"), 41: tr("Porezni gubitak za prijenos"), 42: tr("Porezna osnovica"), 43: tr("Porezna stopa"), 44: tr("Porezna obveza"), 45: tr("Olakšice za potpomognuta područja"), 46: tr("Olakšica za Grad Vukovar"), 47: tr("Olakšica za područje I. skupine"),
  49: tr("Olakšice prema Zakonu o poticanju ulaganja, čl. 12., 13. i 20."), "49.1": tr("Mikropoduzetnici, stopa umanjena za 50 %"), "49.2": tr("Stopa umanjena za 50 %"), "49.3": tr("Stopa umanjena za 75 %"), "49.4": tr("Stopa umanjena za 100 %"), 50: tr("Olakšice prema Zakonu o poticanju ulaganja, čl. 31."), "50.1": tr("Mikropoduzetnici, stopa umanjena za 50 %"),
  "50.2": tr("Stopa umanjena za 50 %"), "50.3": tr("Stopa umanjena za 75 %"), "50.4": tr("Stopa umanjena za 100 %"), 51: tr("Ukupno poticanje ulaganja"), 52: tr("Ukupno olakšice, oslobođenja i poticaji"), 53: tr("Porezna obveza nakon olakšica"), 54: tr("Porez plaćen u inozemstvu"), 55: tr("Porezna obveza"), 56: tr("Uplaćeni predujmovi"),
  57: tr("Razlika za uplatu"), 58: tr("Razlika za povrat"), 59: tr("Mjesečni predujam za sljedeće razdoblje"),
};
const ZBROJEVI = new Set(["3", "4", "26", "35", "38", "41", "44", "52", "55", "57", "58"]);
const NAZIVI_NOVOG_PD: Record<string, string> = { 28: tr("Umanjenja za određene prihode"), 49: tr("Olakšice prema Zakonu o poticanju ulaganja"), 50: tr("Olakšice za ulaganja u turizmu"), "50.1": tr("Stopa umanjena za 50 %"), "50.2": tr("Stopa umanjena za 75 %"), "50.3": tr("Stopa umanjena za 100 %") };
const nazivPd = (r: string, godina: number) => (godina >= NOVI_PD ? NAZIVI_NOVOG_PD[r] : undefined) ?? NAZIVI_PD[r];

export function PorezNaDobit({ x }: X) {
  const [godina, odaberi] = usePamti("godina", new Date().getFullYear()), [sve, prikazi] = usePamti("sve", false), [mijenja, uredi] = useState(false), smije = x.tvrtka.razina === "knjizi";
  const p = usePodaci<PrijavaPd>(`${x.api}/porez-na-dobit/${godina}`), put = `${x.api}/porez-na-dobit/${godina}`;
  return (
    <>
      <div className="bar"><h1>{tr("Porez na dobit")}</h1><div className="act bez-ispisa"><Ispis key={godina} x={x} obrasci={[{ naziv: tr("Obrazac PD"), put: `${put}/obrazac`, xml: smije && godina <= ZADNJA_PD ? [{ naziv: tr("XML za ePoreznu"), put: `${put}/datoteka` }] : [] }]} />{smije && <Radnja ikona="ispravi" className="go" naziv={tr("Uredi prijavu")} aria-expanded={mijenja} onClick={() => uredi(!mijenja)} />}</div></div>
      <Godine x={x} godina={godina} odaberi={(g) => { uredi(false); odaberi(g); }} />
      <Ucitano p={p}>{(d) => {
        const v = d.redci, razlika = v["57"]! - v["58"]!;
        return (
          <>
            <div className="brojke"><div><strong>{ispisi(v["38"]!)}</strong>{tr("porezna osnovica")}</div><div><strong>{ispisi(v["43"]!)} %</strong>{tr("stopa")}</div><div><strong>{ispisi(v["55"]!)}</strong>{tr("porezna obveza")}</div><div><strong>{ispisi(Math.abs(razlika))}</strong>{razlika < 0 ? tr("za povrat") : tr("za uplatu")}</div></div>
            <Upozorenja u={d.upozorenja} />
            {mijenja && <UnosPrijave key={d.godina} x={x} d={d} zatvori={() => uredi(false)} gotovo={() => { uredi(false); p.osvjezi(); }} />}
            <table className="stack pozicije"><thead><tr><th>{tr("Redak")}</th><th>{tr("Naziv")}</th><th className="n">{tr("Iznos")}</th></tr></thead>
              <tbody>{Object.keys(v).sort(redomPd).filter((r) => sve || v[r] || ["1", "2", "38", "44", "55"].includes(r)).map((r) => <tr key={r} className={ZBROJEVI.has(r) ? "zb" : undefined}><td data-l={tr("Redak")}>{r === "33.a" ? r : `${r}.`}</td><td data-l={tr("Naziv")}>{nazivPd(r, d.godina)}{!!d.izKnjiga[r as RucniPd] && <small>{tr("Iz knjiga:")} {ispisi(d.izKnjiga[r as RucniPd]!)}</small>}</td>{r === "43" ? <td className="n" data-l={tr("Iznos")}>{ispisi(v[r]!)} %</td> : <Iznos oznaka={tr("Iznos")} c={v[r]!} nula />}</tr>)}</tbody></table>
            <p className="bez-ispisa"><button type="button" className="lnk" onClick={() => prikazi(!sve)}>{sve ? tr("Sakrij prazne retke") : tr("Prikaži sve retke")}</button></p>
          </>);
      }}</Ucitano>
    </>
  );
}

function UnosPrijave({ x, d, zatvori, gotovo }: X & { d: PrijavaPd; zatvori: () => void; gotovo: () => void }) {
  const partneri = usePodaci<Partner[]>(`${x.api}/partneri`).podaci?.map((p) => ({ vrijednost: p.naziv, opis: p.oib }));
  const moguci = rucniPd(d.godina).map((r) => ({ id: r as string, naziv: `${r === "33.a" ? r : `${r}.`} ${nazivPd(r, d.godina)}` })), [povrat, uPovrat] = useState<string>(d.unos.povrat ?? "");
  const u = d.unos, c = (n: number | null | undefined) => (n ? ispisi(n) : ""), s = useSlanje();
  const [osnovno, uOsnovno] = useState({ sifra: u.sifraDjelatnosti, zaposlenih: u.brojZaposlenih === null ? "" : String(u.brojZaposlenih), opca: c(u.darovanja.opca), hrana: c(u.darovanja.hrana), priznato: u.darovanja.priznato === null ? "" : ispisi(u.darovanja.priznato) });
  const [iznosi, uIznose] = useState(() => (Object.entries(u.iznosi) as [RucniPd, number][]).map(([redak, i]) => ({ redak: redak as string, iznos: ispisi(i) })));
  const [konta, uKonta] = useState(() => u.konta.map((k) => ({ redak: k.redak as string, konto: k.konto, posto: String(k.posto) })));
  const [gubici, uGubitke] = useState(() => u.gubici.map((g) => ({ godina: String(g.godina), iznos: ispisi(g.iznos) }))), [primatelji, uPrimatelje] = useState(() => u.darovanja.primatelji.map((r) => ({ ...r, iznos: ispisi(r.iznos) })));
  const zamijeni = <T,>(r: T[], i: number, n: Partial<T>) => r.map((y, j) => (j === i ? { ...y, ...n } : y)), bez = <T,>(r: T[], i: number) => r.filter((_, j) => j !== i);
  const iznos = (t: string) => { const n = uCente(t); if (n === null) throw new Error(tr("Iznos upišite kao 1.234,56.")); return n; };
  const ukloni = (f: () => void) => <Radnja ikona="prekini" naziv={tr("Ukloni redak")} className="dolje krajnji" onClick={f} />;
  return (
    <form className="obrazac" onSubmit={(e) => { e.preventDefault(); s.salji(async () => {
      const rucno: UnosPd["iznosi"] = {};
      for (const r of iznosi) if (r.redak && r.iznos.trim()) rucno[r.redak as RucniPd] = (rucno[r.redak as RucniPd] ?? 0) + iznos(r.iznos);
      const novo: UnosPd = {
        sifraDjelatnosti: osnovno.sifra.trim(), brojZaposlenih: osnovno.zaposlenih.trim() ? Number(osnovno.zaposlenih) : null, iznosi: rucno,
        konta: konta.filter((k) => k.redak && k.konto).map((k) => ({ redak: k.redak as RucniPd, konto: k.konto, posto: Number(k.posto.replace(",", ".")) })), gubici: gubici.filter((g) => g.iznos.trim()).map((g) => ({ godina: Number(g.godina), iznos: iznos(g.iznos) })),
        darovanja: { opca: iznos(osnovno.opca), hrana: iznos(osnovno.hrana), priznato: osnovno.priznato.trim() ? iznos(osnovno.priznato) : null, primatelji: primatelji.map((r) => ({ ...r, iznos: iznos(r.iznos) })) },
      };
      if (povrat) novo.povrat = povrat as NonNullable<UnosPd["povrat"]>;
      await posalji(`${x.api}/porez-na-dobit/${d.godina}`, novo);
      gotovo();
    }); }}>
      <div className="two"><IzKataloga x={x} katalog="djelatnosti" naziv={tr("Djelatnost, NKD 2025.")} vrijednost={osnovno.sifra} promijeni={(sifra) => uOsnovno({ ...osnovno, sifra })} /><Polje naziv={tr("Broj zaposlenih prema satima rada")} value={osnovno.zaposlenih} type="number" min={0} onChange={(e) => uOsnovno({ ...osnovno, zaposlenih: e.target.value })} /></div>

      <h2>{tr("Povećanja, smanjenja i predujmovi")}</h2>
      {iznosi.map((r, i) => <fieldset key={i} className="stavka"><legend className="skriveno">{tr`${i + 1}. redak`}</legend><div className="glavno"><Izbor naziv={tr("Redak obrasca")} mogucnosti={moguci} vrijednost={r.redak} promijeni={(redak) => uIznose(zamijeni(iznosi, i, { redak }))} /></div>
        <div className="sitno"><Polje naziv={tr("Iznos")} className="desno" inputMode="decimal" value={r.iznos} aria-invalid={uCente(r.iznos) === null} onChange={(e) => uIznose(zamijeni(iznosi, i, { iznos: e.target.value }))} />{ukloni(() => uIznose(bez(iznosi, i)))}</div></fieldset>)}
      <div><Radnja ikona="nova" className="blago" naziv={tr("Dodaj iznos")} onClick={() => uIznose([...iznosi, { redak: "", iznos: "" }])} /></div>

      {d.godina >= NOVI_PD && <Izbor naziv={tr("Ako ostane razlika za povrat")} mogucnosti={[{ id: "racun", naziv: tr("Povrat na račun tvrtke") }, { id: "predujam", naziv: tr("Uračunati u sljedeće razdoblje") }]} vrijednost={povrat} promijeni={uPovrat} />}

      <h2>{tr("Iznosi iz knjiga")}</h2>
      <p className="mut">{tr("Dio prometa konta može sam ići u redak obrasca, na primjer 50 posto reprezentacije u redak 6. U redak 33.a idu samo sponzorstva za općekorisne svrhe iz članka 6. Zakona, od 2026. Nepriznata amortizacija dolazi iz popisa imovine.")}</p>
      {konta.map((r, i) => <fieldset key={i} className="stavka"><legend className="skriveno">{tr`${i + 1}. redak`}</legend><div className="glavno"><Izbor naziv={tr("Konto")} mogucnosti={uIzbor(x.konta)} vrijednost={r.konto} promijeni={(konto) => uKonta(zamijeni(konta, i, { konto }))} /><Izbor naziv={tr("Redak obrasca")} mogucnosti={moguci} vrijednost={r.redak} promijeni={(redak) => uKonta(zamijeni(konta, i, { redak }))} /></div>
        <div className="sitno"><Polje naziv={tr("Posto")} className="desno" inputMode="decimal" value={r.posto} onChange={(e) => uKonta(zamijeni(konta, i, { posto: e.target.value }))} required />{ukloni(() => uKonta(bez(konta, i)))}</div></fieldset>)}
      <div><Radnja ikona="nova" className="blago" naziv={tr("Dodaj konto")} onClick={() => uKonta([...konta, { redak: "", konto: "", posto: "100" }])} /></div>

      <h2>{tr("Neiskorišteni porezni gubici")}</h2>
      {gubici.map((r, i) => <fieldset key={i} className="stavka"><legend className="skriveno">{tr`${i + 1}. redak`}</legend><div className="sitno"><Polje naziv={tr("Godina gubitka")} type="number" min={d.godina - 5} max={d.godina - 1} value={r.godina} onChange={(e) => uGubitke(zamijeni(gubici, i, { godina: e.target.value }))} required /><Polje naziv={tr("Preostali iznos")} className="desno" inputMode="decimal" value={r.iznos} aria-invalid={uCente(r.iznos) === null} onChange={(e) => uGubitke(zamijeni(gubici, i, { iznos: e.target.value }))} />{ukloni(() => uGubitke(bez(gubici, i)))}</div></fieldset>)}
      <div><Radnja ikona="nova" className="blago" naziv={tr("Dodaj gubitak")} onClick={() => uGubitke([...gubici, { godina: String(d.godina - 1), iznos: "" }])} /></div>

      <h2>{tr("Darovanja")}</h2>
      <div className="tri"><Polje naziv={tr("Za opće korisne svrhe")} className="desno" inputMode="decimal" value={osnovno.opca} onChange={(e) => uOsnovno({ ...osnovno, opca: e.target.value })} /><Polje naziv={tr("Hrana")} className="desno" inputMode="decimal" value={osnovno.hrana} onChange={(e) => uOsnovno({ ...osnovno, hrana: e.target.value })} /><Polje naziv={tr("Porezno priznato, prazno se računa")} className="desno" inputMode="decimal" value={osnovno.priznato} onChange={(e) => uOsnovno({ ...osnovno, priznato: e.target.value })} /></div>
      <p className="mut">{tr("Darovanja iz članka 30. stavka 2. Pravilnika upisuju se po primatelju.")}</p>
      {primatelji.map((r, i) => <fieldset key={i} className="stavka"><legend className="skriveno">{tr`${i + 1}. redak`}</legend><div className="glavno"><Upis naziv={tr("Primatelj")} ponuda={partneri} odabrano={(p) => uPrimatelje(zamijeni(primatelji, i, { naziv: p.vrijednost, oib: p.opis ?? r.oib }))} value={r.naziv} maxLength={128} onChange={(e) => uPrimatelje(zamijeni(primatelji, i, { naziv: e.target.value }))} required /><Polje naziv={tr("OIB")} value={r.oib} inputMode="numeric" pattern="\d{11}" onChange={(e) => uPrimatelje(zamijeni(primatelji, i, { oib: e.target.value }))} required /></div>
        <div className="sitno"><Polje naziv={tr("Iznos")} className="desno" inputMode="decimal" value={r.iznos} onChange={(e) => uPrimatelje(zamijeni(primatelji, i, { iznos: e.target.value }))} required />{ukloni(() => uPrimatelje(bez(primatelji, i)))}</div></fieldset>)}
      <div><Radnja ikona="nova" className="blago" naziv={tr("Dodaj primatelja")} onClick={() => uPrimatelje([...primatelji, { naziv: "", oib: "", iznos: "" }])} /></div>
      <Greska>{s.greska}</Greska>
      <div className="act"><button className="go" disabled={s.zauzet}>{tr("Spremi")}</button><Radnja ikona="prekini" naziv={tr("Odustani")} onClick={zatvori} /></div>
    </form>
  );
}
