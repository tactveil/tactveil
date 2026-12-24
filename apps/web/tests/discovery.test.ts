import { expect, it } from "vitest";
import { GET } from "@/app/api/route";

it("distinguishes the SDK origin from the versioned REST endpoint", async () => {
  const response = GET();
  expect(response.status).toBe(200);
  const index = await response.json();
  expect(index.sdkOrigin).toBe("https://tactveil.com");
  expect(index.baseUrl).toBe(index.sdkOrigin + "/api/v1");
  expect(index.keys).toBe(index.baseUrl + "/keys");
  expect(index.health).toBe(index.sdkOrigin + "/api/health");
  expect(index.openapi).toBe(index.sdkOrigin + "/api/openapi");
});
