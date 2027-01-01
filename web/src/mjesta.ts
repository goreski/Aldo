interface Mjesto { put: string; naziv: string; klijent: string; pomak: number; stanje: Map<string, unknown> }

export class Mjesta {
  trenutno = 0;
  #prvo = 0;
  #zamjena = false;
  readonly #sva = new Map<number, Mjesto>();

  stigni(oznaka: number | undefined, put: string, pomak = 0): number {
    const staro = this.#sva.get(this.trenutno), n = oznaka ?? (this.#sva.size && !this.#zamjena ? this.trenutno + 1 : this.trenutno);
    if (staro) staro.pomak = pomak;
    if (oznaka === undefined) for (const k of [...this.#sva.keys()]) if (k >= n) this.#sva.delete(k);
    if (this.#sva.get(n)?.put !== put) this.#sva.set(n, { put, naziv: "", klijent: "", pomak: 0, stanje: new Map() });
    this.#zamjena = false;
    this.trenutno = n;
    return this.#sva.get(n)!.pomak;
  }
  zamijeni(): void { this.#zamjena = true; }
  nazovi(naziv: string, klijent: string): void { const m = this.#sva.get(this.trenutno); if (m) Object.assign(m, { naziv, klijent }); }
  get imaPrije(): boolean { return this.trenutno > this.#prvo; }
  get prije(): Readonly<Mjesto> | undefined { return this.imaPrije ? this.#sva.get(this.trenutno - 1) : undefined; }
  get stanje(): Map<string, unknown> { return this.#sva.get(this.trenutno)!.stanje; }
  zaboravi(): void {
    const put = this.#sva.get(this.trenutno)?.put ?? "";
    this.#sva.clear();
    this.#prvo = this.trenutno;
    this.stigni(this.trenutno, put);
  }
}
