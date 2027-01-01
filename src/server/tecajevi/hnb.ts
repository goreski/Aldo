import { omjer } from "../../iznos.ts";
import { type IzvorTecaja, mreza } from "./izvor.ts";

interface Zapis { datum_primjene?: string; valuta?: string; jedinica?: number | string; srednji_tecaj?: string }

const milijuntinke = (t: string | undefined): number | null => {
  const m = /^(\d{1,7}),(\d{1,6})$/.exec(t ?? "");
  return m ? Number(m[1]) * 1_000_000 + Number(m[2]!.padEnd(6, "0")) : null;
};
async function srednji(lista: string, valuta: string, dan: string): Promise<{ tecaj: number; jedinica: number } | null> {
  const o = await mreza.dohvati(`https://api.hnb.hr/${lista}?valuta=${valuta}&datum-primjene=${dan}`);
  if (!o.ok) throw new Error(`HNB: ${o.status}`);
  const z = ((await o.json()) as Zapis[]).find((x) => x.valuta === valuta && x.datum_primjene === dan), tecaj = milijuntinke(z?.srednji_tecaj);
  return tecaj ? { tecaj, jedinica: Number(z!.jedinica ?? 1) || 1 } : null;
}
const danPrije = (dan: string) => new Date(Date.parse(dan) - 86_400_000).toISOString().slice(0, 10);

export const hnb: IzvorTecaja = {
  naziv: "Hrvatska narodna banka",
  async dohvati(valuta, dan) {
    for (let d = dan, i = 0; i < 6; i++, d = danPrije(d)) {
      if (d >= "2023-01-01") { const x = await srednji("tecajn-eur/v3", valuta, d); if (x) return x.tecaj; continue; }
      const [x, euro] = await Promise.all([srednji("tecajn/v2", valuta, d), srednji("tecajn/v2", "EUR", d)]);
      if (x && euro) return omjer(euro.tecaj * x.jedinica, 1_000_000, x.tecaj * euro.jedinica);
    }
    return null;
  },
};
