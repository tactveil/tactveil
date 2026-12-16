/** Framework snippets for the Integrate tab, filled with the project's real publishable key. */
export function integrationSnippets(pk: string, api: string) {
  return [
    {
      title: "1. Browser",
      file: "app.js",
      note: "Install @tactveil/sdk. The publishable key is safe to ship; it only works from your authorized origins.",
      code: `import { Tactveil } from "@tactveil/sdk";

const auth = new Tactveil("${pk}", { apiUrl: "${api}" });

// first visit
const { code } = await auth.signUp({ userName: "ada@example.com" });
// returning user
// const { code } = await auth.signIn();

await fetch("/api/session", { method: "POST", body: JSON.stringify({ code }) });`,
    },
    {
      title: "2. Your backend",
      file: "server.js",
      note: "Install @tactveil/server. Put the secret key in an environment variable, never in the browser.",
      code: `import { TactveilServer } from "@tactveil/server";

const tv = new TactveilServer({
  secretKey: process.env.TACTVEIL_SECRET_KEY,
  baseUrl: "${api}",
});

// POST /api/session
const { subject, session } = await tv.exchangeCode(code);
// subject is stable per user and unique to this project.
// Store session.token in an HttpOnly cookie; check it with tv.verifySession(token).`,
    },
    {
      title: "3. Approve a sensitive action",
      file: "app.js",
      note: "The passkey signs over this exact action and payload. Amounts are strings.",
      code: `const payload = { amountMinor: "250000000", asset: "USDC", destination };
const { authorization } = await auth.authorize({ action: "withdraw", payload });
await fetch("/api/withdraw", { method: "POST", body: JSON.stringify({ authorization, payload }) });`,
    },
    {
      title: "4. Verify before executing",
      file: "server.js",
      note: "Checks Ed25519 and ML-DSA-65 signatures, the payload digest, expiry, and burns the authorization.",
      code: `await tv.verifyAuthorization(authorization, { action: "withdraw", payload, subject: currentUser.subject });
// safe to execute the withdrawal exactly once`,
    },
    {
      title: "React",
      file: "SignIn.tsx",
      note: "Drop-in button from @tactveil/sdk/react.",
      code: `import { TactveilButton } from "@tactveil/sdk/react";

<TactveilButton
  projectKey="${pk}"
  options={{ apiUrl: "${api}" }}
  onSuccess={({ code }) => fetch("/api/session", { method: "POST", body: JSON.stringify({ code }) })}
/>`,
    },
    {
      title: "Next.js route handler",
      file: "app/api/session/route.ts",
      note: "Server-side exchange with a secure session cookie.",
      code: `import { cookies } from "next/headers";
import { TactveilServer } from "@tactveil/server";

const tv = new TactveilServer({ secretKey: process.env.TACTVEIL_SECRET_KEY!, baseUrl: "${api}" });

export async function POST(req: Request) {
  const { code } = await req.json();
  const { subject, session } = await tv.exchangeCode(code);
  (await cookies()).set("session", session.token, { httpOnly: true, secure: true, sameSite: "lax", expires: new Date(session.expiresAt) });
  return Response.json({ subject });
}`,
    },
  ];
}
