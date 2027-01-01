import { Component, type ComponentType, type ReactNode, Suspense, use, useState } from "react";
import { Greska } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";

interface Dio { modul?: any; obecanje?: Promise<any>; uvoz: () => Promise<any> }
const dijelovi: Dio[] = [];

class DioNedostupan extends Error {}

async function nadogradjen(): Promise<boolean> {
  const moja = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute("src");
  const r = await fetch("/", { cache: "no-store" });
  const nova = new DOMParser().parseFromString(r.ok ? await r.text() : "", "text/html").querySelector('script[type="module"][src]')?.getAttribute("src");
  return !!nova && nova !== moja;
}

const ucitaj = (d: Dio) => (d.obecanje ??= d.uvoz().then((m) => (d.modul = m), async () => {
  if (await nadogradjen().catch(() => false)) { location.reload(); return new Promise(() => {}); }
  throw new DioNedostupan();
}));

export function ekrani<M extends object>(uvoz: () => Promise<M>): M {
  const d: Dio = { uvoz };
  dijelovi.push(d);
  return new Proxy({} as M, {
    get: (_, ime) => function Ekran(p: object) {
      const E = (d.modul ?? use(ucitaj(d)))[ime] as ComponentType;
      return <E {...p} />;
    },
  });
}

export async function ucitajOstale(): Promise<void> {
  for (const d of dijelovi) {
    await new Promise<unknown>((r) => ("requestIdleCallback" in window ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 200)));
    if (!d.obecanje) await d.uvoz().then((m) => { d.modul = m; }, () => {});
  }
}

function Nedostupno() {
  const [zauzet, cekaj] = useState(false);
  const ponovno = () => { cekaj(true); fetch("/", { cache: "no-store" }).then((r) => r.ok && location.reload(), () => {}).finally(() => cekaj(false)); };
  return <Greska>{tr("Server se ne javlja. Provjerite radi li Aldo.")} <button type="button" className="lnk" disabled={zauzet} onClick={ponovno}>{tr("Pokušaj ponovno")}</button></Greska>;
}

export class Prikaz extends Component<{ ekran: string; children: ReactNode }, { greska: unknown; ekran: string }> {
  override state = { greska: null as unknown, ekran: this.props.ekran };
  static getDerivedStateFromError = (greska: unknown) => ({ greska });
  static getDerivedStateFromProps = (p: { ekran: string }, s: { ekran: string }) => (p.ekran === s.ekran ? null : { ekran: p.ekran, greska: null });
  override render() {
    const { greska } = this.state;
    if (greska instanceof DioNedostupan) return <Nedostupno />;
    if (greska) throw greska;
    return <Suspense fallback={<p className="mut" aria-busy="true">{tr("Učitavam")}</p>}>{this.props.children}</Suspense>;
  }
}
