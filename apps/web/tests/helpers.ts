import { expect } from "vitest";
import { GET, POST } from "@/app/api/v1/[...path]/route";
import { many } from "@/lib/db";
import { insertKeys } from "@/lib/developer";
import { SoftAuthenticator } from "./soft-authenticator";

// Shared helpers: call the real route handler with real SQL (embedded Postgres) and real crypto.

export const ORIGIN = "https://app.test";
export const RP = "app.test";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- response shapes vary per endpoint under test
export interface Resp { headers: Headers; requestId: string; status: number; data: any; error?: { code: string; message: string } }

export async function call(method: "GET" | "POST", path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Resp> {
  const req = new Request(`http://localhost/api/v1/${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const handler = method === "GET" ? GET : POST;
  const res = await handler(req as never, { params: Promise.resolve({ path: path.split("/") }) });
  const json = await res.json();
  return { headers: res.headers, requestId: json.requestId, status: res.status, data: json.data, error: json.error };
}

export interface Tenant { id: string; pk: string; sk: string }
export async function tenant(name: string, opts: { private?: boolean } = {}): Promise<Tenant> {
  const id = `prj_${name}`;
  await many(`INSERT INTO developers (id, display_name) VALUES ($1,$1) ON CONFLICT DO NOTHING`, [`dev_${name}`]);
  await many(`INSERT INTO projects (id, developer_id, name, environment, rp_id, origins, private_enabled) VALUES ($1,$2,$3,'test',$4,$5,$6)`,
    [id, `dev_${name}`, name, RP, [ORIGIN], opts.private ?? false]);
  const k = await insertKeys(id, "test");
  return { id, pk: k.publishable!, sk: k.secret! };
}

export const client = (t: Tenant, path: string, body: object = {}, origin = ORIGIN) => call("POST", `client/${path}`, { publishableKey: t.pk, ...body }, { origin });
export const server = (t: Tenant, path: string, body?: object, method: "GET" | "POST" = "POST") => call(method, path, body, { authorization: `Bearer ${t.sk}` });

export async function signUp(t: Tenant, a = new SoftAuthenticator()) {
  const o = await client(t, "registration/options", { userName: "ada" });
  const v = await client(t, "registration/verify", { challengeId: o.data.challengeId, response: a.register(o.data.options, ORIGIN) });
  expect(v.status).toBe(200);
  const s = await server(t, "sessions/exchange", { code: v.data.code });
  expect(s.status).toBe(200);
  return { a, subject: s.data.subject as string, session: s.data.session.token as string };
}

export async function approve(t: Tenant, a: SoftAuthenticator, action: string, payload: object) {
  const o = await client(t, "authorization/options", { action, payload });
  const v = await client(t, "authorization/verify", { challengeId: o.data.challengeId, response: a.assert(o.data.options, ORIGIN) });
  expect(v.status).toBe(200);
  return v.data.authorization as string;
}

