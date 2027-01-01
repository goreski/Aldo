import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, vi } from "vitest";

const alat = (name: string, opis = name) => ({ name, description: opis, inputSchema: { type: "object" }, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } });

test("novi alati rade i kad Claude drži stari popis", async () => {
  let popis = [alat("stanje")], radi = false;
  const aldo = createServer((z, o) => {
    if (!radi) return z.socket.destroy();
    let t = "";
    z.on("data", (d) => { t += d; });
    z.on("end", () => o.end(JSON.stringify(z.url === "/api/v1/alati" ? popis : { pozvan: z.url!.split("/").pop(), ulaz: JSON.parse(t) })));
  });
  await new Promise<void>((da) => aldo.listen(0, "127.0.0.1", da));
  const most = spawn(process.execPath, ["--import", "data:text/javascript,const s=Date.now;let p=0;Date.now=()=>s()+(p%2B=60000)", "dist-most/index.js"], { env: { ...process.env, ALDO_URL: `http://127.0.0.1:${(aldo.address() as AddressInfo).port}`, ALDO_KLJUC: "k" }, stdio: ["pipe", "pipe", "inherit"] });
  try {
    const cekaju = new Map<number, (x: any) => void>(), javljeno: string[] = [];
    let ostatak = "", id = 0;
    most.stdout.on("data", (d) => {
      const r = (ostatak + d).split("\n");
      ostatak = r.pop()!;
      for (const x of r.filter(Boolean)) { const m = JSON.parse(x); if (m.id) cekaju.get(m.id)?.(m.result); else javljeno.push(m.method); }
    });
    const rpc = (method: string, params: object = {}) => new Promise<any>((da) => { cekaju.set(++id, da); most.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`); });
    const zovi = async (name: string, args: object = {}) => { const r = await rpc("tools/call", { name, arguments: args }); return { greska: !!r.isError, ishod: r.isError ? r.content[0].text : JSON.parse(r.content[0].text), napomena: r.content[1]?.text as string | undefined }; };
    const imena = async () => (await rpc("tools/list")).tools.map((t: any) => t.name);
    expect((await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } })).capabilities.tools).toEqual({ listChanged: true });
    most.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');

    expect(await imena()).toEqual(["novi_alati"]);
    expect(await zovi("novi_alati")).toMatchObject({ greska: true, ishod: expect.stringContaining("Aldo se ne javlja") });
    radi = true;
    expect((await zovi("novi_alati")).ishod.alati).toEqual([{ ime: "stanje", opis: "stanje" }]);

    expect(await imena()).toEqual(["novi_alati", "stanje"]);
    expect(await zovi("stanje")).toEqual({ greska: false, ishod: { pozvan: "stanje", ulaz: {} }, napomena: undefined });
    expect((await zovi("novi_alati")).ishod.alati).toEqual([]);

    popis = [alat("stanje"), alat("izmjena_predlozi", "Predlaže izmjenu")];
    javljeno.length = 0;
    const { napomena } = await zovi("stanje");
    expect(napomena).toContain("Novi ili promijenjeni: izmjena_predlozi.");
    expect(napomena).toContain("ponovno pokrenuti aplikaciju Claude");
    await zovi("stanje");
    await vi.waitFor(() => expect(javljeno).toEqual(["notifications/tools/list_changed"]));
    expect((await zovi("novi_alati", { ime: "izmjena_predlozi" })).ishod).toEqual({ ime: "izmjena_predlozi", opis: "Predlaže izmjenu", ulaz: { type: "object" } });
    expect((await zovi("novi_alati", { ime: "izmjena_predlozi", ulaz: { a: 1 } })).ishod).toEqual({ pozvan: "izmjena_predlozi", ulaz: { a: 1 } });
    expect(await zovi("novi_alati", { ime: "nema" })).toMatchObject({ greska: true, ishod: "Taj alat ne postoji" });

    expect(await imena()).toContain("izmjena_predlozi");
    expect((await zovi("stanje")).napomena).toBeUndefined();
  } finally { most.kill(); aldo.close(); }
}, 20_000);
