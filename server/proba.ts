import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ovdje = import.meta.dirname, compose = ["compose"], sqlite = process.argv[2] === "sqlite", SPREMISTA = ["aldo-podaci", "aldo-baza"];
const docker = (...a: string[]) => execFileSync("docker", a, { encoding: "utf8", cwd: ovdje, stdio: ["ignore", "pipe", "ignore"] });
const provjeri = (uvjet: unknown, sto: string) => { if (!uvjet) throw new Error(`Nije prošlo: ${sto}`); console.log(`✓ ${sto}`); };
const PRIJE = process.env.COMPOSE_FILE ??= "compose.yml:proba.yml";
const spremista = () => docker("volume", "ls", "-q", "-f", "name=^aldo-(podaci|baza)$").split("\n").filter(Boolean).sort();
if (existsSync(join(ovdje, ".env")) || spremista().length) throw new Error("Na ovom računalu već postoji Aldo. Proba bi obrisala njegove podatke, pa ne radi.");

let ispis = "";
const postavi = (...mogucnosti: string[]) => {
  ispis = execFileSync("sh", [join(ovdje, "postavi.sh"), "--nadogradnja", "ne", ...mogucnosti], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  return /#\/postavljanje\/(\S+)/.exec(ispis)?.[1];
};
let kolacic = "";
function zovi(put: string, tijelo?: object | Buffer, dodatno: Record<string, string> = {}): Promise<{ status: number; tip: string; sadrzaj: Buffer; json: () => any }> {
  const b = tijelo && (Buffer.isBuffer(tijelo) ? tijelo : Buffer.from(JSON.stringify(tijelo)));
  return new Promise((gotovo, greska) => {
    const z = request(`https://localhost/api/v1${put}`, { method: b ? "POST" : "GET", ca: readFileSync(join(ovdje, "aldo-certifikat.crt")), headers: { cookie: kolacic, ...(b && { "content-type": Buffer.isBuffer(tijelo) ? "application/octet-stream" : "application/json", "content-length": b.length }), ...dodatno } }, async (o) => {
      const dijelovi: Buffer[] = [];
      for await (const d of o) dijelovi.push(d);
      const sadrzaj = Buffer.concat(dijelovi), c = o.headers["set-cookie"]?.[0]?.split(";")[0];
      if (c) kolacic = c;
      gotovo({ status: o.statusCode!, tip: o.headers["content-type"] ?? "", sadrzaj, json: () => JSON.parse(sadrzaj.toString()) });
    });
    z.on("error", greska);
    z.end(b);
  });
}
const PDF = Buffer.from(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj
4 0 obj<</Length 42>>stream
BT /F 24 Tf 20 100 Td (Proba Alda) Tj ET  
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>`);
const LOZINKA = "Lozinka za probu 1", ZA_KOPIJU = "sedam plavih čamaca", NOVA = "tri zelena bicikla", prijava = { korisnickoIme: "proba", lozinka: LOZINKA };

try {
  const mogucnosti = sqlite ? ["--baza", "sqlite", "localhost"] : ["localhost"], kod = postavi(...mogucnosti);
  provjeri(kod, "postavljanje ispiše poveznicu za administratora");
  provjeri((await zovi("/postavljanje", { kod, ime: "Proba", ...prijava })).status === 200 && kolacic.startsWith("__Host-aldo="), "administrator je izrađen preko HTTPS-a");
  const [t] = (await zovi("/tvrtke")).json(), dokumenti = `/tvrtke/${t.id}/dokumenti`;
  const { dokumentId } = (await zovi(`${dokumenti}?naziv=proba.pdf`, PDF)).json(), slika = await zovi(`${dokumenti}/${dokumentId}/slika/1`);
  provjeri(slika.tip === "image/jpeg" && slika.sadrzaj.length > 1000, "PDF se prikazuje");
  provjeri(!(await zovi("/sjednica")).json().izvornost, "podnožje ne javlja da je verzija nepoznata");

  const { zeton } = (await zovi("/kopija", { mojaLozinka: LOZINKA, lozinka: ZA_KOPIJU })).json(), kopija = (await zovi(`/preuzimanja/${zeton}`)).sadrzaj;
  provjeri(kopija.toString("latin1", 0, 21) === "age-encryption.org/v1", "kopija je zaključana");
  docker(...compose, "down", "-v");
  provjeri(spremista().length === (sqlite ? 1 : 2), "podaci ostaju i nakon docker compose down -v");
  docker("volume", "rm", ...spremista());

  const novi = postavi(...mogucnosti);
  provjeri(novi && novi !== kod, "novi server kreće prazan");
  const vraceno = await zovi("/postavljanje/kopija", kopija, { "x-aldo-kod": novi!, "x-aldo-lozinka": encodeURIComponent(ZA_KOPIJU) });
  provjeri(vraceno.status === 200 && !vraceno.json().neispravni.length, `kopija od ${kopija.length} bajtova je vraćena`);
  provjeri((await zovi("/prijava", prijava)).status === 200, "prijava radi kao na starom računalu");
  provjeri((await zovi(`${dokumenti}/${dokumentId}`)).sadrzaj.equals(PDF), "dokument je preseljen");
  provjeri(!postavi(), "ponovno pokretanje više ne nudi izradu administratora");
  docker(...compose, "restart", "aldo");
  docker(...compose, "up", "-d", "--wait");
  provjeri((await zovi("/tvrtke")).json().some((x: { id: string }) => x.id === t.id), "nakon ponovnog pokretanja podaci i prijava su ostali");
  const obnova = /#\/obnova\/(\S+)/.exec(docker(...compose, "exec", "-T", "aldo", "node", "src/obnovi.ts"))?.[1];
  provjeri((await zovi("/obnova", { kod: obnova!, korisnickoIme: "proba", lozinka: NOVA })).status === 200 && (await zovi("/prijava", { ...prijava, lozinka: NOVA })).status === 200, "pristup se obnavlja naredbom na serveru");
  const baza = async () => (await zovi("/o-aplikaciji")).json().sustav.baza as string;
  provjeri((await baza()).startsWith(sqlite ? "SQLite" : "PostgreSQL"), `baza je ${await baza()}`);
  provjeri((await zovi("/baza")).json().mijenja === "server", "na ekranu se baza samo vidi, a mijenja je naredba na serveru");
  if (sqlite) {
    provjeri(!postavi("--baza", "postgres") && (await baza()).startsWith("PostgreSQL"), "prelazak na PostgreSQL");
    provjeri((await zovi(`${dokumenti}/${dokumentId}`)).sadrzaj.equals(PDF) && (await zovi("/tvrtke")).json().length > 0, "podaci i prijava su preseljeni");
    provjeri(!postavi() && (await baza()).startsWith("PostgreSQL"), "nova verzija ostaje na PostgreSQL-u");
  }
  if (!sqlite) {
    process.env.COMPOSE_FILE += ":proba-domena.yml";
    process.env.DOMENA_VODI = "drugi.proba.hr";
    postavi("aldo.proba.hr");
    provjeri(ispis.includes("certifikat za aldo.proba.hr još nije izdan"), "kad domena ne vodi na server, piše što treba ispraviti");
    delete process.env.DOMENA_VODI;
    postavi();
    provjeri(ispis.includes("Aldo radi na https://aldo.proba.hr/"), "domena sama dobije certifikat");

    process.env.COMPOSE_FILE = PRIJE;
    const radno = mkdtempSync(join(tmpdir(), "aldo-nadogradnja-")), izvor = join(radno, "izvor"), server = join(radno, "aldo");
    const git = (mapa: string, ...a: string[]) => execFileSync("git", ["-c", "user.name=proba", "-c", "user.email=proba@example.invalid", ...a], { cwd: mapa, encoding: "utf8" }).trim();
    const nadogradi = () => { try { return execFileSync("sh", [join(server, "server/nadogradi.sh")], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }); } catch (e) { return (e as { stdout: string }).stdout; } };
    const radi = () => execFileSync("docker", ["compose", "exec", "-T", "aldo", "tail", "-n", "1", "src/namizje.ts"], { cwd: join(server, "server"), encoding: "utf8" }).trim();
    try {
      git(ovdje, "clone", "--quiet", "--no-hardlinks", join(ovdje, ".."), izvor);
      git(izvor, "checkout", "--quiet", "-B", "main");
      execFileSync("sh", [join(izvor, "server/paket.sh"), join(radno, "Aldo-Server.tar.gz")]);
      execFileSync("tar", ["-xzf", "Aldo-Server.tar.gz"], { cwd: radno });
      provjeri(git(server, "remote", "get-url", "origin").startsWith("https://github.com/") && git(server, "status", "--porcelain") === "", "paket za server je cijel i vodi na pravi repozitorij");
      git(server, "remote", "set-url", "origin", izvor);
      execFileSync("cp", [join(ovdje, ".env"), join(server, "server/.env")]);
      execFileSync("sh", [join(server, "server/postavi.sh"), "localhost"], { stdio: ["ignore", "ignore", "inherit"] });
      provjeri(nadogradi().includes("Nema nove verzije"), "bez nove verzije ništa se ne mijenja");
      const kod = join(izvor, "src/namizje.ts");
      appendFileSync(kod, "// nova\n");
      git(izvor, "commit", "--quiet", "-am", "nova");
      provjeri(nadogradi().includes("Aldo je nadograđen") && radi() === "// nova", "nova verzija postavi se sama");
      writeFileSync(kod, `throw new Error("pokvareno");\n${readFileSync(kod, "utf8")}// pokvarena\n`);
      git(izvor, "commit", "--quiet", "-am", "pokvarena");
      provjeri(nadogradi().includes("pa radi stara") && radi() === "// nova", "kad se nova ne pokrene, vrati se stara");
      provjeri(nadogradi().includes("već se nije pokrenula"), "neispravna verzija ne pokušava se ponovno");
    } finally {
      try { execFileSync("sh", [join(server, "server/postavi.sh"), "--nadogradnja", "ne"], { stdio: "ignore" }); } catch { }
      execFileSync("docker", ["compose", "down"], { cwd: join(server, "server"), stdio: "ignore" });
      rmSync(radno, { recursive: true, force: true });
    }
  }
} catch (e) {
  try { console.error(docker(...compose, "logs", "--tail", "50")); } catch { }
  try { console.error(docker("ps", "-a"), execFileSync("sudo", ["-n", "ss", "-ltnp"], { encoding: "utf8" })); } catch { }
  throw e;
} finally {
  try { docker(...compose, "down", "-v"); } catch { }
  docker("volume", "rm", "-f", ...SPREMISTA);
  execFileSync("rm", ["-f", join(ovdje, ".env"), join(ovdje, "aldo-certifikat.crt")]);
}
