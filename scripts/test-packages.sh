#!/usr/bin/env bash
# Install the actual archives outside the workspace so source exports cannot mask a broken package.
set -euo pipefail
cd "$(dirname "$0")/.."
consumer=$(mktemp -d)
trap 'rm -rf -- "$consumer"' EXIT

for package in sdk server solana; do
  (cd "packages/$package" && pnpm pack --pack-destination "$consumer" >/dev/null)
done

cd "$consumer"
echo '{"private":true,"type":"module"}' > package.json
pnpm add --ignore-scripts ./*.tgz react@19.3.1 @types/react@19.3.4 @types/node@26.6.12 typescript@5.9.3
cat > consumer.ts <<'TS'
import { strict as assert } from "node:assert";
import { Tactveil } from "@tactveil/sdk";
import { TactveilButton } from "@tactveil/sdk/react";
import { TactveilServer, type SolanaAttestation } from "@tactveil/server";
import { buildAttestationInstructions, CLUSTER_TAG } from "@tactveil/solana";

for (const entry of [Tactveil, TactveilButton, TactveilServer.prototype.attestSolana, buildAttestationInstructions]) {
  assert.equal(typeof entry, "function");
}

// Keep the server response and transaction builder compatible at the package boundary.
export function instructions(attestation: SolanaAttestation, programId: string, authority: string, recipient: string) {
  return buildAttestationInstructions(attestation, { programId, authority, recipient, clusterTag: CLUSTER_TAG.localnet });
}
TS
pnpm exec tsc --noEmit --strict --module nodenext --target es2023 consumer.ts
node consumer.ts
echo "Packed SDK imports and TypeScript declarations passed"
