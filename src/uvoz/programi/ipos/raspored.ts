import type { PozicijaKonta } from "../../../izvjestaji.ts";

const RASPORED = `
  010=aktiva:B.I.6 011=aktiva:B.I.1 014=aktiva:B.I.4 015=aktiva:B.I.5
  02=aktiva:B.II.1 023=aktiva:B.II.6 024=aktiva:B.II.7 03=aktiva:B.II.3 030=aktiva:B.II.2 032=aktiva:B.II.4 033=aktiva:B.II.6 034=aktiva:B.II.7
  04=aktiva:B.II.2 043=aktiva:B.II.6 044=aktiva:B.II.7 05=aktiva:B.II.8 050=aktiva:B.II.5 051=aktiva:B.II.5 055=aktiva:B.II.6 056=aktiva:B.II.7
  06=aktiva:B.III.10 060=aktiva:B.III.1 061=aktiva:B.III.3 062=aktiva:B.III.4 063=aktiva:B.III.7 064=aktiva:B.III.8 066=pasiva:A.III.3
  07=aktiva:B.IV.4 070=aktiva:B.IV.1 071=aktiva:B.IV.3
  110=aktiva:C.III.1 111=aktiva:C.III.3 112=aktiva:C.III.7 113=aktiva:C.III.8 114=pasiva:A.III.3
  122=aktiva:C.II.6 123=aktiva:C.II.1 124=aktiva:C.II.5 125=aktiva:C.II.6 126=aktiva:C.II.6 127=aktiva:C.II.6 128=aktiva:C.II.6
  13=aktiva:C.II.6 130=aktiva:C.II.4=pasiva:D.10 133=aktiva:C.II.4
  201=pasiva:D.12 211=pasiva:D.9 212=pasiva:D.9 214=pasiva:D.6
  225=pasiva:D.7 226=pasiva:D.5 23=pasiva:D.14=aktiva:C.II.6 230=pasiva:D.10=aktiva:C.II.4
  250=pasiva:C.1 251=pasiva:C.5 252=pasiva:C.6 254=pasiva:C.7 255=pasiva:C.8 256=pasiva:C.9 257=pasiva:C.5 280=pasiva:B.1 281=pasiva:B.2
  92=pasiva:A.IV 93=pasiva:A.III.5 930=pasiva:A.III.1 931=pasiva:A.III.2 932=pasiva:A.III.4
  421=rdg:II.3.c 422=rdg:II.5 425=rdg:II.3.b 426=rdg:II.3.b 427=rdg:II.3.c
  441=rdg:IV.6 444=rdg:IV.6 450=rdg:II.7.e 451=rdg:II.7.c 452=rdg:II.7.d 453=rdg:II.7.a 456=rdg:II.7.a
  470=rdg:IV.1 471=rdg:IV.2 472=rdg:IV.2 475=rdg:IV.4 476=rdg:IV.7 477=rdg:IV.7 478=rdg:IV.7 479=rdg:IV.7
  702=rdg:II.8 712=rdg:II.8
  740=rdg:III.1 741=rdg:III.2 7412=rdg:III.7 742=rdg:III.3 743=rdg:III.6 744=rdg:III.5 745=rdg:III.10
  755=rdg:I.3 765=rdg:I.3 77=rdg:I.5 772=rdg:III.10 78=rdg:I.5 823=rdg:XII`;

export const RASPORED_IPOS: PozicijaKonta[] = RASPORED.trim().split(/\s+/).map((x) => {
  const [konto, pozicija, suprotno] = x.split("=") as [string, string, string?];
  return { konto, pozicija, ...(suprotno && { suprotno }) };
});
