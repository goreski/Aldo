import { eposlovanje } from "./eposlovanje.ts";
import { mer } from "./mer.ts";
import type { Posrednik } from "./posrednik.ts";

export const POSREDNICI: Record<string, Posrednik> = { mer, eposlovanje };
