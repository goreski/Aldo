import { beforeEach, expect, test } from "vitest";
import { type Knjige, type NovaTemeljnica, type Pravilo } from "../src/knjige.ts";
import { Odbijeno, type Ured } from "../src/ured.ts";
import { pripremiZakljucna } from "../src/zakljucak.ts";

export function pravilaKnjiga(noviUred: () => Ured): void {
  let ured: Ured, k: Knjige, osoba: string, agent: string, stranac: string, tvrtka: string, partner: string;

  beforeEach(async () => {
    ured = noviUred();
    [osoba, agent, stranac] = [
      await ured.dodajKorisnika("Računovođa", "osoba"), await ured.dodajKorisnika("Agent", "agent"), await ured.dodajKorisnika("Stranac", "osoba")];
    tvrtka = await ured.dodajTvrtku({ naziv: "Primjer studio d.o.o." });
    await ured.dajPristup(osoba, tvrtka);
    await ured.dajPristup(agent, tvrtka);
    k = await ured.knjige(osoba, tvrtka);
    for (const [broj, naziv] of [["1000", "Račun"], ["1201", "Kupci"], ["4100", "Internet"], ["7518", "Usluge"], ["240012", "PDV"], ["9500", "Dobit"], ["9600", "Gubitak"]] as const)
      await k.dodajKonto({ broj, naziv });
    partner = await k.dodajPartnera({ naziv: "Kupac" });
  });

  const t = (x: Partial<NovaTemeljnica> = {}): NovaTemeljnica => ({
    datum: "2026-12-10", opis: "Račun 42-1-1", isprava: "42-1-1", predlozioId: agent, odobrioId: osoba,
    stavke: [{ konto: "1201", duguje: 112500, partnerId: partner, veza: "42-1-1" }, { konto: "7518", potrazuje: 90000 }, { konto: "240012", potrazuje: 22500 }],
    ...x,
  });
  const knjizi = (x?: Partial<NovaTemeljnica>) => k.proknjizi(t(x));
  const uplata = (c: number, datum = "2026-12-14"): Partial<NovaTemeljnica> => ({
    datum, opis: "Uplata", isprava: "Izvod 231",
    stavke: [{ konto: "1000", duguje: c }, { konto: "1201", potrazuje: c, partnerId: partner, veza: "42-1-1" }],
  });
  const par = (d: number, p: number) => [{ konto: "1000", duguje: d }, { konto: "7518", potrazuje: p }];
  const prosinac = { od: "2026-12-01", do: "2026-12-31" }, sijecanj = { od: "2027-01-01", do: "2027-01-31" };
  const krsi = (p: Promise<unknown>, code: Pravilo) => expect(p).rejects.toMatchObject({ code });

  test("brojevi teku bez rupa, i nakon odbijenog knjiženja, a nova godina kreće od 1", async () => {
    expect((await knjizi()).broj).toBe(1);
    await krsi(knjizi({ stavke: par(1, 2) }), "KN004");
    expect((await knjizi()).broj).toBe(2);
    expect(await knjizi({ datum: "2027-01-02" })).toMatchObject({ godina: 2027, broj: 1 });
    expect((await knjizi()).broj).toBe(3);
  });

  test("odbija neispravnu temeljnicu i ne ostavlja trag", async () => {
    for (const stavke of [[], par(-1, -1), par(0, 0), par(0.5, 0.5), [{ konto: "1000", duguje: 1, potrazuje: 1 }, { konto: "7518", potrazuje: 0 }]])
      await krsi(knjizi({ stavke }), "KN004");
    for (const datum of ["2026-02-30", "10.12.2026.", ""]) await krsi(knjizi({ datum }), "KN004");
    await krsi(knjizi({ opis: " " }), "KN004");
    await krsi(knjizi({ stavke: [{ konto: "9999", duguje: 1 }, { konto: "7518", potrazuje: 1 }] }), "KN007");
    expect(await k.dnevnik({ od: "0000-01-01", do: "9999-12-31" })).toEqual([]);
    expect(await k.provjeri()).toEqual([]);
  });

  test("datum dokumenta stoji uz datum knjiženja, a razdoblje određuje datum knjiženja", async () => {
    const dokumenta = async (id: string) => (await k.temeljnica(id))!.datumDokumenta;
    await k.zakljuci("2026-11-30", osoba);
    const a = await knjizi({ datumDokumenta: "2026-10-05" });
    expect(await k.temeljnica(a.id)).toMatchObject({ datum: "2026-12-10", datumDokumenta: "2026-10-05" });
    expect((await k.temeljnice({ od: "2026-10-01", do: "2026-10-31" }, { preskoci: 0, koliko: 5 })).brojTemeljnica).toBe(0);
    const s = await k.storniraj({ temeljnicaId: a.id, datum: "2026-12-20", razlog: "Dvostruko", odobrioId: osoba });
    expect(await k.temeljnica(s.id)).toMatchObject({ datum: "2026-12-20", datumDokumenta: "2026-10-05" });
    expect(await dokumenta((await knjizi()).id)).toBe("2026-12-10");
    expect(await dokumenta((await knjizi({ uvoz: { program: "iPOS" } })).id)).toBeNull();
    await krsi(knjizi({ datumDokumenta: "2026-02-30" }), "KN004");
  });

  test("popis temeljnica ide od najnovije i zna što je stornirano", async () => {
    const a = await knjizi(), b = await knjizi(uplata(500));
    await k.storniraj({ temeljnicaId: a.id, datum: "2026-12-20", razlog: "Dvostruko", odobrioId: osoba });
    const s = await k.temeljnice(prosinac, { preskoci: 0, koliko: 2 });
    expect(s.brojTemeljnica).toBe(3);
    expect(s.temeljnice).toMatchObject([{ broj: 3, storno: true, storniranaS: null }, { broj: 2, id: b.id, storniranaS: null }]);
    expect((await k.temeljnice(prosinac, { preskoci: 2, koliko: 2 })).temeljnice).toMatchObject([{ id: a.id, storno: false, storniranaS: "3/2026" }]);
    const uzlazno = async (preskoci: number) => (await k.temeljnice(prosinac, { preskoci, koliko: 2, redoslijed: "uzlazno" })).temeljnice.map((t) => t.broj);
    expect([await uzlazno(0), await uzlazno(2)]).toEqual([[1, 2], [3]]);
    expect(await k.stanje()).toEqual({ preneseno: false, prviDatum: "2026-12-10", zakljucenoDo: null, potrosnja: false });
  });

  test("konta se dodaju sva ili nijedno, a isti broj ne može dvaput", async () => {
    const prije = await k.konta();
    await krsi(k.dodajKonta([{ broj: "2200", naziv: "Dobavljači" }, { broj: "1000", naziv: "Opet" }]), "KN008");
    expect(await k.konta()).toEqual(prije);
  });

  test("otvorena stavka pamti datum računa i dospijeće", async () => {
    const [prva, ...ostale] = t().stavke;
    const datumi = { datumRacuna: "2026-12-10", dospijece: "2026-12-25" };
    const { id } = await knjizi({ stavke: [{ ...prva!, ...datumi }, ...ostale] });
    await knjizi(uplata(12500));
    expect(await k.otvoreneStavke("2026-12-31")).toMatchObject([{ ...datumi, saldo: 100000 }]);
    await krsi(knjizi({ stavke: [{ ...prva!, dospijece: "25.12.2026." }, ...ostale] }), "KN004");
    await k.storniraj({ temeljnicaId: id, datum: "2026-12-31", razlog: "Greška", odobrioId: osoba });
  });

  test("bez prava knjiženja knjige se mogu samo gledati", async () => {
    await expect(ured.knjige(stranac, tvrtka)).rejects.toThrow(Odbijeno);
    await ured.dajPristup(stranac, tvrtka, "cita");
    await ured.knjige(stranac, tvrtka);
    await expect(ured.knjige(stranac, tvrtka, "knjizi")).rejects.toThrow(Odbijeno);
  });

  test("odbacuje se samo tvrtka u kojoj je sve iz uvoza", async () => {
    await knjizi({ uvoz: { program: "stari" } });
    const druga = await ured.dodajTvrtku({ naziv: "Primjer studio d.o.o." });
    await ured.odbaciUvoz(druga);
    expect((await ured.sveTvrtke()).map((x) => x.id)).toEqual([tvrtka]);
    await knjizi();
    await krsi(ured.odbaciUvoz(tvrtka), "KN003");
    await ured.dodajTvrtku({ naziv: "Treća" });
    expect((await k.temeljnice(prosinac, { preskoci: 0, koliko: 9 })).brojTemeljnica).toBe(2);
  });

  test("agent može predložiti, ali ne i odobriti ni zaključiti", async () => {
    await krsi(knjizi({ odobrioId: agent }), "KN002");
    await krsi(knjizi({ odobrioId: stranac }), "KN002");
    await krsi(k.zakljuci("2026-12-31", agent), "KN002");
    await knjizi();
    expect((await k.dnevnik(prosinac))[0]).toMatchObject({ predlozio: "Agent", odobrio: "Računovođa" });
  });

  test("storno poništava saldo i može se napraviti samo jednom", async () => {
    const p = await knjizi();
    const s = (temeljnicaId = p.id) => k.storniraj({ temeljnicaId, datum: "2026-12-20", razlog: "krivi kupac", odobrioId: osoba });
    const st = await s();
    expect(st.broj).toBe(2);
    for (const r of await k.brutoBilanca(prosinac)) expect([r.duguje, r.potrazuje, r.saldo]).toEqual([0, 0, 0]);
    expect(await k.otvoreneStavke("2026-12-31")).toEqual([]);
    await krsi(s(), "KN005");
    await krsi(s(st.id), "KN005");
  });

  test("ispravak iznosa mijenja istu temeljnicu, a staro ostaje zapisano", async () => {
    const p = await knjizi(), iznosi = (a: number, b: number, c: number) => [{ duguje: a, potrazuje: 0 }, { duguje: 0, potrazuje: b }, { duguje: 0, potrazuje: c }];
    const ispravi = (i: { duguje: number; potrazuje: number }[], x: object = {}) => k.ispraviIznose({ temeljnicaId: p.id, verzija: 0, razlog: "Krivi iznos", ispravioId: osoba, iznosi: i, ...x });
    await krsi(ispravi(iznosi(125000, 90000, 25000)), "KN004");
    await krsi(ispravi(iznosi(112500, 90000, 22500)), "KN004");
    await krsi(ispravi(iznosi(-125000, -100000, -25000)), "KN004");
    await krsi(ispravi(iznosi(125000, 100000, 25000), { ispravioId: agent }), "KN002");
    expect((await k.temeljnica(p.id))!.ispravci).toEqual([]);

    expect(await ispravi(iznosi(122500, 100000, 22500))).toEqual(p);
    const t = (await k.temeljnica(p.id))!;
    expect(t.stavke.map((s) => s.duguje - s.potrazuje)).toEqual([122500, -100000, -22500]);
    expect(t.ispravci).toMatchObject([{ ispravio: "Računovođa", razlog: "Krivi iznos", stavke: [{ konto: "1201", prijeDuguje: 112500, duguje: 122500 }, { konto: "7518", prijePotrazuje: 90000, potrazuje: 100000 }] }]);
    expect((await k.temeljnice(prosinac, { preskoci: 0, koliko: 5 })).temeljnice).toHaveLength(1);
    expect(await k.otvoreneStavke("2026-12-31")).toMatchObject([{ saldo: 122500 }]);
    await krsi(ispravi(iznosi(1, 1, 0)), "KN004");
    await krsi(ispravi(iznosi(112500, 90000, 22500)), "KN009");
    await ispravi(iznosi(112500, 90000, 22500), { verzija: 1 });
    expect((await k.temeljnica(p.id))!.ispravci).toHaveLength(2);

    await k.storniraj({ temeljnicaId: p.id, datum: "2026-12-20", razlog: "x", odobrioId: osoba });
    for (const r of await k.brutoBilanca(prosinac)) expect(r.saldo).toBe(0);
    await krsi(ispravi(iznosi(122500, 100000, 22500), { verzija: 2 }), "KN005");
    const druga = await knjizi();
    await k.zakljuci("2026-12-31", osoba);
    await krsi(ispravi(iznosi(122500, 100000, 22500), { temeljnicaId: druga.id }), "KN001");
    expect(await k.provjeri()).toEqual([]);
  });

  test("zaključeno razdoblje ne prima knjiženja, a ispravak ide u otvoreno", async () => {
    const p = await knjizi();
    await k.zakljuci("2026-12-31", osoba);
    await krsi(knjizi(), "KN001");
    await krsi(k.zakljuci("2026-11-30", osoba), "KN001");
    expect(await k.storniraj({ temeljnicaId: p.id, datum: "2027-01-05", razlog: "ispravak", odobrioId: osoba })).toMatchObject({ godina: 2027, broj: 1 });
  });

  test("djelomična uplata ostavlja razliku otvorenom", async () => {
    await knjizi();
    await knjizi(uplata(100000));
    expect(await k.otvoreneStavke("2026-12-31")).toMatchObject([{ partner: "Kupac", veza: "42-1-1", saldo: 12500 }]);
    await knjizi(uplata(12500));
    expect(await k.otvoreneStavke("2026-12-31")).toEqual([]);
  });

  test("knjige teku preko kraja godine bez otvaranja nove i bez prijenosa stanja", async () => {
    await knjizi();
    await k.zakljuci("2026-12-31", osoba);
    await knjizi(uplata(100000, "2027-01-08"));
    const b = await k.brutoBilanca(sijecanj);
    expect(b.map((r) => r.konto)).toEqual(["1000", "1201", "240012", "7518"]);
    expect(b[1]).toMatchObject({ pocetni: 112500, duguje: 0, potrazuje: 100000, saldo: 12500 });
    expect(b[2]).toMatchObject({ pocetni: -22500, duguje: 0, potrazuje: 0, saldo: -22500 });
    expect(b.reduce((a, r) => a + r.pocetni, 0)).toBe(0);
    expect(b.reduce((a, r) => a + r.saldo, 0)).toBe(0);
    expect(await k.kartica(sijecanj, "1201")).toMatchObject({ pocetni: 112500, redovi: [{ saldo: 12500 }] });
    expect(await k.kartica({ od: "2026-01-01", do: "2027-12-31" }, "1201"))
      .toMatchObject({ pocetni: 0, redovi: [{ datum: "2026-12-10" }, { datum: "2027-01-08", saldo: 12500 }] });
    expect(await k.otvoreneStavke("2027-01-31")).toMatchObject([{ saldo: 12500 }]);
  });

  test("glavna knjiga: kartice svih konta slažu se s bruto bilancom, a velika se čita dio po dio", async () => {
    await knjizi();
    await knjizi(uplata(100000, "2027-01-08"));
    const sve = { koliko: 1000 }, g = await k.glavnaKnjiga(sijecanj, sve);
    expect(g.sljedeci).toBeNull();
    expect(g.konta.map(({ redovi: _, ...x }) => x)).toEqual(await k.brutoBilanca(sijecanj));
    for (const x of g.konta) expect(x.redovi.at(-1)?.saldo ?? x.pocetni).toBe(x.saldo);
    const kupci = g.konta.find((x) => x.konto === "1201")!;
    expect(kupci).toMatchObject({ pocetni: 112500, potrazuje: 100000, saldo: 12500, redovi: [{ datum: "2027-01-08", isprava: "Izvod 231", saldo: 12500 }] });
    expect(g.konta.find((x) => x.konto === "7518")).toMatchObject({ saldo: -90000, redovi: [] });
    expect((await k.glavnaKnjiga(sijecanj, { ...sve, konto: "1" })).konta.map((x) => x.konto)).toEqual(["1000", "1201"]);

    const prvi = await k.glavnaKnjiga(sijecanj, { koliko: 1 });
    expect([prvi.konta.map((x) => x.konto), prvi.sljedeci]).toEqual([["1000"], "1201"]);
    expect((await k.glavnaKnjiga(sijecanj, { ...sve, odKonta: "1201" })).konta).toEqual(g.konta.slice(1));

    expect(await k.temeljnica(kupci.redovi[0]!.temeljnicaId)).toMatchObject({ broj: 1, godina: 2027, isprava: "Izvod 231", storno: false, stavke: [{ konto: "1000" }, { konto: "1201" }] });
    expect(await k.temeljnica("nema")).toBeNull();

    const godina = { od: "2026-12-01", do: "2027-01-31" }, dio = { preskoci: 0, koliko: 10 }, sveT = await k.temeljnice(godina, dio);
    expect(sveT.duguje).toBe(sveT.potrazuje);
    expect(await k.temeljnice(godina, { ...dio, konto: "1000" })).toMatchObject({ brojTemeljnica: 1, duguje: 100000, potrazuje: 0, temeljnice: [{ isprava: "Izvod 231" }] });
    expect(await k.temeljnice(godina, { ...dio, konto: "9" })).toEqual({ brojTemeljnica: 0, duguje: 0, potrazuje: 0, temeljnice: [] });
  });

  test("zaključna knjiženja svode prihode i rashode na nulu, uz dobit ili gubitak", async () => {
    const pravila = { naDan: "2026-12-31", konta: ["4", "7"], dobit: "9500", gubitak: "9600" };
    expect(await pripremiZakljucna(k, pravila)).toBeNull();
    await knjizi();
    await knjizi({ stavke: [{ konto: "4100", duguje: 30000 }, { konto: "1000", potrazuje: 30000 }] });
    const z = (await pripremiZakljucna(k, pravila))!;
    expect((await k.brutoBilanca(prosinac)).find((r) => r.konto === "9500")).toBeUndefined();
    await k.proknjizi({ ...z, predlozioId: agent, odobrioId: osoba });
    const s = Object.fromEntries((await k.brutoBilanca(sijecanj)).map((r) => [r.konto, r.pocetni]));
    expect(s).toEqual({ "1000": -30000, "1201": 112500, "240012": -22500, "9500": -60000 });
    expect(await pripremiZakljucna(k, pravila)).toBeNull();
    await knjizi({ datum: "2027-03-01", stavke: [{ konto: "4100", duguje: 500 }, { konto: "1000", potrazuje: 500 }] });
    expect((await pripremiZakljucna(k, { ...pravila, naDan: "2027-12-31" }))!.stavke).toMatchObject([{ konto: "4100", potrazuje: 500 }, { konto: "9600", duguje: 500 }]);
  });

  test("uvezeno knjiženje čuva izvorni broj i smije imati negativan iznos", async () => {
    expect((await knjizi({ stavke: par(-500, -500), vrstaIsprave: "TEM", uvoz: { program: "iPOS", broj: "17" } })).broj).toBe(1);
    await krsi(knjizi({ stavke: par(-5, 5), uvoz: { program: "iPOS" } }), "KN004");
  });

  test("bez pristupa nema knjiga, a tvrtke su odvojene", async () => {
    await knjizi();
    const druga = await ured.dodajTvrtku({ naziv: "Primjer studio d.o.o." });
    await expect(ured.knjige(stranac, tvrtka)).rejects.toThrow("Nemate pristup");
    await ured.dajPristup(stranac, druga);
    expect(await (await ured.knjige(stranac, druga)).dnevnik(prosinac)).toEqual([]);
    expect((await ured.tvrtke(stranac)).map((x) => x.id)).toEqual([druga]);
    await ured.oduzmiPristup(osoba, tvrtka);
    await expect(ured.knjige(osoba, tvrtka)).rejects.toThrow("Nemate pristup");
  });
}
