import { z } from "zod";
import { opisLista } from "../uvoz/programi/predlozi.ts";
import { odustani, pocni, pokreni, pregledaj, stanje } from "./prijenosi.ts";
import { oib, type Radnja, radnja, tekst } from "./radnja.ts";

const id = z.uuid(), P = "/uvoz";

export const radnjeUvoza: Radnja[] = [
  radnja("uvoz_stanje", "Započeti prijenos ove osobe i dokle je stigao", "GET", P, "administrator", z.object({}), ({ ured, korisnik }) => stanje(ured, korisnik)),
  radnja("uvoz_pocni", "Prema popisu datoteka prepoznaje stari program i kaže koje treba poslati", "POST", P, "administrator",
    z.object({ datoteke: z.array(z.object({ put: z.string().min(1).max(1000), velicina: z.int().min(0) })).min(1, "Odaberite barem jednu datoteku").max(30_000, "U odabranoj mapi je previše datoteka. Odaberite samo mapu s podacima starog programa") }),
    ({ ured, korisnik }, u) => pocni(ured, korisnik, u.datoteke)),
  radnja("uvoz_pregledaj", "Čita poslane datoteke i pokazuje što bi se prenijelo. Ništa ne upisuje", "POST", `${P}/:id/pregled`, "administrator",
    z.object({ id, tvrtka: z.string().max(200).optional(), tablice: z.array(opisLista).max(200).optional(), model: z.boolean().optional().describe("Stupce prepoznaje model, koji dobije početak svake tablice") }),
    ({ ured, korisnik }, { id, ...u }) => pregledaj(ured, korisnik, id, u)),
  radnja("uvoz_pokreni", "Upisuje pregledane knjige kao novog klijenta. Ako se salda razlikuju od starog programa, ne ostaje ništa", "POST", `${P}/:id/pokreni`, "administrator",
    z.object({ id, naziv: tekst(200), oib: oib.optional(), program: tekst(60).optional() }),
    ({ ured, korisnik }, { id, ...u }) => pokreni(ured, korisnik, id, u)),
  radnja("uvoz_odustani", "Briše poslane datoteke", "POST", `${P}/:id/odustani`, "administrator", z.object({ id }), async ({ korisnik }, u) => odustani(korisnik, u.id)),
];
