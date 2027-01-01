export interface Mjesto {
  mjesto: string;
  postanskiBroj: string;
  posta?: string;
  opcina?: string;
}
export interface Ulica extends Mjesto { ulica: string }

export interface IzvorAdresa {
  naziv: string;
  stanje?(): string;
  mjesta(trazi: string, koliko: number): Promise<Mjesto[]>;
  ulice(trazi: string, gdje: string, koliko: number): Promise<Ulica[]>;
}
