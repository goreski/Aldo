import { expect, test } from "vitest";
import { eposta, konto, oib, tekst } from "../src/server/radnja.ts";
import { smijeUrediti } from "../web/src/razmaci.ts";

test("razmaci oko upisa uklanjaju se prije provjere", () => {
  expect(oib.parse(" 12345678903\t")).toBe("12345678903");
  expect(eposta.parse("\u00a0ana@primjer.hr \n")).toBe("ana@primjer.hr");
  expect(konto.parse({ broj: "1000 ", naziv: " Žiro  račun " })).toEqual({ broj: "1000", naziv: "Žiro  račun" });
  expect(tekst(10).safeParse("   ").success).toBe(false);
  expect(eposta.safeParse("ana @primjer.hr").error!.issues[0]!.message).toBe("E-adresa nije ispravna");
});

test("lozinka i pretraga ostaju kako su upisane", () => {
  const p = (type: string, autocomplete = "", readOnly = false) => smijeUrediti({ type, autocomplete, readOnly });
  expect([p("text"), p("email"), p("textarea")]).toEqual([true, true, true]);
  expect([p("password"), p("text", "current-password"), p("text", "new-password"), p("search"), p("text", "", true)]).toEqual([false, false, false, false, false]);
});
