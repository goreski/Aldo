import { Ikona } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";
import { VIDEI } from "./videi.ts";

export function Video({ ekran }: { ekran: string }) {
  const v = Object.hasOwn(VIDEI, ekran) ? VIDEI[ekran]! : null;
  if (!v?.adresa) return null;
  const opis = `${tr(v.naziv)} (YouTube)`;
  return <a className="video-veza" href={v.adresa} target="_blank" rel="noreferrer" title={opis} aria-label={opis}><Ikona ime="video" /><span>{tr("Video")}</span></a>;
}
