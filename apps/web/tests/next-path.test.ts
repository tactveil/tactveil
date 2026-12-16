import { describe, expect, it } from "vitest";
import { safeNextPath } from "../lib/next-path";

describe("safeNextPath", () => {
  it("keeps dashboard paths", () => {
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
    expect(safeNextPath("/dashboard/prj_abc-123")).toBe("/dashboard/prj_abc-123");
  });

  it("falls back for anything that could leave the dashboard or the site", () => {
    for (const bad of ["//evil.com", "https://evil.com", "/dashboard/../admin", "/dashboard\\evil", "/dashboardx", "/login", "", null, undefined, ["/dashboard"], "/dashboard?x=1"]) {
      expect(safeNextPath(bad)).toBe("/dashboard");
    }
    expect(safeNextPath("/dashboard/a/../b")).toBe("/dashboard");
  });
});
