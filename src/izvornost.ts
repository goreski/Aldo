import { execFileSync } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const IZVOR = "https://github.com/goreski/Aldo";
export const KLJUCEVI: readonly string[] = [];

export interface Izdanje { oznaka: string; commit: string }
export interface Razlike { promijenjene: string[]; nedostaju: string[]; visak: string[] }
export interface Izvornost { stanje: "izvorno" | "izmijenjeno" | "nepotpisano"; izdanje?: string; datoteke: string[] }

const git = (mapa: string, ...a: string[]): Buffer =>
  execFileSync("git", a, { cwd: mapa, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" } });

const POCETAK = "-----BEGIN SSH SIGNATURE-----";
export function procitajOznaku(naziv: string, sadrzaj: Buffer, kljucevi: readonly string[]): Izdanje | null {
  const i = sadrzaj.indexOf(POCETAK);
  if (i < 0) return null;
  const poruka = sadrzaj.subarray(0, i);
  const m = /^object ([0-9a-f]{40})\ntype commit\ntag (v\d+\.\d+\.\d+)\n/.exec(poruka.toString("latin1"));
  if (!m || m[2] !== naziv) return null;
  try {
    const potpis = Buffer.from(sadrzaj.subarray(i + POCETAK.length).toString("latin1").split("-----END")[0]!, "base64");
    const citac = (b: Buffer, p: number) => () => { const n = b.readUInt32BE(p); if (p + 4 + n > b.length) throw new Error(); p += 4 + n; return b.subarray(p - n, p); };
    if (potpis.toString("latin1", 0, 6) !== "SSHSIG" || potpis.readUInt32BE(6) !== 1) return null;
    const polje = citac(potpis, 10), kljuc = polje(), namjena = polje(), rezervirano = polje(), sazetak = polje().toString(), vrijednost = citac(polje(), 0);
    if (namjena.toString() !== "git" || !["sha256", "sha512"].includes(sazetak)) return null;
    if (!kljucevi.some((k) => Buffer.from(k.split(" ")[1] ?? "", "base64").equals(kljuc))) return null;
    const dio = citac(kljuc, 0);
    if (dio().toString() !== "ssh-ed25519" || vrijednost().toString() !== "ssh-ed25519") return null;
    const niz = (b: Buffer) => { const n = Buffer.alloc(4); n.writeUInt32BE(b.length); return Buffer.concat([n, b]); };
    const potpisano = Buffer.concat([Buffer.from("SSHSIG"), ...[namjena, rezervirano, Buffer.from(sazetak), createHash(sazetak).update(poruka).digest()].map(niz)]);
    const javni = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: dio().toString("base64url") }, format: "jwk" });
    return verify(null, potpisano, javni, vrijednost()) ? { oznaka: naziv, commit: m[1]! } : null;
  } catch { return null; }
}

export function izdanja(mapa: string, kljucevi: readonly string[] = KLJUCEVI): Izdanje[] {
  const oznake = git(mapa, "for-each-ref", "--format=%(objecttype) %(objectname) %(refname:strip=2)", "refs/tags/v*").toString().split("\n").map((r) => r.split(" ")).filter(([vrsta]) => vrsta === "tag");
  const broj = (i: Izdanje) => i.oznaka.slice(1).split(".").map(Number);
  return oznake.map(([, id, naziv]) => procitajOznaku(naziv!, git(mapa, "cat-file", "tag", id!), kljucevi)).filter((i) => i !== null)
    .sort((a, b) => { const [x, y] = [broj(a), broj(b)]; return y[0]! - x[0]! || y[1]! - x[1]! || y[2]! - x[2]!; });
}

const otisak = (b: Buffer) => createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");
const saLf = (b: Buffer) => Buffer.from(b.toString("latin1").replaceAll("\r\n", "\n"), "latin1");
type Datoteke = Map<string, string[]>;
function procitaj(mapa: string, preskoci: (put: string) => boolean): Datoteke {
  const sve: Datoteke = new Map();
  const prodi = (dio: string) => {
    for (const d of readdirSync(join(mapa, dio), { withFileTypes: true })) {
      const put = dio + d.name;
      if (preskoci(put)) continue;
      if (d.isDirectory()) prodi(`${put}/`);
      else if (d.isFile()) { const b = readFileSync(join(mapa, put)); sve.set(put, [otisak(b), otisak(saLf(b))]); } else sve.set(put, [d.isSymbolicLink() ? `poveznica ${readlinkSync(join(mapa, put))}` : "posebna datoteka"]);
    }
  };
  prodi("");
  return sve;
}
function usporedi(ima: Datoteke, treba: Map<string, string>): Razlike {
  return {
    promijenjene: [...treba].filter(([put, o]) => ima.has(put) && !ima.get(put)!.includes(o)).map(([put]) => put),
    nedostaju: [...treba.keys()].filter((put) => !ima.has(put)),
    visak: [...ima.keys()].filter((put) => !treba.has(put)),
  };
}
const popis = (r: Razlike) => [...r.promijenjene.map((f) => `promijenjeno: ${f}`), ...r.nedostaju.map((f) => `nedostaje: ${f}`), ...r.visak.map((f) => `dodano: ${f}`)];

const uCommitu = (mapa: string, commit: string) =>
  new Map(git(mapa, "ls-tree", "-r", "-z", commit).toString().split("\0").filter(Boolean).map((r) => { const [opis, put] = r.split("\t"); return [put!, opis!.split(" ")[2]!] as const; }));
const nijeKod = (mapa: string, podaci?: string) => (put: string) =>
  /^(\.git|node_modules|dist|dist-most|\.vscode|\.idea|podaci[^/]*|\.aldo-nova[^/]*)$/.test(put) || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/.test(put) || (!!podaci && [podaci, `${podaci}.kljuc`].includes(resolve(mapa, put)));

export function izvornost(mapa: string, podaci: string, kljucevi: readonly string[] = KLJUCEVI): Izvornost | null {
  if (!kljucevi.length) return null;
  try {
    if (!existsSync(join(mapa, ".git"))) return { stanje: "nepotpisano", datoteke: [] };
    const commit = git(mapa, "rev-parse", "HEAD").toString().trim(), izdanje = izdanja(mapa, kljucevi).find((i) => i.commit === commit)?.oznaka;
    const datoteke = popis(usporedi(procitaj(mapa, nijeKod(mapa, resolve(podaci))), uCommitu(mapa, commit)));
    return { stanje: datoteke.length ? "izmijenjeno" : izdanje ? "izvorno" : "nepotpisano", ...(izdanje && { izdanje }), datoteke };
  } catch { return { stanje: "nepotpisano", datoteke: [] }; }
}

export interface Nalaz { izdanje: Izdanje; najnovije: Izdanje; datoteke: string[] }
export function provjeri(mapa: string, o: { izvor: string; kljucevi: readonly string[]; pripremi: (mapa: string) => void; javi: (t: string) => void }): Nalaz | null {
  const privremeno = mkdtempSync(join(realpathSync(tmpdir()), "aldo-provjera-")), cisto = join(privremeno, "izvor");
  try {
    o.javi(`Preuzimam izvornik: ${o.izvor}`);
    git(privremeno, "clone", "--quiet", "--config", "core.autocrlf=false", o.izvor, cisto);
    const sva = izdanja(cisto, o.kljucevi);
    if (!sva.length) return null;
    const ima = procitaj(mapa, nijeKod(mapa)), ocjene = sva.map((izdanje) => ({ izdanje, r: usporedi(ima, uCommitu(cisto, izdanje.commit)) }));
    const { izdanje, r } = ocjene.reduce((a, b) => (popis(b.r).length < popis(a.r).length ? b : a));
    o.javi(`Uspoređujem s izdanjem ${izdanje.oznaka}. Instalacija i gradnja mogu potrajati koju minutu.`);
    git(cisto, "checkout", "--quiet", "--detach", izdanje.commit);
    if (!existsSync(join(mapa, ".git"))) rmSync(join(cisto, ".git"), { recursive: true, force: true, maxRetries: 5 });
    o.pripremi(cisto);
    const datoteke = popis(r);
    for (const d of ["dist", "dist-most", "node_modules"]) {
      const pomocne = (put: string) => /^(\.aldo|\.package-lock\.json|\.vite|\.vite-temp|\.vitest)$/.test(put);
      const treba = new Map([...procitaj(join(cisto, d), pomocne)].map(([put, [o]]) => [put, o!]));
      if (!lstatSync(join(mapa, d), { throwIfNoEntry: false })?.isDirectory()) { datoteke.push(`nedostaje: ${d}`); continue; }
      const razlike = usporedi(new Map([...procitaj(join(mapa, d), pomocne)].map(([put, [o]]) => [put, [o!]])), treba);
      datoteke.push(...popis(razlike).map((x) => x.replace(": ", `: ${d}/`)));
    }
    return { izdanje, najnovije: sva[0]!, datoteke };
  } finally {
    rmSync(privremeno, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

export const otisakKljuca = (k: string) => `SHA256:${createHash("sha256").update(Buffer.from(k.split(" ")[1] ?? "", "base64")).digest("base64").replace(/=+$/, "")}`;

if (import.meta.main) {
  const mapa = resolve(process.argv[2] ?? ".");
  const kraj = (kod: number, ...t: string[]) => { console.log(t.join("\n")); process.exitCode = kod; };
  if (!existsSync(join(mapa, "package.json"))) kraj(2, `U mapi ${mapa} nema Alda. Upotreba: node izvornost.ts <mapa s Aldom>`);
  else if (!KLJUCEVI.length) kraj(2, "Izdanja još nisu potpisana, pa se nema s čime usporediti.");
  else {
    console.log(`Ključ izdavača: ${KLJUCEVI.map(otisakKljuca).join(", ")}`);
    const npm = (cwd: string, ...a: string[]) => execFileSync("npm", a, { cwd, stdio: ["ignore", "ignore", "inherit"], shell: process.platform === "win32", env: { ...process.env, NODE_ENV: "" } });
    try {
      const n = provjeri(mapa, { izvor: IZVOR, kljucevi: KLJUCEVI, javi: (t) => console.log(t), pripremi: (m) => { npm(m, "ci", "--ignore-scripts", "--no-audit", "--no-fund"); npm(m, "run", "build"); } });
      if (!n) kraj(2, "U izvorniku nema ispravno potpisanog izdanja. Ne koristite ovu kopiju dok to ne razjasnite s izdavačem.");
      else if (n.datoteke.length) kraj(1, `\nNIJE JEDNAKO izdanju ${n.izdanje.oznaka}. Razlika: ${n.datoteke.length}`, ...n.datoteke.slice(0, 50).map((f) => `  ${f}`), ...(n.datoteke.length > 50 ? ["  …"] : []));
      else kraj(0, `\nJEDNAKO potpisanom izdanju ${n.izdanje.oznaka} (${n.izdanje.commit}).`, ...(n.najnovije.oznaka === n.izdanje.oznaka ? [] : [`Postoji novije izdanje: ${n.najnovije.oznaka}.`]));
    } catch (e) { kraj(2, `Provjera nije dovršena: ${(e as Error).message.split("\n")[0]}`); }
  }
}
