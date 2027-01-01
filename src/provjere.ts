export function ispravanOib(t: string): boolean {
  if (!/^\d{11}$/.test(t)) return false;
  let a = 10;
  for (const z of t.slice(0, 10)) a = (((a + Number(z)) % 10 || 10) * 2) % 11;
  return (11 - a) % 10 === Number(t[10]);
}

export function ispravanIban(t: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t) || (t.startsWith("HR") && t.length !== 21)) return false;
  const brojevi = (t.slice(4) + t.slice(0, 4)).replace(/[A-Z]/g, (s) => String(s.charCodeAt(0) - 55));
  return BigInt(brojevi) % 97n === 1n;
}
