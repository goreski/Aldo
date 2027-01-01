import { Fragment, type ReactNode } from "react";

export interface Svoj {
  veza: (kamo: string, tekst: ReactNode) => ReactNode;
  slika: (naziv: string, opis: string) => ReactNode;
  naslov: (razina: number, tekst: string) => ReactNode;
}
const POVEZNICA = /^\[([^\]]+)\]\(([^)\s]+)\)$/, SLIKA = /^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/, NAPOMENA = /^>\s?/;

const obradi = (t: string, svoj?: Svoj): ReactNode[] =>
  t.split(svoj ? /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g : /(\*\*[^*]+\*\*|`[^`]+`)/g).map((d, i) => {
    const v = svoj && POVEZNICA.exec(d);
    return v ? <Fragment key={i}>{svoj.veza(v[2]!, v[1]!)}</Fragment>
      : d.startsWith("**") && d.length > 4 ? <strong key={i}>{d.slice(2, -2)}</strong> : d.startsWith("`") && d.length > 2 ? <code key={i}>{d.slice(1, -1)}</code> : d;
  });
const celije = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const BROJ = /^[-–]?[\d.]+(,\d+)?\s*(€|EUR|%)?$/;
const TOCKA = /^\s*[-*•]\s+/, REDNI = /^\s*\d+[.)]\s+/, RAZDJELNIK = /^\s*\|?[\s:|-]*--[\s:|-]*$/;

export function Tekst({ t, svoj }: { t: string; svoj?: Svoj }) {
  const uRetku = (x: string) => obradi(x, svoj), redovi = t.split("\n"), r: ReactNode[] = [];
  for (let i = 0; i < redovi.length;) {
    const red = redovi[i]!, dok = (f: (x: string) => boolean) => { const od = i; while (i < redovi.length && f(redovi[i]!)) i++; return redovi.slice(od, i); };
    if (!red.trim()) i++;
    else if (red.includes("|") && RAZDJELNIK.test(redovi[i + 1] ?? "")) {
      const [glava, , ...ostalo] = dok((x) => x.includes("|"));
      r.push(<div key={i} className="siroka-tablica"><table><thead><tr>{celije(glava!).map((c, j) => <th key={j} className={ostalo.length && ostalo.every((x) => BROJ.test(celije(x)[j]?.replaceAll("*", "") ?? "")) ? "n" : undefined}>{uRetku(c)}</th>)}</tr></thead>
        <tbody>{ostalo.map((x, k) => <tr key={k}>{celije(x).map((c, j) => <td key={j} className={BROJ.test(c.replaceAll("*", "")) ? "n" : undefined}>{uRetku(c)}</td>)}</tr>)}</tbody></table></div>);
    } else if (TOCKA.test(red) || REDNI.test(red)) {
      const oblik = TOCKA.test(red) ? TOCKA : REDNI, Popis = oblik === TOCKA ? "ul" : "ol";
      r.push(<Popis key={i} start={Popis === "ol" ? parseInt(red, 10) : undefined}>{dok((x) => oblik.test(x)).map((x, j) => <li key={j}>{uRetku(x.replace(oblik, ""))}</li>)}</Popis>);
    } else if (svoj && SLIKA.test(red)) { const [, opis, naziv] = SLIKA.exec(red)!; r.push(<Fragment key={i++}>{svoj.slika(naziv!, opis!)}</Fragment>);
    } else if (svoj && NAPOMENA.test(red)) r.push(<p key={i} className="pitanje">{uRetku(dok((x) => NAPOMENA.test(x)).map((x) => x.replace(NAPOMENA, "")).join(" "))}</p>);
    else if (svoj && /^#+\s/.test(red)) r.push(<Fragment key={i++}>{svoj.naslov(red.search(/\s/), red.replace(/^#+\s+/, ""))}</Fragment>);
    else if (/^#+\s/.test(red)) { i++; r.push(<h3 key={i}>{uRetku(red.replace(/^#+\s+/, ""))}</h3>); }
    else {
      const [prvi, ...ostali] = [redovi[i++]!, ...dok((x) => !!x.trim() && !TOCKA.test(x) && !REDNI.test(x) && !/^#+\s/.test(x) && !x.includes("|"))];
      r.push(<p key={i} className="redci">{uRetku([prvi, ...ostali].join("\n"))}</p>);
    }
  }
  return <>{r}</>;
}
