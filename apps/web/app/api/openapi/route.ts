import { endpoints } from "@/lib/api";
import { SUMMARIES } from "@/lib/api-docs";

/** OpenAPI 3.1 document generated from the live endpoint table. */
export function GET() {
  const paths: Record<string, Record<string, unknown>> = {};
  paths["/api/v1/health"] = {
    get: {
      summary: "Check database and issuer key readiness",
      security: [],
      responses: {
        "200": { description: "Database reachable and matching active issuer keys available" },
        "503": { description: "Service unavailable" },
      },
    },
  };
  for (const [key, ep] of Object.entries(endpoints)) {
    const [method, path] = key.split(" ");
    const doc = SUMMARIES[key];
    (paths[`/api/v1/${path}`] ??= {})[method.toLowerCase()] = {
      summary: doc?.summary ?? key,
      security: ep.auth === "secret" ? [{ secretKey: [] }] : [],
      description: ep.auth === "publishable" ? "Browser endpoint. Send publishableKey in the body; Origin must be an authorized origin." : undefined,
      ...(doc?.body ? { requestBody: { required: true, content: { "application/json": { schema: { type: "object", description: `Fields: ${doc.body}` } } } } } : {}),
      responses: {
        "200": { description: "{ data, requestId }" },
        "4XX": { description: "{ error: { code, message }, requestId }" },
      },
    };
  }
  return Response.json({
    openapi: "3.1.0",
    servers: [{ url: "https://tactveil.com" }],
    info: { title: "Tactveil API", version: "0.1.0" },
    components: { securitySchemes: { secretKey: { type: "http", scheme: "bearer", description: "sk_test_… or sk_live_…" } } },
    paths,
  });
}
