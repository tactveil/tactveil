/**
 * Where to send a developer after sign-in. Only dashboard paths are allowed, so a crafted
 * ?next= can never redirect off-site (no "//evil.com", no schemes, no backslashes).
 */
const DASHBOARD_PATH = /^\/dashboard(?:\/[A-Za-z0-9_-]+)*\/?$/;

export function safeNextPath(raw: unknown): string {
  return typeof raw === "string" && DASHBOARD_PATH.test(raw) ? raw : "/dashboard";
}
