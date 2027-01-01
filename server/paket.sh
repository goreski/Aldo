#!/bin/sh
set -eu
izlaz=$(realpath "${1:?Upišite naziv datoteke}")
cd "$(dirname "$0")/.."
radno=$(mktemp -d)
trap 'rm -rf "$radno"' EXIT
git clone --quiet --no-hardlinks --no-checkout . "$radno/aldo"
git -C "$radno/aldo" checkout --quiet -B main "$(git rev-parse HEAD)"
git -C "$radno/aldo" remote remove origin
git -C "$radno/aldo" remote add origin "$(sed -n 's/^  "repository": "\(.*\)",*$/\1/p' package.json).git"
rm -rf "$radno/aldo/.git/logs" "$radno/aldo/.git/hooks"
tar -C "$radno" --owner=0 --group=0 --numeric-owner -czf "$izlaz" aldo
