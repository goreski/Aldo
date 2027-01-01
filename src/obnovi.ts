import { resolve } from "node:path";
import { izdajKod, OBNOVA_MINUTA } from "./obnova.ts";

const adresa = process.env.ALDO_ADRESA ?? "127.0.0.1";
const url = process.env.ALDO_URL || `http://${adresa === "0.0.0.0" ? "localhost" : adresa}:${process.env.ALDO_VRATA ?? 4180}/`;
const kod = izdajKod(resolve(process.env.ALDO_PODACI ?? "podaci"));
console.log(`Obnova pristupa: ${url}#/obnova/${kod}\n\nPoveznica vrijedi ${OBNOVA_MINUTA} minuta i samo jednom. Nemojte je nikome slati. Aldo za to vrijeme mora raditi.`);
