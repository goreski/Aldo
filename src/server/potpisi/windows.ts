import { spawn } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { Prekrsaj } from "../../knjige.ts";
import { sha256 } from "./cms.ts";
import { der, niz } from "./der.ts";
import { type NacinPotpisa, racunalo } from "./potpis.ts";

export const windows = { program: "powershell.exe", rok: 180_000 };

const UVOD = `$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$u = [Console]::In.ReadToEnd() | ConvertFrom-Json
$m = New-Object System.Security.Cryptography.X509Certificates.X509Store('My', 'CurrentUser')
$m.Open('ReadOnly')
`;
const POPIS = `${UVOD}foreach ($c in $m.Certificates) {
  if (-not $c.HasPrivateKey) { continue }
  $l = New-Object System.Security.Cryptography.X509Certificates.X509Chain
  $l.ChainPolicy.RevocationMode = 'NoCheck'
  [void]$l.Build($c)
  $svi = @([Convert]::ToBase64String($c.RawData))
  foreach ($e in $l.ChainElements) { if ($e.Certificate.Thumbprint -ne $c.Thumbprint) { $svi += [Convert]::ToBase64String($e.Certificate.RawData) } }
  [Console]::Out.WriteLine($svi -join ' ')
}`;
const POTPIS = `${UVOD}$c = $m.Certificates | Where-Object { $_.Thumbprint -eq $u.otisak } | Select-Object -First 1
if (-not $c) { [Console]::Out.WriteLine('nema'); exit }
$h = [Convert]::FromBase64String($u.sazetak)
$k = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($c)
if ($k) { $p = $k.SignHash($h, [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1) }
else { $p = [System.Security.Cryptography.X509Certificates.ECDsaCertificateExtensions]::GetECDsaPrivateKey($c).SignHash($h) }
[Console]::Out.WriteLine([Convert]::ToBase64String($p))`;

function pokreni(skripta: string, ulaz: object): Promise<string> {
  return new Promise((uspjeh, greska) => {
    const p = spawn(windows.program, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(skripta, "utf16le").toString("base64")], { timeout: windows.rok }), izlaz: Buffer[] = [], greske: Buffer[] = [];
    p.stdout.on("data", (d: Buffer) => izlaz.push(d));
    p.stderr.on("data", (d: Buffer) => greske.push(d));
    p.stdin.on("error", () => {});
    p.on("error", greska);
    p.on("close", (kod, prekid) => {
      if (kod === 0) return uspjeh(Buffer.concat(izlaz).toString("utf8"));
      console.error("Windows nije potpisao:", Buffer.concat(greske).toString("utf8").slice(0, 2000));
      greska(new Prekrsaj("KN004", prekid ? "PIN nije upisan na vrijeme. Pokušajte ponovno" : "Potpis nije uspio. Provjerite je li kartica u čitaču i je li PIN ispravan"));
    });
    p.stdin.end(JSON.stringify(ulaz));
  });
}

export const izWindowsa: NacinPotpisa = {
  naziv: "Kartica, USB ili certifikat u Windowsu",
  opis: "Finin i Certilijin certifikat na kartici ili USB-u te osobna iskaznica. Priključite uređaj prije traženja. PIN upisujete u prozor koji otvori Windows, a može se otvoriti iza preglednika.",
  dostupan: () => racunalo.sustav === "win32" && racunalo.samoOvo,
  polja: [],
  uzPotpis: [],
  async pronadji() {
    return (await pokreni(POPIS, {})).split(/\r?\n/).filter((r) => r.trim()).map((r) => ({ lanac: r.trim().split(" ").map((c) => new X509Certificate(Buffer.from(c, "base64"))), pristup: {} }));
  },
  async potpisi({ certifikat }, podaci) {
    const r = (await pokreni(POTPIS, { otisak: certifikat.fingerprint.replaceAll(":", ""), sazetak: Buffer.from(sha256(podaci)).toString("base64") })).trim();
    if (r === "nema") throw new Prekrsaj("KN004", "Windows ne vidi taj certifikat. Priključite karticu ili USB i pokušajte ponovno");
    const p = Buffer.from(r, "base64");
    return certifikat.publicKey.asymmetricKeyType === "ec" ? uDer(p) : new Uint8Array(p);
  },
};

function uDer(p: Uint8Array): Uint8Array {
  const cijeli = (b: Uint8Array) => { let i = 0; while (i < b.length - 1 && !b[i]) i++; const x = b.subarray(i); return der(0x02, x[0]! & 0x80 ? Uint8Array.of(0) : new Uint8Array(), x); };
  return niz(cijeli(p.subarray(0, p.length / 2)), cijeli(p.subarray(p.length / 2)));
}
