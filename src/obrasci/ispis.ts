import type { SKRSContext2D } from "@napi-rs/canvas";
import { crtez, noviPapir, slovo } from "./papir.ts";

export type Element =
  | { v: "t"; x: number; y: number; t: string; vel: number; tezina: number; boja: string; d?: number; z?: boolean; s?: number }
  | { v: "r"; x: number; y: number; w: number; h: number; boja: string }
  | { v: "p"; p: string; m: [number, number, number, number, number, number]; boja: string };

export async function ispisPdf(naslov: string, stranice: Element[][]): Promise<Uint8Array> {
  const papir = await noviPapir({ naslov, pismo: "Geist" }), Put = await crtez();
  const nacrtaj = (c: SKRSContext2D, e: Element) => {
    c.fillStyle = e.boja;
    if (e.v === "r") c.fillRect(e.x, e.y, e.w, e.h);
    else if (e.v === "p") { c.save(); c.transform(...e.m); c.fill(new Put(e.p)); c.restore(); }
    else { c.font = slovo("Geist", e.vel, e.tezina); c.letterSpacing = `${e.s ?? 0}px`; c.fontVariantNumeric = e.z ? "tabular-nums" : "normal"; c.textAlign = e.d === undefined ? "left" : "right"; c.fillText(e.t, e.d ?? e.x, e.y); c.textAlign = "left"; }
  };
  for (const s of stranice) papir.nova().crtaj((c) => { for (const e of s) nacrtaj(c, e); });
  return papir.stranice(naslov).pdf();
}
