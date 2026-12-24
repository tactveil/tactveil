<p><img src="https://raw.githubusercontent.com/tactveil/tactveil/main/docs/brand/avatar-400.png" width="72" height="72" alt="Tactveil"></p>

# @tactveil/solana

TypeScript client for the Tactveil on-chain verifier: the 193-byte authorization message layout, PDAs and instruction builder.

[Documentation](https://tactveil.com/docs) · [Source](https://github.com/tactveil/tactveil-solana) · [CI](https://github.com/tactveil/tactveil-solana/actions/workflows/ci.yml) · [npm publisher](https://www.npmjs.com/~tactveil)

## Install

```bash
npm install @tactveil/solana @solana/web3.js@1
```

## Usage

Use the [server SDK](https://github.com/tactveil/tactveil-server) to obtain an attestation. This example targets a local validator and uses the Web3.js 1.x transaction API.

```ts
import { buildAttestationInstructions, CLUSTER_TAG } from "@tactveil/solana";
import { Transaction } from "@solana/web3.js";

// Use the data object returned by the server SDK's attestSolana method.
// Load these expected values from your application configuration and approved action.
const [ed25519Ix, verifyIx] = buildAttestationInstructions(attestation, {
  programId, clusterTag: CLUSTER_TAG.localnet, authority, recipient,
});
const tx = new Transaction().add(ed25519Ix, verifyIx, yourInstruction);
```

The helper checks the program, cluster and serialized message, then decodes the hex key and signature. The validator verifies the signature. Keep the instruction pair adjacent and use the intended cluster. For raw bytes, use `buildVerifyInstructions`.

[Solana protocol](https://tactveil.com/protocol) · [Anchor program](https://github.com/tactveil/tactveil-program) · [Deployment status](https://github.com/tactveil/tactveil/blob/main/BUILD_STATUS.md)

[Try the playground](https://tactveil.com/playground) · [Verify signing keys](https://tactveil.com/verify) · [API reference](https://tactveil.com/api/openapi)

## Development

From a checkout of this package, use Node.js 26 and run the following commands.

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Security

Use the [private reporting instructions](https://github.com/tactveil/tactveil/blob/main/SECURITY.md).

## License

[Apache-2.0](https://github.com/tactveil/tactveil-solana/blob/main/LICENSE)
