import { useRef, useState } from "react";
import { type Crtez, CRTEZI, type Korisnik, type Prikaz } from "../../src/ured.ts";
import { posalji, useSlanje } from "./api.ts";
import { CRTEZ } from "./crtezi.tsx";
import { Greska, Radnja } from "./dijelovi.tsx";
import { tr } from "./jezik.ts";

const STRANICA = 256;

async function uKvadrat(d: File): Promise<string> {
  const s = await createImageBitmap(d).catch(() => { throw new Error(tr("Ovu datoteku ne mogu otvoriti kao sliku. Odaberite JPG, PNG ili WebP.")); });
  const p = document.createElement("canvas"), x = p.getContext("2d")!, a = Math.min(s.width, s.height);
  p.width = p.height = STRANICA;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, STRANICA, STRANICA);
  x.imageSmoothingQuality = "high";
  x.drawImage(s, (s.width - a) / 2, (s.height - a) / 2, a, a, 0, 0, STRANICA, STRANICA);
  return p.toDataURL("image/jpeg", .88).split(",")[1]!;
}

const Nacrtano = ({ c }: { c: Crtez }) => <svg className="lice" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill={CRTEZ[c].podloga} />{CRTEZ[c].slika}</svg>;

export function Slika({ ime, slika }: { ime: string; slika: Prikaz["slika"] }) {
  if (slika?.startsWith("vlastita-")) return <img className="lice" src={`/api/v1/ja/slika?${slika}`} alt="" />;
  return slika && slika in CRTEZ ? <Nacrtano c={slika as Crtez} /> : <span className="lice" aria-hidden="true">{ime.trim().charAt(0).toUpperCase()}</span>;
}

export function Ja({ korisnik: k, samoSlika = false, osvjezi }: { korisnik: Korisnik; samoSlika?: boolean; osvjezi: () => void }) {
  const okvir = useRef<HTMLDialogElement>(null), datoteka = useRef<HTMLInputElement>(null), s = useSlanje(), [nad, postavi] = useState(false), slika = k.prikaz.slika;
  const spremi = (t: () => Promise<object>) => s.salji(async () => { await posalji("/ja/slika", await t()); osvjezi(); });
  const vlastita = (d: File | undefined) => { if (d) void spremi(async () => ({ jpeg: await uKvadrat(d) })); };
  return (
    <>
      <button type="button" className={samoSlika ? "ja sama" : "ja"} aria-haspopup="dialog" aria-label={tr`${k.ime}, promijeni sliku`} onClick={() => { okvir.current?.showModal(); okvir.current?.focus(); }}>
        <Slika ime={k.ime} slika={slika} />{!samoSlika && <span>{k.ime}</span>}</button>
      <dialog ref={okvir} className="precaci" tabIndex={-1} aria-label={tr("Vaša slika")} onClick={(e) => { if (e.target === e.currentTarget) okvir.current?.close(); }}
        onDragOver={(e) => { e.preventDefault(); postavi(true); }} onDragLeave={() => postavi(false)} onDrop={(e) => { e.preventDefault(); postavi(false); vlastita(e.dataTransfer.files[0]); }}>
        <div>
          <div className="bar"><h2>{tr("Vaša slika")}</h2><Radnja ikona="prekini" naziv={tr("Zatvori")} onClick={() => okvir.current?.close()} /></div>
          <div className={nad ? "moja-slika nad" : "moja-slika"}><Slika ime={k.ime} slika={slika} />
            <div className="act"><input ref={datoteka} type="file" accept="image/*" hidden onChange={(e) => { vlastita(e.target.files?.[0]); e.target.value = ""; }} />
              <button type="button" className="go" disabled={s.zauzet} onClick={() => datoteka.current?.click()}>{tr("Učitaj svoju sliku")}</button>
              {slika && <button type="button" disabled={s.zauzet} onClick={() => void spremi(async () => ({ crtez: null }))}>{tr("Bez slike")}</button>}</div></div>
          <Greska>{s.greska}</Greska>
          <div className="crtezi" role="group" aria-label={tr("Gotovi crteži")}>{CRTEZI.map((c) => (
            <button key={c} type="button" aria-label={tr(CRTEZ[c].naziv)} title={tr(CRTEZ[c].naziv)} aria-pressed={slika === c} disabled={s.zauzet} onClick={() => void spremi(async () => ({ crtez: c }))}><Nacrtano c={c} /></button>))}</div>
        </div>
      </dialog>
    </>
  );
}
