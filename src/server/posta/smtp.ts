import { createTransport } from "nodemailer";
import { z } from "zod";
import { Prekrsaj } from "../../knjige.ts";
import type { Posta, Pristup } from "./posta.ts";

const LOKALNI = new Set(["localhost", "127.0.0.1", "::1"]);

function veza({ posluzitelj, vrata, korisnik, lozinka }: Pristup) {
  const port = Number(vrata);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Prekrsaj("KN004", "Vrata poslužitelja za poštu moraju biti broj, najčešće 465 ili 587");
  return createTransport({
    host: posluzitelj, port, secure: port === 465,
    requireTLS: !LOKALNI.has(posluzitelj!),
    ...(korisnik ? { auth: { user: korisnik, pass: lozinka ?? "" } } : {}),
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
    disableFileAccess: true, disableUrlAccess: true,
  });
}

export const smtp: Posta = {
  naziv: "SMTP, bilo koji pružatelj",
  polja: [
    { ime: "posluzitelj", naziv: "Poslužitelj za slanje (SMTP)" },
    { ime: "vrata", naziv: "Vrata (port)", zadano: "465" },
    { ime: "posiljatelj", naziv: "Adresa s koje se šalje" },
    { ime: "korisnik", naziv: "Korisničko ime za poštu", neobvezno: true },
    { ime: "lozinka", naziv: "Lozinka za poštu", tajno: true, neobvezno: true },
  ],
  async provjeri(p) {
    if (!z.email().safeParse(p.posiljatelj).success) throw new Prekrsaj("KN004", "Adresa s koje se šalje nije ispravna");
    const v = veza(p);
    try { await v.verify(); } finally { v.close(); }
  },
  async posalji(p, { prima, predmet, tekst }) {
    const v = veza(p);
    try { await v.sendMail({ from: { name: "Aldo", address: p.posiljatelj! }, to: { name: "", address: prima }, subject: predmet, text: tekst }); } finally { v.close(); }
  },
};
