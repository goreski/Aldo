import type { Posta } from "./posta.ts";
import { smtp } from "./smtp.ts";

export const POSTE: Record<string, Posta> = { smtp };
