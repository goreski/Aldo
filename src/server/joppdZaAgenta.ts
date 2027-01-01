import { type Joppd, type Podnositelj, upozorenjaJoppd } from "../joppd.ts";
import { stranicaA } from "../obrasci/joppd.ts";
import { type Korisnik, Odbijeno } from "../ured.ts";

export function provjeriOsobne(k: Korisnik): void {
  if (k.vrsta === "agent" && !k.osobni) throw new Odbijeno("JOPPD sadrži OIB-e, imena i plaće, a pristup osobnim podacima nije vam uključen. Uključuje ga administrator u Aldu, na ekranu Povezivanje: za vanjskog agenta kod njegove veze, a za razgovor u Aldu u postavkama razgovora. Dotad osobi dajte poveznicu iz alata joppd_popis");
}

export const NAJVISE_REDAKA = 100;
export const joppdZaAgenta = ({ redovi, ...j }: Joppd, podnositelj: Podnositelj | null, o: { poveznica: string; upozorenja?: string[]; odRetka?: number }) => {
  const od = o.odRetka ?? 1, dio = redovi.slice(od - 1, od - 1 + NAJVISE_REDAKA);
  return {
    ...j, poveznica: o.poveznica, upozorenja: [...(podnositelj ? [] : ["Podnositelj nije upisan, pa se datoteka za predaju ne može izraditi"]), ...(o.upozorenja ?? []), ...upozorenjaJoppd({ ...j, redovi })],
    predaja: "Osoba na ekranu preuzima datoteku i učitava je u ePoreznu", stranicaA: { podnositelj, redaka: redovi.length, iznosi: stranicaA({ ...j, redovi }) },
    stranicaB: dio, ...(od - 1 + dio.length < redovi.length && { daljeOdRetka: od + dio.length }),
  };
};
