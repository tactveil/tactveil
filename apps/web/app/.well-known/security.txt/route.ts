/** RFC 9116 security contact. Served only when TACTVEIL_SECURITY_EMAIL is configured. */
const VALIDITY_DAYS = 365;

export function GET(): Response {
  const email = process.env.TACTVEIL_SECURITY_EMAIL;
  if (!email) return new Response("Not found\n", { status: 404, headers: { "content-type": "text/plain" } });
  const origin = process.env.TACTVEIL_ORIGIN ?? "http://localhost:3000";
  const expires = new Date(Date.now() + VALIDITY_DAYS * 86_400_000).toISOString();
  const body = [
    `Contact: mailto:${email}`,
    `Expires: ${expires}`,
    `Policy: ${origin}/security`,
    `Canonical: ${origin}/.well-known/security.txt`,
    "Preferred-Languages: en",
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}
