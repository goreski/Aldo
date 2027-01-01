import { MessageChannel, type MessagePort, receiveMessageOnPort, Worker } from "node:worker_threads";
import type { Odgovor, Zahtjev } from "./radnik.ts";

export class GreskaBaze extends Error {
  readonly kod: string | null;
  readonly errcode: number;
  constructor(poruka: string, kod: string | null) {
    super(poruka);
    this.kod = kod;
    this.errcode = SQLITE[kod ?? ""] ?? 1;
  }
}
const SQLITE: Record<string, number> = { "23503": 787, "23505": 2067, "23514": 275, "23502": 1299, "22P02": 3091, "22003": 3091, "42804": 3091, "53100": 13 };

let radnik: { signal: Int32Array; vrata: MessagePort } | undefined, sljedeca = 1;
function posalji(z: Zahtjev): Extract<Odgovor, { redovi: unknown }> {
  if (!radnik) {
    const { port1, port2 } = new MessageChannel(), signal = new Int32Array(new SharedArrayBuffer(4));
    const w = new Worker(new URL("./radnik.ts", import.meta.url), { workerData: { signal, vrata: port2 }, transferList: [port2] });
    w.unref();
    port1.unref();
    radnik = { signal, vrata: port1 };
  }
  const { signal, vrata } = radnik;
  const prije = Atomics.load(signal, 0), ovaj = (prije + 1) | 0;
  vrata.postMessage(z);
  while (Atomics.load(signal, 0) !== ovaj) Atomics.wait(signal, 0, prije);
  const o = receiveMessageOnPort(vrata)!.message as Odgovor;
  if ("greska" in o) throw new GreskaBaze(o.greska, o.kod);
  return o;
}

export class Veza {
  readonly #id = sljedeca++;
  readonly #url: string;
  readonly #pocetak: (v: Veza) => void;
  #spojena = false;
  #shema = "";
  #zatvorena = false;
  transakcija = false;

  constructor(url: string, pocetak: (v: Veza) => void = () => {}) {
    this.#url = url;
    this.#pocetak = pocetak;
    this.#spoji();
  }

  #spoji(): void {
    try { posalji({ id: this.#id, sto: "spoji", url: this.#url }); } catch (e) { throw new GreskaBaze(`PostgreSQL nije dostupan: ${(e as Error).message}`, (e as GreskaBaze).kod); }
    this.#spojena = true;
    this.#shema = "";
    this.transakcija = false;
    this.#pocetak(this);
  }

  upit(sql: string, parametri: unknown[] | null = null, shema?: string): { redovi: Record<string, unknown>[]; promjena: number } {
    if (this.#zatvorena) throw new Error("Baza je zatvorena");
    if (!this.#spojena) this.#spoji();
    if (shema && shema !== this.#shema) {
      if (this.transakcija) throw new Error(`U tijeku je promjena u ${this.#shema}, pa se ${shema} ne može otvoriti`);
      this.#izvrsi(`set search_path to ${citat(shema)}, aldo_sqlite`, null);
      this.#shema = shema;
    }
    return this.#izvrsi(sql, parametri);
  }

  #izvrsi(sql: string, parametri: unknown[] | null) {
    try { return posalji({ id: this.#id, sto: "upit", sql, parametri }); } catch (e) {
      if (/^(08|57P)/.test((e as GreskaBaze).kod ?? "") || /Connection terminated|not queryable/.test((e as Error).message)) { this.#spojena = false; this.transakcija = false; }
      throw e;
    }
  }

  zatvori(): void { this.#zatvorena = true; if (this.#spojena) posalji({ id: this.#id, sto: "zatvori" }); this.#spojena = false; }
}

export const citat = (naziv: string) => `"${naziv.replaceAll('"', '""')}"`;
