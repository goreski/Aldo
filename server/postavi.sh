#!/bin/sh
set -eu
cd "$(dirname "$0")"
kraj() { echo "$*" >&2; exit 1; }

docker compose version >/dev/null 2>&1 || kraj "Nedostaje Docker s dodatkom Compose. Na Linuxu ga postavlja: curl -fsSL https://get.docker.com | sudo sh"
docker info >/dev/null 2>&1 || kraj "Docker ne radi ili ga ovaj korisnik ne smije pokretati. Pokušajte: sudo ./server/postavi.sh"

iz_env() { [ ! -f .env ] || sed -n "s/^$1=//p" .env; }
adresa='' baza='' nadogradnja=''
while [ $# -gt 0 ]; do
  case $1 in
    --baza) baza=${2:-}; [ $# -gt 1 ] || kraj "Uz --baza upišite postgres, sqlite ili postgres://korisnik:lozinka@server/baza"; shift ;;
    --nadogradnja) nadogradnja=${2:-}; case $nadogradnja in da|ne) ;; *) kraj "Uz --nadogradnja upišite da ili ne" ;; esac; shift ;;
    -*) kraj "Nepoznata mogućnost $1" ;;
    *) adresa=$1 ;;
  esac
  shift
done

[ -n "$nadogradnja" ] || nadogradnja=$(iz_env ALDO_NADOGRADNJA)
[ -n "$nadogradnja" ] || nadogradnja=da

stara=$(iz_env ALDO_DOMENA)
[ -n "$adresa" ] || adresa=$stara
if [ -z "$adresa" ]; then
  echo "Na kojoj će se adresi Aldo otvarati?"
  echo "  - domena koja vodi na ovaj server, na primjer aldo.mojured.hr"
  echo "  - ili samo u uredu: IP adresa ili ime servera, na primjer 192.168.1.10"
  printf "Adresa: "
  read -r adresa
fi
case $adresa in ''|*[!A-Za-z0-9.-]*|.*|-*) kraj "Upišite samo adresu, bez https:// i bez razmaka." ;; esac

if [ "$adresa" = "$stara" ]; then
  certifikat=$(iz_env ALDO_CERTIFIKAT)
else
  case $adresa in
    *.local|*.lan|*.home|*.internal|*.localhost|*.home.arpa) certifikat='"tls internal"' ;;
    *.*[A-Za-z]*) certifikat= ;;
    *) certifikat='"tls internal"' ;;
  esac
fi

url=$(iz_env ALDO_BAZA | tr -d "'") lozinka=$(iz_env ALDO_BAZA_LOZINKA) nova_lozinka=''
if [ -z "$baza" ]; then if [ -n "$url" ]; then baza=$url; elif [ -f .env ]; then baza=sqlite; else baza=postgres; fi; fi
case $baza in
  sqlite) [ -z "$url" ] || kraj "Podaci su u PostgreSQL-u. Za povratak na SQLite napravite sigurnosnu kopiju u Aldu, pa je vratite na novom serveru." ;;
  postgres|postgres://aldo:*@baza/aldo)
    if [ -z "$lozinka" ]; then lozinka=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n'); nova_lozinka=1; fi
    baza="postgres://aldo:$lozinka@baza/aldo" ;;
  postgres://*|postgresql://*) lozinka='' ;;
  *) kraj "Uz --baza upišite postgres, sqlite ili postgres://korisnik:lozinka@server/baza" ;;
esac
[ "$baza" != sqlite ] || baza=''

umask 077
{
  echo "ALDO_DOMENA=$adresa"
  echo '# "tls internal" je vlastiti certifikat, za rad unutar ureda. Prazno je javni certifikat.'
  echo "ALDO_CERTIFIKAT=$certifikat"
  echo '# Prazno je SQLite. Bazu mijenja ./server/postavi.sh --baza, koji i preseli podatke.'
  echo "ALDO_BAZA='$(printf %s "$baza" | tr -d "'")'"
  echo "ALDO_BAZA_LOZINKA=$lozinka"
  echo "ALDO_NADOGRADNJA=$nadogradnja"
  echo "COMPOSE_PROFILES=$([ -z "$lozinka" ] || echo postgres)"
} > .env.novi
mv .env.novi .env
umask 022

docker volume create aldo-podaci >/dev/null
if [ -n "$lozinka" ]; then
  docker volume create aldo-baza >/dev/null
  if [ -n "$nova_lozinka" ]; then
    docker compose up -d --wait --wait-timeout 120 baza || kraj "Baza se nije pokrenula. Razlog piše u: cd server && docker compose logs baza"
    docker compose exec -T baza psql -U aldo -qc "alter role aldo password '$lozinka'"
  fi
fi
echo "Pripremam Aldo. Prvi put može potrajati koju minutu."
docker compose build --quiet
docker compose up -d --wait --wait-timeout 300 || kraj "Aldo se nije pokrenuo. Razlog piše u: cd server && docker compose logs"

if [ -n "$certifikat" ]; then
  i=0
  until docker compose cp https:/data/caddy/pki/authorities/local/root.crt aldo-certifikat.crt >/dev/null 2>&1; do
    i=$((i + 1)); [ $i -lt 20 ] || break; sleep 1
  done
  chmod 644 aldo-certifikat.crt 2>/dev/null || true
  echo "Preglednici će upozoravati na certifikat dok na računala ne dodate datoteku server/aldo-certifikat.crt."
fi

ceka=''
if [ -z "$certifikat" ]; then
  echo "Čekam certifikat za $adresa."
  i=0
  until docker compose exec -T aldo node -e "require('tls').connect({ host: 'https', port: 443, servername: process.argv[1] }, () => process.exit(0)).on('error', () => process.exit(1))" "$adresa" >/dev/null 2>&1; do
    i=$((i + 1)); [ $i -lt 30 ] || { ceka=1; break; }; sleep 2
  done
fi

skripta="$PWD/nadogradi.sh"
if command -v crontab >/dev/null 2>&1; then
  ostalo=$(crontab -l 2>/dev/null | grep -vF "$skripta" || true)
  if [ "$nadogradnja" = da ]; then
    minuta=$(crontab -l 2>/dev/null | grep -F "$skripta" | cut -d' ' -f1 | head -n 1)
    [ -n "$minuta" ] || minuta=$(($(od -An -N2 -tu2 /dev/urandom) % 60))
    { [ -z "$ostalo" ] || echo "$ostalo"; echo "$minuta 3 * * * '$skripta' >> '$PWD/nadogradnja.txt' 2>&1"; } | crontab -
  elif crontab -l 2>/dev/null | grep -qF "$skripta"; then echo "$ostalo" | crontab -; fi
elif [ "$nadogradnja" = da ]; then
  echo "Nove verzije ne postavljaju se same, jer na serveru nema programa cron. Dodajte ga (sudo apt install -y cron) i ponovno pokrenite ovu naredbu."
fi

[ "$nadogradnja" = ne ] || command -v git >/dev/null 2>&1 || echo "Da se nove verzije postavljaju same, na server dodajte i git: sudo apt install -y git"

echo
if [ -z "$ceka" ]; then echo "Aldo radi na https://$adresa/"; else
  echo "Aldo radi, ali certifikat za $adresa još nije izdan, pa se adresa ne može otvoriti."
  echo "  1. Domena mora voditi na javnu IP adresu ovog servera."
  echo "  2. Vrata 80 i 443 moraju biti otvorena s interneta, i u vatrozidu kod davatelja servera."
  razlog=$(docker compose logs --no-log-prefix https 2>&1 | sed -n 's/.*"detail":"\([^"]*\)".*/\1/p' | tail -n 1)
  [ -z "$razlog" ] || echo "  Odgovor izdavatelja: $razlog"
  echo "Aldo pokušava sam. Kad to ispravite, ponovno pokrenite ./server/postavi.sh"
fi
if docker compose exec -T aldo node -e "fetch('http://127.0.0.1:4180/api/v1/sjednica').then((r) => r.json()).then((s) => process.exit(s.postavljanje ? 0 : 1))"; then
  echo "Napravite administratora ili vratite podatke iz kopije. Poveznicu nemojte nikome slati:"
  echo "  $(docker compose logs --no-log-prefix aldo | sed -n 's/^Prvo postavljanje: //p' | tail -n 1)"
fi
