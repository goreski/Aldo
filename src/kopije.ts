import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { basename, dirname, join } from "node:path";

export const mapaKopija = (podaci: string) => join(dirname(podaci), "backup");

export const slobodanPut = (put: string, nastavak = ""): string => {
  let slobodan = put;
  for (let i = 2; existsSync(slobodan + nastavak); i++) slobodan = `${put}-${i}`;
  return slobodan;
};

export const vrijemeKopije = () => new Date().toLocaleString("sv-SE").slice(0, 16).replace(" ", "-").replace(":", "");

export function putKopije(podaci: string): string {
  const kopije = mapaKopija(podaci);
  mkdirSync(kopije, { recursive: true });
  return slobodanPut(join(kopije, `${basename(podaci)}-prije-${vrijemeKopije()}`));
}

export function preseliKopije(podaci: string, javi: (poruka: string) => void): void {
  const uz = dirname(podaci), pocetak = `${basename(podaci)}-prije-`;
  try {
    const stare = readdirSync(uz, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.startsWith(pocetak) && /^\d{4}-\d\d-\d\d-\d{4}(-\d+)?$/.test(d.name.slice(pocetak.length))).map((d) => d.name);
    if (!stare.length) return;
    mkdirSync(mapaKopija(podaci), { recursive: true });
    let preseljeno = 0;
    for (const s of stare)
      try {
        renameSync(join(uz, s), slobodanPut(join(mapaKopija(podaci), s)));
        preseljeno++;
      } catch (e) {
        javi(`Kopija ${s} nije preseljena: ${(e as Error).message}`);
      }
    if (preseljeno) javi(`Starije kopije podataka preseljene su u ${mapaKopija(podaci)} (${preseljeno})`);
  } catch (e) {
    javi(`Starije kopije podataka nisu preseljene: ${(e as Error).message}`);
  }
}
