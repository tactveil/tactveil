/** Product page content. Every claim here must match what the code does; see docs/security. */
export interface Product {
  name: string;
  title: string;
  lead: string;
  steps: [string, string][];
  code: string;
  proves: string[];
  notProves: string[];
  demo: string;
}

export const PRODUCTS: Record<string, Product> = {
  auth: {
    name: "Auth",
    title: "Passkey sign-in without passwords or usernames",
    lead: "Users sign in with Face ID, Touch ID, Windows Hello, Android biometrics or a security key. Tactveil runs the WebAuthn ceremony and hands your backend a one-time code.",
    steps: [
      ["Your page calls signUp() or signIn()", "Tactveil issues a single-use challenge bound to your project and relying-party ID."],
      ["The authenticator verifies the user locally", "Biometric matching happens on the device. Tactveil receives a signature, never a fingerprint or face image."],
      ["Tactveil verifies the assertion", "It checks origin, RP ID, user verification, signature and the challenge, then deletes the challenge."],
      ["Your backend exchanges the code", "A two-minute, single-use code becomes a session and an application-scoped subject ID."],
    ],
    code: `const auth = new Tactveil("pk_live_…");
const { code } = await auth.signIn();
// backend: await tv.exchangeCode(code)`,
    proves: [
      "The user holds a passkey registered to this account in this project.",
      "The authenticator reported user verification (biometric, PIN or pattern).",
      "The ceremony happened on one of your authorized origins.",
    ],
    notProves: [
      "Which verification method was used. WebAuthn does not reveal it.",
      "That passkeys work across unrelated domains. A passkey is bound to one relying-party ID.",
    ],
    demo: "/playground#passkey",
  },
  verify: {
    name: "Verify",
    title: "Approval for one exact action, usable once",
    lead: "Before a withdrawal, payout, admin change or an AI agent's request runs, the user approves that specific action with their passkey. Your backend verifies the approval offline and burns it.",
    steps: [
      ["authorize({ action, payload })", "Tactveil computes a SHA-256 digest over your project ID, the action name and the canonical payload."],
      ["The passkey signs a challenge derived from that digest", "The assertion itself commits to the action, not just a random nonce."],
      ["Tactveil issues a TVA1 authorization", "Claims carry audience, subject, action, digest, policy version, unique ID and a short expiry. Signed with Ed25519 and ML-DSA-65."],
      ["verifyAuthorization() on your server", "It recomputes the digest from the payload you are about to execute, checks every mandated signature, then consumes the ID atomically."],
    ],
    code: `const { authorization } = await auth.authorize({
  action: "withdraw",
  payload: { amountMinor: "250000000", asset: "USDC", destination },
});
// backend
await tv.verifyAuthorization(authorization, { action: "withdraw", payload });`,
    proves: [
      "This user approved this action and this payload, for this project.",
      "The approval has not been used before and has not expired.",
      "Both Ed25519 and ML-DSA-65 signatures verify (or whatever set your policy requires).",
    ],
    notProves: [
      "That your interface showed the user the same values. Render the payload you send.",
      "Anything about a payload you did not include. Put every field that matters in it.",
    ],
    demo: "/playground#verify",
  },
  device: {
    name: "Device",
    title: "A risk signal, never a credential",
    lead: "With the user's consent, the open-source FingerprintJS library estimates whether a browser has been seen before. Tactveil turns that into a per-project risk result you can use to require step-up or send a new-device alert.",
    steps: [
      ["You enable it per project and ask for consent", "The SDK only loads FingerprintJS when both are true, with its telemetry turned off."],
      ["The browser computes a visitor identifier", "It is sent once, alongside a passkey ceremony that has already succeeded."],
      ["Tactveil stores a keyed hash", "HMAC-SHA256 under a project-specific key. The same browser gets unrelated values in different projects."],
      ["Your backend receives low or elevated risk", "With a reason (first, recognized or new device) and the library's confidence score. Data expires after your retention period."],
    ],
    code: `const auth = new Tactveil("pk_live_…", { deviceConsent: true });
const { code } = await auth.signIn();
// backend: (await tv.exchangeCode(code)).device  →  { risk: "elevated", reason: "new_device" }`,
    proves: ["This browser does or does not resemble one previously seen for this user in this project."],
    notProves: [
      "Identity. Fingerprints can be spoofed, and they change with browser updates.",
      "Humanity. It is not a bot check.",
      "Anything across projects. No global identifier exists.",
    ],
    demo: "/playground#device",
  },
  private: {
    name: "Private",
    title: "Prove you're allowed without saying who you are",
    lead: "Members enroll a secret that stays in their browser. Later they prove, in zero knowledge, that some non-revoked member approves an action. Your backend learns that the proof is valid and gets a nullifier; it does not learn which member.",
    steps: [
      ["Passkey-approved enrollment", "The browser generates a Semaphore identity and enrolls only its commitment. The enrollment itself is a Verify approval bound to that commitment."],
      ["Root versioning", "Every enrollment publishes a new Merkle root. Every revocation publishes a revocation root, and older roots stop being accepted."],
      ["Client-side proving", "The browser proves membership, binding the proof to the action digest, a one-time challenge and an expiry. About a second on a laptop."],
      ["Verification and nullifiers", "Tactveil verifies the Groth16 proof and records the scoped nullifier, so each member can act once per scope."],
    ],
    code: `await auth.enrollPrivate();                       // once, with a passkey
const proof = await auth.privateAuthorize({
  action: "vote", payload: { proposal: "42", choice: "yes" }, scope: "proposal-42",
});
// backend: await tv.verifyPrivateProof(proof, { scope: "proposal-42" })`,
    proves: [
      "A non-revoked member of this project's group approved this exact action.",
      "This member has not already acted within this scope.",
    ],
    notProves: [
      "A fresh biometric check. Use Verify when you need one.",
      "Anonymity from Tactveil at enrollment: the issuer knows who enrolled which commitment. Your backend and observers do not.",
      "Hidden amounts, IP addresses or timing. Those travel outside the proof.",
      "Quantum resistance. Groth16 over BN254 is classical.",
    ],
    demo: "/playground#private",
  },
  quantum: {
    name: "Quantum",
    title: "Post-quantum signatures where they protect something",
    lead: "Every authorization carries an ML-DSA-65 signature alongside Ed25519, and verifiers require both. Signing keys are published in a manifest signed with SLH-DSA. Each passkey's algorithm is visible, and ML-DSA passkeys can be required.",
    steps: [
      ["Hybrid authorization signatures", "The TVA1 header lists every signature. Your policy names the mandatory set, and a token missing one is rejected as a downgrade."],
      ["Hash-based trust anchor", "SLH-DSA-SHA2-128s signs the key manifest. You can pin that one key and trust rotations without trusting our TLS."],
      ["Credential capability detection", "Registration offers ML-DSA-44/65/87 first where the browser supports it. Policy can prefer or require them."],
      ["Hybrid transport", "TLS 1.3 with the X25519MLKEM768 group, negotiated by OpenSSL 3.5+ and measured by our TLS script."],
    ],
    code: `// pin the trust anchor and verify the manifest yourself
const { keys, anchor, manifestSignature } = (await (await fetch("/api/v1/keys")).json()).data;
// verify(slh-dsa-sha2-128s, "tactveil/key-manifest/v1\\n" + canonicalJson(keys), manifestSignature)`,
    proves: [
      "An authorization cannot be forged by an attacker who breaks Ed25519 alone.",
      "A policy that requires ML-DSA never silently accepts a classical-only token.",
    ],
    notProves: [
      "That sign-in is quantum-safe when the passkey is P-256 or Ed25519. Most passkeys are today.",
      "That Groth16 proofs or Solana transaction signatures are quantum-resistant. They are not.",
    ],
    demo: "/playground#ml-dsa",
  },
};
