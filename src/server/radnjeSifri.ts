import { z } from "zod";
import { type Katalog, KATALOZI, sifre } from "../sifre/index.ts";
import { alat, danas, neobvezno, type Radnja, T, tvrtkaId } from "./radnja.ts";

export const radnjeSifri: Radnja[] = [
  alat("sifre_popis", `Službene šifre za obrasce. Prije upisa općine, države, oznake ili šifre KPD potražite šifru ovdje. Katalozi: ${Object.entries(KATALOZI).map(([k, n]) => `${k} = ${n}`).join("; ")}. Uz trazi vraća samo one koje u nazivu sadrže taj tekst ili im šifra tako počinje. Kod kpd trazi je naziv robe ili usluge, a vraća najsličnije, pa odaberite onu koja opisuje stavku. Ako nijedna ne odgovara, potražite drugim riječima`,
    "GET", `${T}/sifre/:katalog`, "cita", z.object({ tvrtkaId, katalog: z.enum(Object.keys(KATALOZI) as [Katalog, ...Katalog[]]), trazi: neobvezno(100) }),
    async (_, u) => sifre(u.katalog, Number(danas().slice(0, 4)), u.trazi)),
];
