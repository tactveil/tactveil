import type { Metadata } from "next";
import { Page } from "@/components/Site";

export const metadata: Metadata = { title: "Terms", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <Page title="Terms of use" lead="The rules for using Tactveil, in plain language.">
      <ul>
        <li>Tactveil is provided as is, without warranties or uptime commitments unless a separate agreement says otherwise.</li>
        <li>You remain responsible for the security of your application, including how it acts on the authorizations Tactveil issues.</li>
        <li>You are responsible for obtaining your users&apos; consent where required, including for device risk signals.</li>
        <li>Do not attack, probe or overload projects that are not yours.</li>
        <li>We may change features. Breaking changes are announced in the changelog before they ship.</li>
      </ul>
      {process.env.TACTVEIL_CONTACT_EMAIL && (
        <>
          <h2>Contact</h2>
          <p>Questions about this page: <a href={`mailto:${process.env.TACTVEIL_CONTACT_EMAIL}`}>{process.env.TACTVEIL_CONTACT_EMAIL}</a>.</p>
        </>
      )}
    </Page>
  );
}
