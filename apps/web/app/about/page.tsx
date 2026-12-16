import type { Metadata } from "next";
import { Page } from "@/components/Site";

export const metadata: Metadata = { title: "About", alternates: { canonical: "/about" } };

export default function About() {
  return (
    <Page title="About Tactveil" lead="We build authentication and authorization infrastructure that other applications depend on. Our rule is that every guarantee we state is one the code enforces.">
      <p>Passkeys made phishing-resistant sign-in practical. Zero-knowledge proofs made it possible to prove eligibility without disclosure. Post-quantum signatures are standardized. Each is hard to integrate correctly on its own. Tactveil puts them behind one SDK and one dashboard, with the hard parts (challenge handling, replay protection, key rotation, revocation) done once and tested.</p>
      <p>We are not a wallet, an exchange or a token. We are the layer that proves a person approved something, without collecting who they are.</p>
    </Page>
  );
}
