import "server-only";
import { createHmac } from "node:crypto";
import { many } from "./db";
import { projectSalt } from "./crypto";
import type { Project } from "./tenancy";

/** What the browser SDK sends, only after the end user consented and the project enabled it. */
export interface DeviceSignal {
  visitorId: string;
  confidence: number;
}

export interface DeviceRisk {
  risk: "low" | "elevated";
  reason: "first_device" | "recognized_device" | "new_device";
  /** FingerprintJS open-source confidence (0..1); low values mean the identifier is unstable */
  confidence: number;
}

/**
 * Risk signal only. Never an authentication factor: the passkey ceremony has already succeeded
 * when this runs. The raw visitorId is never stored; we keep HMAC(project-scoped key, visitorId),
 * so the same browser yields unrelated values in different projects (no cross-site identifier).
 */
export async function assessDevice(p: Project, userId: string, signal?: DeviceSignal): Promise<DeviceRisk | null> {
  if (!p.device_enabled || !signal) return null;
  if (!/^[A-Za-z0-9]{8,64}$/.test(signal.visitorId)) return null;
  const hash = createHmac("sha256", projectSalt(p.id)).update(signal.visitorId).digest("base64url");

  await many(`DELETE FROM devices WHERE project_id=$1 AND last_seen < now() - make_interval(days => $2)`, [p.id, p.device_retention_days]);
  const known = await many<{ device_hash: string }>(`SELECT device_hash FROM devices WHERE project_id=$1 AND user_id=$2`, [p.id, userId]);
  await many(
    `INSERT INTO devices (project_id, user_id, device_hash) VALUES ($1,$2,$3)
     ON CONFLICT (project_id, user_id, device_hash) DO UPDATE SET last_seen = now()`,
    [p.id, userId, hash],
  );
  const confidence = Math.max(0, Math.min(1, Number(signal.confidence) || 0));
  if (known.length === 0) return { risk: "low", reason: "first_device", confidence };
  if (known.some((k) => k.device_hash === hash)) return { risk: "low", reason: "recognized_device", confidence };
  return { risk: "elevated", reason: "new_device", confidence };
}
