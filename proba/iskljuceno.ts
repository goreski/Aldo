const PUTOVI = [
  /^\/baza(\/|$)/, /^\/posta$/, /^\/ja\/eposta(\/|$)/, /^\/ja\/dvokorak\//, /^\/ja\/lozinka$/, /^\/veze$/, /^\/uvoz(\/|$)/, /^\/postavljanje(\/|$)/, /^\/odjava$/,
  /^\/tvrtke\/[^/]+\/(certifikat|posrednik|potpisi)$/, /^\/tvrtke\/[^/]+\/racuni\/izlazni\/(osvjezi|naplate|[^/]+\/(eracun|fiskaliziraj))$/,
];
export const iskljuceno = (put: string): boolean => PUTOVI.some((p) => p.test(put));
