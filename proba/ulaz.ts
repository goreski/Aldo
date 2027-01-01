import "../web/src/stil.css";

const radnik = new Worker(new URL("./radnik.ts", import.meta.url), { type: "module" });
const cekaju = new Map<number, (d: Dio) => void>();
type Dio = { id: number; status?: number; zaglavlja?: [string, string][]; dio?: Uint8Array<ArrayBuffer>; kraj?: true };
let zadnji = 0;

const mreza = window.fetch.bind(window);
async function pitaj(put: string, o: RequestInit = {}): Promise<Response> {
  const id = ++zadnji, tijelo = o.body instanceof Blob ? await o.body.arrayBuffer() : (o.body as string | undefined) ?? undefined;
  return new Promise((gotovo, prekini) => {
    let izvor: ReadableStreamDefaultController<Uint8Array>;
    const sadrzaj = new ReadableStream<Uint8Array>({ start(k) { izvor = k; }, cancel() { cekaju.delete(id); } });
    o.signal?.addEventListener("abort", () => { if (!cekaju.delete(id)) return; try { izvor.error(o.signal!.reason); } catch { } prekini(o.signal!.reason); });
    if (o.signal?.aborted) return prekini(o.signal.reason);
    cekaju.set(id, (d) => {
      if (d.status) gotovo(new Response(d.status === 204 || d.status === 304 ? null : sadrzaj, { status: d.status, headers: d.zaglavlja }));
      else if (d.dio) izvor.enqueue(d.dio);
      else { cekaju.delete(id); izvor.close(); }
    });
    radnik.postMessage({ id, put, metoda: o.method ?? "GET", zaglavlja: Object.fromEntries(new Headers(o.headers)), tijelo });
  });
}
const nasa = (put: string | null | undefined): put is string => !!put?.startsWith("/api/");
window.fetch = (put, o) => (typeof put === "string" && nasa(put) ? pitaj(put, o) : mreza(put, o));

document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest?.("a"), put = a?.getAttribute("href");
  if (!nasa(put)) return;
  e.preventDefault();
  void pitaj(put).then(async (r) => {
    const url = URL.createObjectURL(await r.blob()), p = document.createElement("a"), naziv = /filename\*=UTF-8''([^;]+)/.exec(r.headers.get("content-disposition") ?? "")?.[1];
    p.href = url;
    p.download = a!.download || (naziv ? decodeURIComponent(naziv) : "aldo");
    p.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
});
new MutationObserver(() => {
  for (const s of document.querySelectorAll<HTMLImageElement>('img[src^="/api/"]')) {
    const put = s.getAttribute("src")!;
    s.removeAttribute("src");
    void pitaj(put).then(async (r) => { if (r.ok) s.src = URL.createObjectURL(await r.blob()); });
  }
}).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });

const hrvatski = /^(hr|bs|sr)/i.test(navigator.language);
const poruka = (hr: string, en: string, jeGreska = false) => {
  const p = document.createElement("p");
  p.textContent = hrvatski ? hr : en;
  p.setAttribute("role", jeGreska ? "alert" : "status");
  if (jeGreska) p.className = "greska";
  const ulaz = document.createElement("main"), kartica = document.createElement("div");
  ulaz.className = "ulaz";
  kartica.className = "kartica";
  kartica.append(p);
  ulaz.append(kartica);
  document.getElementById("app")!.replaceChildren(ulaz);
  return kartica;
};
const ispocetka = () => radnik.postMessage("ispocetka");
window.addEventListener("aldo-ispocetka", ispocetka);

let otvoreno = false;
radnik.onmessage = ({ data }: MessageEvent<Dio | { stanje: string }>) => {
  if (!("stanje" in data)) return void cekaju.get(data.id)?.(data);
  if (data.stanje === "ceka") poruka("Proba je već otvorena u drugoj kartici. Zatvorite je, pa će se nastaviti ovdje.", "The demo is already open in another tab. Close it to continue here.");
  if (data.stanje === "otvara") poruka("Aldo se otvara…", "Opening Aldo…");
  if (data.stanje === "priprema") poruka("Aldo priprema testnu tvrtku. To traje nekoliko sekundi, i samo prvi put.", "Aldo is preparing a sample company. This takes a few seconds, and only the first time.");
  if (data.stanje === "obrisano") location.reload();
  if (data.stanje === "greska") {
    const g = document.createElement("button");
    g.className = "go";
    g.textContent = hrvatski ? "Počni ispočetka" : "Start over";
    g.onclick = ispocetka;
    poruka("Proba se ne može otvoriti. Ako ste je već koristili, počnite ispočetka. Inače pokušajte u drugom pregledniku.", "The demo cannot be opened. If you have used it before, start over. Otherwise try another browser.", true).append(g);
  }
  if (data.stanje === "spremno" && !otvoreno) {
    otvoreno = true;
    document.getElementById("app")!.replaceChildren();
    void import("../web/src/main.tsx");
  }
};
radnik.onerror = () => { if (!otvoreno) radnik.onmessage!({ data: { stanje: "greska" } } as MessageEvent); };
