import { Children, type ReactElement, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Ikona, type ImeIkone } from "./dijelovi.tsx";

const uzak = matchMedia("(max-width: 900px)");
let otvorena: (() => void) | null = null;

export function Grupa({ ikona, naziv, trenutna, children }: { ikona: ImeIkone; naziv: string; trenutna: boolean; children: ReactNode }) {
  const [otvoreno, postavi] = useState(false), cijela = useRef<HTMLDivElement>(null), opcije = useRef<HTMLDivElement>(null), ceka = useRef(0), dodir = useRef(false);
  const zatvori = useRef(() => { clearTimeout(ceka.current); postavi(false); }).current;
  const otvori = () => { clearTimeout(ceka.current); if (otvorena !== zatvori) otvorena?.(); otvorena = zatvori; postavi(true); };
  const kasnije = (f: () => void, ms: number) => { clearTimeout(ceka.current); ceka.current = window.setTimeout(f, ms); };
  const prva = (Children.toArray(children)[0] as ReactElement<{ href: string }>).props.href;
  useEffect(() => () => { clearTimeout(ceka.current); if (otvorena === zatvori) otvorena = null; }, [zatvori]);
  useLayoutEffect(() => {
    if (!otvoreno) return;
    const o = opcije.current!;
    if (!uzak.matches) {
      const r = cijela.current!.getBoundingClientRect();
      o.style.left = `${r.right + 4}px`;
      o.style.top = `${Math.max(8, Math.min(r.top - 9, innerHeight - o.offsetHeight - 8))}px`;
    } else o.removeAttribute("style");
    const izvan = (e: Event) => { if (!uzak.matches && !cijela.current!.contains(e.target as Node)) zatvori(); };
    const tipka = (e: KeyboardEvent) => { if (e.key === "Escape") zatvori(); };
    const pomak = () => { if (!uzak.matches) zatvori(); };
    addEventListener("pointerdown", izvan);
    addEventListener("keydown", tipka);
    addEventListener("scroll", pomak, true);
    addEventListener("resize", zatvori);
    return () => { removeEventListener("pointerdown", izvan); removeEventListener("keydown", tipka); removeEventListener("scroll", pomak, true); removeEventListener("resize", zatvori); };
  }, [otvoreno, zatvori]);
  return (
    <div className="grupa" ref={cijela}
      onPointerEnter={(e) => { if (e.pointerType === "mouse" && !uzak.matches) kasnije(otvori, otvorena && otvorena !== zatvori ? 180 : 60); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse" && !uzak.matches) kasnije(() => { zatvori(); if (otvorena === zatvori) otvorena = null; }, 260); }}
      onBlur={(e) => { if (!uzak.matches && !dodir.current && !e.currentTarget.contains(e.relatedTarget)) zatvori(); }}>
      <a href={prva} className={trenutna ? "trenutna" : undefined} aria-expanded={otvoreno}
        onPointerDown={(e) => { dodir.current = e.pointerType !== "mouse"; }}
        onFocus={(e) => { if (!uzak.matches && e.target.matches(":focus-visible")) otvori(); }}
        onClick={(e) => { if (uzak.matches || dodir.current) { e.preventDefault(); otvoreno ? zatvori() : otvori(); } else zatvori(); dodir.current = false; }}>
        <Ikona ime={ikona} /><span>{naziv}</span></a>
      {otvoreno && <div className="opcije" ref={opcije} role="group" aria-label={naziv} onClick={() => { if (!uzak.matches) zatvori(); }}>{children}</div>}
    </div>
  );
}
