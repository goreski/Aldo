import type { Element as Lik } from "../../src/obrasci/ispis.ts";

const SIRINA = 700, RUB = 40;
const CIJELO = "tr, p, h1, h2, h3, li, dt, .brojke, .potpisi, .fiskalno, .two";

const NIJE_BOJA = "rgba(0, 0, 0, 0)";
const platno = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
platno.canvas.width = platno.canvas.height = 1;
function boja(b: string): string {
  platno.fillStyle = "#fff"; platno.fillRect(0, 0, 1, 1);
  platno.fillStyle = b; platno.fillRect(0, 0, 1, 1);
  return `#${[...platno.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

type Prozor = Window & typeof globalThis;
async function slozi(): Promise<HTMLIFrameElement> {
  const okvir = document.createElement("iframe");
  okvir.className = "snimka";
  okvir.setAttribute("aria-hidden", "true");
  document.body.append(okvir);
  const d = okvir.contentDocument!, w = okvir.contentWindow as Prozor;
  d.documentElement.lang = document.documentElement.lang;
  d.documentElement.dataset.izgled = "svijetli";
  await Promise.all([...document.querySelectorAll('link[rel="stylesheet"], style')].map((s) => new Promise<void>((gotovo) => {
    const k = d.importNode(s, true) as HTMLElement;
    if (k instanceof w.HTMLLinkElement) k.onload = k.onerror = () => gotovo(); else gotovo();
    d.head.append(k);
  })));
  for (const l of d.styleSheets) for (const p of l.cssRules) if (p instanceof w.CSSMediaRule && p.media.mediaText === "print") p.media.mediaText = "all";
  const app = d.importNode(document.getElementById("app")!, true);
  for (const e of app.querySelectorAll("dialog, iframe, script")) e.remove();
  const polja = "input, textarea", upisano = [...document.querySelectorAll<HTMLInputElement>(`#app :is(${polja})`)].filter((e) => !e.closest("dialog"));
  app.querySelectorAll<HTMLInputElement>(polja).forEach((e, i) => { const s = d.createElement("span"); s.className = e.className; s.textContent = upisano[i]?.type === "checkbox" ? (upisano[i].checked ? "Da" : "Ne") : upisano[i]?.value ?? ""; e.replaceWith(s); });
  d.body.append(app);
  await d.fonts.ready;
  okvir.style.width = `${Math.max(SIRINA, d.documentElement.scrollWidth)}px`;
  return okvir;
}

interface Slika { e: Lik; vrh: number; dno: number }

function ocitaj(d: Document, w: Prozor): Slika[] {
  const sve: Slika[] = [], uspon = new Map<string, number>(), mjera = d.createElement("canvas").getContext("2d")!;
  const pravokutnik = (x: number, y: number, sw: number, h: number, b: string) => { if (sw > 0 && h > 0) sve.push({ e: { v: "r", x, y, w: sw, h, boja: boja(b) }, vrh: y, dno: y + h }); };
  const setnja = d.createTreeWalker(d.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent!.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    const s = w.getComputedStyle(n as Element);
    return s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0 || (n as Element).classList.contains("skriveno") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
  });
  for (let n = setnja.nextNode(); n; n = setnja.nextNode()) {
    if (n.nodeType === Node.ELEMENT_NODE) {
      const e = n as Element, s = w.getComputedStyle(e), r = e.getBoundingClientRect();
      if (e instanceof w.SVGPathElement || e instanceof w.SVGRectElement) {
        const m = e.getScreenCTM(), k = e instanceof w.SVGRectElement ? e.getBBox() : null, put = k ? `M${k.x} ${k.y}h${k.width}v${k.height}h${-k.width}z` : e.getAttribute("d");
        if (m && put && s.fill !== "none") sve.push({ e: { v: "p", p: put, m: [m.a, m.b, m.c, m.d, m.e, m.f], boja: boja(s.fill) }, vrh: r.top, dno: r.bottom });
        continue;
      }
      if (s.backgroundColor !== NIJE_BOJA) pravokutnik(r.left, r.top, r.width, r.height, s.backgroundColor);
      const [g, l, o, p] = [s.borderTopWidth, s.borderLeftWidth, s.borderBottomWidth, s.borderRightWidth].map(Number.parseFloat) as [number, number, number, number], ima = (stil: string, b: string) => stil !== "none" && b !== NIJE_BOJA;
      if (g && ima(s.borderTopStyle, s.borderTopColor)) pravokutnik(r.left, r.top, r.width, g, s.borderTopColor);
      if (o && ima(s.borderBottomStyle, s.borderBottomColor)) pravokutnik(r.left, r.bottom - o, r.width, o, s.borderBottomColor);
      if (l && ima(s.borderLeftStyle, s.borderLeftColor)) pravokutnik(r.left, r.top, l, r.height, s.borderLeftColor);
      if (p && ima(s.borderRightStyle, s.borderRightColor)) pravokutnik(r.right - p, r.top, p, r.height, s.borderRightColor);
      continue;
    }
    const s = w.getComputedStyle(n.parentElement!), vel = Number.parseFloat(s.fontSize), t = n.textContent!, raspon = d.createRange(), desno = s.textAlign === "right" || s.textAlign === "end";
    if (!uspon.has(s.fontSize)) { mjera.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; uspon.set(s.fontSize, mjera.measureText("H").fontBoundingBoxAscent); }
    let red: { t: string; x: number; d: number; vrh: number; dno: number } | null = null;
    const zapisi = () => { if (red) sve.push({ e: { v: "t", x: red.x, y: red.vrh + uspon.get(s.fontSize)!, t: s.textTransform === "uppercase" ? red.t.toUpperCase() : red.t, vel, tezina: Number(s.fontWeight), boja: boja(s.color), ...(desno && { d: red.d }), ...(s.fontVariantNumeric.includes("tabular-nums") && { z: true }), ...(s.letterSpacing !== "normal" && { s: Number.parseFloat(s.letterSpacing) }) }, vrh: red.vrh, dno: red.dno }); };
    for (const m of t.matchAll(/\S+/g)) {
      raspon.setStart(n, m.index); raspon.setEnd(n, m.index + m[0].length);
      const kutije = [...raspon.getClientRects()];
      if (!kutije.length) continue;
      let od = 0;
      kutije.forEach((k, i) => {
        let do_ = m[0].length;
        if (i < kutije.length - 1) for (do_ = od + 1; do_ < m[0].length; do_++) { raspon.setStart(n!, m.index + do_); raspon.setEnd(n!, m.index + do_ + 1); if (raspon.getBoundingClientRect().top > k.top + 1) break; }
        const dio = m[0].slice(od, do_);
        od = do_;
        if (red && Math.abs(red.vrh - k.top) < 2) { red.t += (i ? "" : " ") + dio; red.d = k.right; } else { zapisi(); red = { t: dio, x: k.left, d: k.right, vrh: k.top, dno: k.bottom }; }
      });
    }
    zapisi();
  }
  return sve;
}

function prelomi(d: Document, ukupno: number, visina: number): { od: number; do: number; glava?: DOMRect }[] {
  const cijelo = [...d.querySelectorAll(CIJELO)].map((e) => ({ r: e.getBoundingClientRect(), naslov: /^H[1-3]$/.test(e.tagName) })).filter((x) => x.r.height > 0), listici = [...d.querySelectorAll(".listic")].map((e) => e.getBoundingClientRect().bottom);
  const glave = [...d.querySelectorAll("table")].flatMap((t) => (t.tHead ? [{ t: t.tBodies[0]?.getBoundingClientRect() ?? t.getBoundingClientRect(), g: t.tHead.getBoundingClientRect() }] : []));
  const s: { od: number; do: number; glava?: DOMRect }[] = [];
  for (let od = 0; od < ukupno - 1;) {
    const glava = glave.find(({ t, g }) => g.height > 0 && t.top < od - 1 && t.bottom > od + 1 && g.height < visina / 4)?.g;
    let kraj = Math.min(ukupno, od + visina - (glava?.height ?? 0));
    const list = listici.find((y) => y > od + 1 && y <= kraj);
    if (list) kraj = list;
    else if (kraj < ukupno) for (let mijenja = true; mijenja;) {
      mijenja = false;
      for (const { r, naslov } of cijelo) {
        const dno = naslov ? r.bottom + 40 : r.bottom;
        if (r.top < kraj - 1 && dno > kraj + 1 && r.top > od + visina / 3 && r.height < visina / 2) { kraj = r.top; mijenja = true; }
      }
    }
    s.push({ od, do: kraj, ...(glava && { glava }) });
    od = kraj;
  }
  return s;
}

export async function snimi(): Promise<Lik[][]> {
  const okvir = await slozi();
  try {
    const d = okvir.contentDocument!, w = okvir.contentWindow as Prozor, sve = ocitaj(d, w), ukupno = Math.max(0, ...sve.map((x) => x.dno)), mjera = (595.32 - 2 * RUB) / okvir.clientWidth;
    const smjesti = ({ e }: Slika, pomak: number, od: number, do_: number): Lik => {
      const x = (v: number) => RUB + v * mjera, y = (v: number) => RUB + (v - pomak) * mjera;
      if (e.v === "t") return { ...e, x: x(e.x), y: y(e.y), vel: e.vel * mjera, ...(e.d !== undefined && { d: x(e.d) }), ...(e.s && { s: e.s * mjera }) };
      if (e.v === "p") return { ...e, m: [e.m[0] * mjera, e.m[1] * mjera, e.m[2] * mjera, e.m[3] * mjera, x(e.m[4]), y(e.m[5])] };
      const vrh = Math.max(e.y, od), dno = Math.min(e.y + e.h, do_);
      return { ...e, x: x(e.x), y: y(vrh), w: e.w * mjera, h: (dno - vrh) * mjera };
    };
    return prelomi(d, ukupno, Math.floor((841.92 - RUB - 46) / mjera)).map(({ od, do: do_, glava }) => {
      const visina = glava?.height ?? 0, naStranici = sve.filter((x) => (x.e.v === "r" ? x.dno > od + 0.5 && x.vrh < do_ - 0.5 : (x.vrh + x.dno) / 2 >= od && (x.vrh + x.dno) / 2 < do_));
      return [...(glava ? sve.filter((x) => x.vrh >= glava.top - 1 && x.dno <= glava.bottom + 1).map((x) => smjesti(x, glava.top, glava.top, glava.bottom)) : []), ...naStranici.map((x) => smjesti(x, od - visina, od, do_))];
    }).filter((s) => s.length);
  } finally { okvir.remove(); }
}
