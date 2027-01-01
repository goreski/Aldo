import { Prekrsaj } from "../knjige.ts";
import type { Korisnik, Ured } from "../ured.ts";

export async function uskladiKlijenta(ured: Ured, korisnik: Korisnik, tvrtkaId: string, p: { naziv: string; oib: string }): Promise<void> {
  const t = (await ured.tvrtke(korisnik.id)).find((x) => x.id === tvrtkaId)!;
  if (t.naziv === p.naziv && t.oib === p.oib) return;
  await ured.izmijeniTvrtku(tvrtkaId, p).catch((e) => {
    if (!(e instanceof Prekrsaj) || e.code !== "KN008") throw e;
    return ured.izmijeniTvrtku(tvrtkaId, { naziv: p.naziv, oib: t.oib ?? undefined });
  });
}
