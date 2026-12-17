#!/usr/bin/env bash
# Requires the compiled program and IDL from anchor build.
set -euo pipefail
cd "$(dirname "$0")/.."
program=programs/tactveil-authorization
binary="$program/target/deploy/tactveil_authorization.so"
test -f "$binary" || { echo "Run anchor build in $program first" >&2; exit 1; }
export TACTVEIL_SOLANA_PROGRAM_ID=8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV
work=$(mktemp -d)
export TACTVEIL_TEST_WALLET="$work/wallet.json"
export ANCHOR_WALLET="$TACTVEIL_TEST_WALLET"
export ANCHOR_PROVIDER_URL=http://127.0.0.1:18899
export TACTVEIL_SOLANA_RPC="$ANCHOR_PROVIDER_URL"
cleanup() {
  if [[ -n "${validator:-}" ]]; then
    kill "$validator" 2>/dev/null || true
    wait "$validator" 2>/dev/null || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
solana-keygen new --silent --no-bip39-passphrase -o "$ANCHOR_WALLET"
authority=$(solana-keygen pubkey "$ANCHOR_WALLET")
solana-test-validator --ledger "$work/ledger" --bind-address 127.0.0.1 --rpc-port 18899 \
  --faucet-port 19900 --mint "$authority" --upgradeable-program "$TACTVEIL_SOLANA_PROGRAM_ID" "$binary" "$authority" \
  >"$work/validator.log" 2>&1 &
validator=$!
for attempt in {1..60}; do
  kill -0 "$validator" 2>/dev/null || { tail "$work/validator.log"; exit 1; }
  if curl -fs "$ANCHOR_PROVIDER_URL/health" | grep -qx ok; then break; fi
  sleep 1
done
kill -0 "$validator"
curl -fs "$ANCHOR_PROVIDER_URL/health" | grep -qx ok
(cd "$program" && node_modules/.bin/mocha -n import=tsx -t 90000 'tests/**/*.ts')
DATABASE_URL='' pnpm --filter @tactveil/web exec vitest run tests/solana.e2e.test.ts
