export interface IzvorTecaja {
  naziv: string;
  dohvati(valuta: string, dan: string): Promise<number | null>;
}

export const mreza = { dohvati: (url: string): Promise<Response> => fetch(url, { redirect: "error", signal: AbortSignal.timeout(15_000), headers: { accept: "application/json" } }) };
