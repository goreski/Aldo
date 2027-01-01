import { useSyncExternalStore } from "react";

let traje = false;
const slusaci = new Set<() => void>();
const postavi = (t: boolean) => { traje = t; for (const s of slusaci) s(); };
addEventListener("beforeprint", () => postavi(true));
addEventListener("afterprint", () => postavi(false));

export async function zaIspis<T>(posao: () => Promise<T>): Promise<T> {
  postavi(true);
  await new Promise((r) => setTimeout(r));
  try { return await posao(); } finally { postavi(false); }
}
export const useIspisuje = () => useSyncExternalStore((s) => { slusaci.add(s); return () => slusaci.delete(s); }, () => traje);
