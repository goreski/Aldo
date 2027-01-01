import { z } from "zod";
import { nadjiMjesta, nadjiUlice } from "./adrese/index.ts";
import { alat, neobvezno, type Radnja, T, tekst, tvrtkaId } from "./radnja.ts";

export const radnjeAdresa: Radnja[] = [
  alat("adrese_popis", "Ulice i mjesta u Hrvatskoj s poštanskim brojem i šifrom općine, iz službenog registra. Prije upisa adrese provjerite je ovdje. Za ulice trazi je ulica, s kućnim brojem ili bez njega, a gdje je mjesto ili poštanski broj",
    "GET", `${T}/adrese/:sto`, "cita", z.object({ tvrtkaId, sto: z.enum(["ulice", "mjesta"]), trazi: tekst(200), gdje: neobvezno(100) }),
    (_, u) => (u.sto === "ulice" ? nadjiUlice(u.trazi, u.gdje) : nadjiMjesta(u.trazi))),
];
