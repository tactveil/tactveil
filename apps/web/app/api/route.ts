/** Public discovery document. Availability checks belong to the health route. */
export function GET() {
  const origin = "https://tactveil.com";
  return Response.json({
    name: "Tactveil API",
    sdkOrigin: origin,
    baseUrl: origin + "/api/v1",
    health: origin + "/api/health",
    keys: origin + "/api/v1/keys",
    capabilities: origin + "/api/v1/capabilities",
    openapi: origin + "/api/openapi",
    docs: origin + "/docs",
    verify: origin + "/verify",
  });
}
