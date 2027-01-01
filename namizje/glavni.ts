import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app, BrowserWindow, dialog, Menu, nativeTheme, Notification, shell, type UtilityProcess, utilityProcess } from "electron";
import electronUpdater from "electron-updater";
import { slobodno } from "../src/azuriranje.ts";
import { izdajKod } from "../src/obnova.ts";

const { autoUpdater } = electronUpdater, IZDANJA = "https://github.com/goreski/Aldo/releases/latest";
const hrvatski = () => /^(hr|bs|sr)/.test(app.getLocale()), t = (hr: string, en: string) => (hrvatski() ? hr : en);

app.setPath("userData", join((process.platform === "win32" && process.env.LOCALAPPDATA) || app.getPath("appData"), "Aldo"));
const mapa = app.getPath("userData"), podaci = process.env.ALDO_PODACI ?? join(mapa, "podaci"), zapis = join(mapa, "zapis.txt");
app.setAppUserModelId("io.github.goreski.aldo");
app.setPath("sessionData", join(mapa, "prozor"));

let prozor: BrowserWindow | null = null, server: UtilityProcess | null = null, gasi = false;

async function vrata(): Promise<number> {
  const prva = Number(process.env.ALDO_VRATA ?? 4180);
  for (let v = prva; v < prva + 20; v++) if (await slobodno(v, "127.0.0.1")) return v;
  throw new Error(t("Nema slobodnih vrata za Aldo.", "No free port for Aldo."));
}

async function pokreniServer(): Promise<string> {
  mkdirSync(podaci, { recursive: true });
  const v = await vrata(), dnevnik = createWriteStream(zapis);
  return new Promise((gotovo, greska) => {
    const s = server = utilityProcess.fork(join(app.getAppPath(), "src/namizje.ts"), [], {
      serviceName: "Aldo", stdio: "pipe", cwd: mapa,
      env: { ...process.env, ALDO_PODACI: podaci, ALDO_VRATA: String(v), ALDO_ADRESA: "127.0.0.1", ALDO_HTTPS: "" },
    });
    let kraj = "";
    for (const i of [s.stdout, s.stderr]) i?.on("data", (d: Buffer) => { dnevnik.write(d); kraj = (kraj + d).slice(-1500); });
    s.once("message", (p: { url: string; kod: string | null }) => gotovo(p.url + (p.kod ? `#/postavljanje/${p.kod}` : "")));
    s.once("exit", () => {
      server = null;
      const e = new Error(kraj.trim() || t("Aldo se neočekivano ugasio.", "Aldo stopped unexpectedly."));
      greska(e);
      if (!gasi) prekini(e);
    });
  });
}

function prekini(e: unknown): void {
  if (gasi) return;
  gasi = true;
  dialog.showErrorBox(t("Aldo ne može raditi", "Aldo cannot run"), `${e instanceof Error ? e.message : e}\n\n${t("Vaši podaci su u mapi", "Your data is in")}\n${podaci}\n\n${t("Zapis za podršku", "Log for support")}:\n${zapis}`);
  app.exit(1);
}

const ugasiServer = () => new Promise<void>((r) => {
  gasi = true;
  if (!server) return r();
  const s = server, rok = setTimeout(() => s.kill(), 5000);
  s.once("exit", () => { clearTimeout(rok); r(); });
  s.postMessage("ugasi");
});

const vani = (url: string) => { if (/^(https|mailto):/.test(url)) void shell.openExternal(url); };

function otvoriProzor(): BrowserWindow {
  const p = new BrowserWindow({
    width: 1360, height: 860, minWidth: 380, minHeight: 500, title: "Aldo", backgroundColor: nativeTheme.shouldUseDarkColors ? "#161618" : "#f3f3f6",
    ...(process.platform === "linux" && { icon: join(app.getAppPath(), "src/server/ikona.png") }),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  const w = p.webContents, isto = (url: string) => URL.parse(url)?.origin === URL.parse(w.getURL())?.origin;
  w.setWindowOpenHandler(({ url }) => {
    if (/^http/.test(url) && isto(url)) return { action: "allow", overrideBrowserWindowOptions: { width: 1100, height: 800, minWidth: 0, minHeight: 0, autoHideMenuBar: true } };
    vani(url);
    return { action: "deny" };
  });
  w.on("will-navigate", (d) => { if (!isto(d.url)) { d.preventDefault(); vani(d.url); } });
  w.session.setPermissionRequestHandler((_, dozvola, odgovori) => odgovori(dozvola === "clipboard-sanitized-write"));
  p.on("closed", () => { prozor = null; });
  return p;
}

const CEKANJE = () => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><title>Aldo</title><meta name="color-scheme" content="light dark"><style>
  body { margin: 0; height: 100vh; display: grid; place-content: center; font: 17px system-ui, sans-serif; color: #77777f; background: ${nativeTheme.shouldUseDarkColors ? "#161618" : "#f3f3f6"} }
</style><p role="status">${t("Otvaram Aldo", "Opening Aldo")}…</p>`)}`;

const samSeMijenja = process.platform !== "darwin";
const bezPitanja = process.platform === "win32" || (process.platform === "linux" && !!process.env.APPIMAGE);
const zamijeni = (tiho: boolean) => { app.releaseSingleInstanceLock(); autoUpdater.quitAndInstall(tiho, true); };
const pokusanaPut = join(mapa, "nova-verzija.txt");
let preuzeta: string | null = null;

async function provjeriVerziju(naZahtjev: boolean): Promise<void> {
  const pitaj = async (poruka: string, detalj: string, gumb: string) => prozor && (await dialog.showMessageBox(prozor, { type: "info", message: poruka, detail: detalj, buttons: [gumb, t("Kasnije", "Later")], defaultId: 0, cancelId: 1 })).response === 0;
  try {
    const n = await autoUpdater.checkForUpdates();
    if (!n?.isUpdateAvailable) {
      if (naZahtjev && prozor) await dialog.showMessageBox(prozor, { type: "info", message: t("Imate najnoviju verziju.", "You have the latest version."), detail: `Aldo ${app.getVersion()}` });
      return;
    }
    const verzija = n.updateInfo.version, nova = `Aldo ${verzija}`;
    if (!samSeMijenja) {
      if (await pitaj(t(`Izašao je ${nova}.`, `${nova} is available.`), t("Preuzmite ga i povucite u mapu Programi, preko postojećeg. Vaši podaci ostaju.", "Download it and drag it to Applications, over the existing one. Your data stays."), t("Preuzmi", "Download"))) vani(IZDANJA);
      return;
    }
    await autoUpdater.downloadUpdate();
    if (bezPitanja) {
      const prviPut = preuzeta !== verzija;
      preuzeta = verzija;
      if (prviPut && !naZahtjev && Notification.isSupported()) new Notification({ title: t(`${nova} je spreman`, `${nova} is ready`), body: t("Postavit će se sam kad zatvorite Aldo.", "It installs itself when you close Aldo.") }).show();
      if (!naZahtjev) return;
    }
    if (await pitaj(t(`${nova} je spreman.`, `${nova} is ready.`), t("Aldo će se ugasiti i otvoriti u novoj verziji. Vaši podaci ostaju. Prije toga spremite što ste započeli.", "Aldo will close and open in the new version. Your data stays. Save your work first."), t("Ponovno pokreni", "Restart"))) {
      await ugasiServer();
      zamijeni(true);
    }
  } catch (e) {
    console.error(e);
    if (naZahtjev) dialog.showErrorBox(t("Nova verzija ne može se provjeriti", "Cannot check for a new version"), (e as { statusCode?: number }).statusCode === 404 || /\b404\b/.test(String(e)) ? t("Izdanja Alda još nisu javna. Novu verziju dobit ćete od onoga tko vam je dao i ovu.", "Aldo releases are not public yet. You will get the new version from whoever gave you this one.") : t("Provjerite vezu s internetom i pokušajte ponovno.", "Check your internet connection and try again."));
  }
}

const NAJDULJE_PROVJERAVA = 4_000, NAJDULJE_PREUZIMA = 45_000;
async function nadogradiPriPokretanju(): Promise<boolean> {
  if (!bezPitanja) return false;
  const uRoku = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error("Nova verzija nije se javila na vrijeme")), ms))]);
  try {
    const n = await uRoku(autoUpdater.checkForUpdates(), NAJDULJE_PROVJERAVA);
    if (!n?.isUpdateAvailable) { rmSync(pokusanaPut, { force: true }); return false; }
    const verzija = n.updateInfo.version;
    if (existsSync(pokusanaPut) && readFileSync(pokusanaPut, "utf8") === verzija) return false;
    const pisi = (tekst: string) => void prozor?.webContents.executeJavaScript(`document.querySelector("p").textContent = ${JSON.stringify(tekst)}`).catch(() => {});
    const poruka = t(`Postavljam novu verziju ${verzija}`, `Installing the new version ${verzija}`);
    pisi(`${poruka}…`);
    autoUpdater.on("download-progress", ({ percent }) => { pisi(`${poruka}, ${Math.round(percent)} %`); prozor?.setProgressBar(percent / 100); });
    try { await uRoku(autoUpdater.downloadUpdate(), NAJDULJE_PREUZIMA); } finally {
      autoUpdater.removeAllListeners("download-progress");
      prozor?.setProgressBar(-1);
      pisi(`${t("Otvaram Aldo", "Opening Aldo")}…`);
    }
    pisi(t(`${poruka}. Aldo će se odmah ponovno otvoriti.`, `${poruka}. Aldo will reopen right away.`));
    writeFileSync(pokusanaPut, verzija);
    let krenula = true;
    autoUpdater.once("error", () => { krenula = false; });
    gasi = true;
    zamijeni(process.platform !== "win32");
    if (!krenula) app.requestSingleInstanceLock();
    return gasi = krenula;
  } catch (e) {
    console.error(e);
    return gasi = false;
  }
}

async function obnoviPristup(): Promise<void> {
  if (!prozor || !server) return;
  const { response } = await dialog.showMessageBox(prozor, {
    type: "question", message: t("Obnova pristupa administratora", "Restore administrator access"),
    detail: t("Služi kad ste ostali bez lozinke, ili bez mobitela i rezervnih kodova. Postavit ćete novu lozinku, a drugi korak prijave se isključuje. Podaci ostaju. Prije toga spremite što ste započeli.", "Use this if you have lost your password, or your phone and backup codes. You will set a new password, and the second sign-in step is turned off. Your data stays. Save your work first."),
    buttons: [t("Nastavi", "Continue"), t("Odustani", "Cancel")], defaultId: 1, cancelId: 1,
  });
  if (response !== 0) return;
  try { await prozor?.loadURL(new URL(`/?obnova=${Date.now()}#/obnova/${izdajKod(podaci)}`, prozor.webContents.getURL()).href); } catch (e) { dialog.showErrorBox(t("Obnova pristupa nije uspjela", "Access was not restored"), (e as Error).message); }
}

function izbornik(): void {
  const mac = process.platform === "darwin", crta = { type: "separator" } as const;
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Aldo", submenu: [
      { label: t("Otvori mapu s podacima", "Open data folder"), click: () => void shell.openPath(podaci) },
      { label: t("Provjeri novu verziju", "Check for updates"), click: () => void provjeriVerziju(true) },
      { id: "obnova", label: t("Obnovi pristup", "Restore access"), click: () => void obnoviPristup() },
      crta,
      ...(mac ? [{ label: t("Sakrij Aldo", "Hide Aldo"), role: "hide" } as const, crta] : []),
      { label: t("Izlaz", "Quit"), role: "quit" },
    ] },
    { label: t("Uredi", "Edit"), submenu: [
      { label: t("Poništi", "Undo"), role: "undo" }, { label: t("Ponovi", "Redo"), role: "redo" }, crta,
      { label: t("Izreži", "Cut"), role: "cut" }, { label: t("Kopiraj", "Copy"), role: "copy" }, { label: t("Zalijepi", "Paste"), role: "paste" }, { label: t("Označi sve", "Select all"), role: "selectAll" },
    ] },
    { label: t("Prikaz", "View"), submenu: [
      { label: t("Učitaj ponovno", "Reload"), role: "reload" }, crta,
      { label: t("Povećaj", "Zoom in"), role: "zoomIn" }, { label: t("Smanji", "Zoom out"), role: "zoomOut" }, { label: t("Stvarna veličina", "Actual size"), role: "resetZoom" }, crta,
      { label: t("Cijeli zaslon", "Full screen"), role: "togglefullscreen" },
    ] },
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (prozor?.isMinimized()) prozor.restore(); prozor?.focus(); });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (d) => {
    if (!server) return;
    d.preventDefault();
    void ugasiServer().then(() => app.quit());
  });
  void app.whenReady().then(async () => {
    izbornik();
    prozor = otvoriProzor();
    await prozor.loadURL(CEKANJE()).catch(() => {});
    if (app.isPackaged) {
      autoUpdater.autoDownload = false;
      autoUpdater.autoInstallOnAppQuit = bezPitanja;
      if (await nadogradiPriPokretanju()) return;
    }
    const url = await pokreniServer();
    await prozor?.loadURL(url);
    if (!app.isPackaged) return;
    void provjeriVerziju(false);
    setInterval(() => void provjeriVerziju(false), 24 * 3_600_000);
  }).catch(prekini);
}
