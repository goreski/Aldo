function broj(t: string): number | null {
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(t) || /^\d+(,\d*)?$/.test(t)) return Number(t.replaceAll(".", "").replace(",", "."));
  return /^\d+\.\d*$/.test(t) ? Number(t) : null;
}

export function izracunaj(izraz: string): number | null {
  const z = izraz.replace(/[\s\u00a0€]/g, "").replace(/[−–]/g, "-").replace(/[×x]/gi, "*").replace(/[÷:]/g, "/").match(/[\d.,]+|[^\d.,]/g) ?? [];
  let i = 0;
  const pogresno = () => { throw new SyntaxError(); };
  const clan = (): number => {
    const t = z[i++];
    if (t === "-") return -clan();
    if (t === "+") return clan();
    if (t === "(") { const v = zbroj(); return z[i++] === ")" ? v : pogresno(); }
    return (t ? broj(t) : null) ?? pogresno();
  };
  const umnozak = (): { v: number; posto: boolean } => {
    let v = clan(), posto = false;
    for (;;) {
      if (z[i] === "%") { i++; v /= 100; posto = true; }
      else if (z[i] === "*") { i++; v *= clan(); posto = false; }
      else if (z[i] === "/") { i++; const d = clan(); v = z[i] === "%" ? (i++, v / (d / 100)) : v / d; posto = false; }
      else return { v, posto };
    }
  };
  const zbroj = (): number => {
    let v = umnozak().v;
    while (z[i] === "+" || z[i] === "-") {
      const znak = z[i++] === "+" ? 1 : -1, d = umnozak();
      v += znak * (d.posto ? v * d.v : d.v);
    }
    return v;
  };
  try {
    const v = zbroj();
    return i === z.length && Number.isFinite(v) && Math.abs(v) < 1e13 ? v : null;
  } catch (e) {
    if (e instanceof SyntaxError) return null;
    throw e;
  }
}

export const uCente = (v: number): number => (v < 0 ? -1 : 1) * Math.round(Number((Math.abs(v) * 100).toPrecision(14)));
