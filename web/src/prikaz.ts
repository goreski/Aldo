import type { Prikaz } from "../../src/ured.ts";
import { posalji } from "./api.ts";

const KLJUC = "prikaz";
const spremljeno = (): Prikaz => { try { return JSON.parse(localStorage.getItem(KLJUC) ?? "{}"); } catch { return {}; } };
export let prikaz = spremljeno();

export function primijeni(p: Prikaz): void {
  prikaz = { ...prikaz, ...p };
  localStorage.setItem(KLJUC, JSON.stringify(prikaz));
  document.documentElement.dataset.izgled = prikaz.izgled ?? "sustav";
}

export const jezikStranice = () => (localStorage.getItem(KLJUC) ? document.documentElement.lang : prikaz.jezik ?? "hr");

export async function odaberi(p: Prikaz, prijavljen: boolean): Promise<void> {
  primijeni(p);
  if (prijavljen) await posalji("/ja/prikaz", p);
}
