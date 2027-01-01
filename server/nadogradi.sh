#!/bin/sh
set -eu
PATH=$PATH:/usr/local/bin:/usr/sbin:/sbin
cd "$(dirname "$0")/.."

git_() {
  if [ "$(id -u)" = 0 ] && [ "$(stat -c %u .)" != 0 ]; then
    vlasnik=$(stat -c %U .)
    runuser -u "$vlasnik" -- env HOME="$(getent passwd "$vlasnik" | cut -d: -f6)" GIT_TERMINAL_PROMPT=0 git "$@"
  else GIT_TERMINAL_PROMPT=0 git "$@"; fi
}
javi() { echo "$(date '+%Y-%m-%d %H:%M') $*"; }

nadogradi() {
  command -v git >/dev/null 2>&1 || { javi "Za nadogradnju treba git: sudo apt install -y git"; return 1; }
  [ "$(git_ symbolic-ref --short HEAD)" = main ] || { javi "Ova mapa nije na grani main, pa se ne nadograđuje."; return 0; }
  git_ fetch --quiet origin main '+refs/tags/v*:refs/tags/v*' || { javi "Nova verzija ne može se provjeriti. Možda nema interneta ili pristupa repozitoriju."; return 1; }
  if [ "$(docker run --rm --network none aldo node -e "import('/aldo/src/izvornost.ts').then((i) => console.log(i.KLJUCEVI.length))")" = 0 ]; then nova=$(git_ rev-parse FETCH_HEAD); else
    nova=$(docker run --rm --network none -v "$PWD:/aldo:ro" -w /aldo -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0='*' node:24 \
      node -e "import('./src/izvornost.ts').then((i) => console.log(i.izdanja('.')[0]?.commit ?? ''))")
  fi
  [ -n "$nova" ] || { javi "Nema izdanja s ispravnim potpisom."; return 1; }
  stara=$(git_ rev-parse HEAD)
  ! git_ merge-base --is-ancestor "$nova" "$stara" || { javi "Nema nove verzije."; return 0; }
  [ "$nova" != "$(cat server/.neuspjela 2>/dev/null)" ] || { javi "Verzija ${nova%"${nova#???????}"} već se nije pokrenula. Čeka se sljedeća."; return 0; }
  git_ merge --quiet --ff-only "$nova" || { javi "Datoteke Alda ovdje su mijenjane, pa se nova verzija ne može povući."; return 1; }

  docker tag aldo aldo:prije
  if ./server/postavi.sh; then
    rm -f server/.neuspjela
    docker image rm aldo:prije >/dev/null 2>&1 || true
    docker image prune -f --filter label=hr.aldo >/dev/null
    javi "Aldo je nadograđen."
    return 0
  fi
  echo "$nova" > server/.neuspjela
  git_ reset --quiet --keep "$stara"
  docker tag aldo:prije aldo
  if (cd server && docker compose up -d --no-build --wait --wait-timeout 300); then javi "Nova verzija nije se pokrenula, pa radi stara."; else javi "Ne pokreće se ni nova ni stara verzija. Razlog piše u: cd server && docker compose logs aldo"; fi
  return 1
}

exec 9> server/.nadogradnja
flock -n 9 || { javi "Nadogradnja je već u tijeku."; exit 0; }
nadogradi; exit
