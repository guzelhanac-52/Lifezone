#!/bin/bash
# Tüm e2e testleri: çıktı $1 klasörüne (karşılaştırma için).
cd "$(dirname "$0")"
OUTD=${1:-/tmp/claude-0/e2e-out}; mkdir -p "$OUTD"
export SHOTS=/tmp/claude-0/shots/; mkdir -p $SHOTS
for f in e2e-*.js; do
  timeout 240 node $f > "$OUTD/$f.txt" 2>&1; code=$?
  echo "$f exit=$code fail=$(grep -c '^FAIL' "$OUTD/$f.txt") pageerr=$(grep -ci 'PAGEERR' "$OUTD/$f.txt")"
done
