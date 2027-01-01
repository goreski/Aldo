export interface VideoVodic { naziv: string; adresa: string | null }
export const VIDEI: Record<string, VideoVodic> = {
  dividende: { naziv: "Kako prijaviti porez na dividendu iz inozemstva", adresa: "https://youtu.be/SSiibFHYHZY" },
  dobici: { naziv: "Kako prijaviti porez na kriptovalute iz više aplikacija", adresa: "https://youtu.be/5xNLi-p3S0M" },
};
export const ADRESA_VIDEA = /^https:\/\/youtu\.be\/[\w-]{11}$/;
