export function pratiGreske(): void {
  document.addEventListener("invalid", (e) => (e.target as Element).setAttribute("data-greska", ""), true);
  document.addEventListener("submit", (e) => { for (const p of (e.target as Element).querySelectorAll("[data-greska]")) p.removeAttribute("data-greska"); }, true);
}
