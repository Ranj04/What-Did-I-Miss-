// =============================================================================
// Request guards for the routes that act with live credentials:
//   - admin routes (/api/demo/reset, /api/photon/send, /api/photon/test) need
//     the ADMIN_TOKEN from the environment;
//   - the inbound webhook (/api/photon/webhook) needs PHOTON_WEBHOOK_SECRET.
// Both fail closed in production when the secret is not configured; local dev
// (`next dev`) keeps working without them.
// Everything here is edge-runtime safe (no node:crypto).
// =============================================================================

import { NextResponse } from "next/server";

export const ADMIN_TOKEN_HEADER = "x-admin-token";
export const WEBHOOK_SECRET_HEADER = "x-photon-webhook-secret";

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

// Constant-time string comparison: the loop always runs over the longer input
// so the time taken doesn't reveal how many leading characters matched.
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  const len = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < len; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// cf-connecting-ip is set by Cloudflare (Butterbase Edge SSR) and x-real-ip /
// x-forwarded-for by Vercel and most proxies. On a host with no proxy in front,
// clients can set these headers themselves, so the limits are best-effort.
export function clientIp(req: Request): string {
  const h = req.headers;
  return (
    h.get("cf-connecting-ip") ??
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

// ---------------------------------------------------------------------------
// Fixed-window rate limiter. State lives in this isolate's memory, so on a
// serverless/edge host each instance counts separately: it is a best-effort
// brake on abuse, not a global quota.
// ---------------------------------------------------------------------------
const MAX_BUCKETS = 5000;
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): { ok: boolean; retryAfterSec: number } {
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      // Still full: drop the oldest tenth (Map keeps insertion order) rather
      // than clearing every client's count.
      if (buckets.size >= MAX_BUCKETS) {
        let drop = Math.ceil(MAX_BUCKETS / 10);
        for (const k of buckets.keys()) {
          if (drop-- <= 0) break;
          buckets.delete(k);
        }
      }
    }
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  return {
    ok: b.count <= limit,
    retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
  };
}

export function resetRateLimits(): void {
  buckets.clear();
}

function tooManyRequests(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: "too many requests" },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}

// Returns a response to send back when the request must be rejected, or null
// when it may proceed.
export function guardRate(
  req: Request,
  route: string,
  limit: number,
  windowMs = 60_000
): NextResponse | null {
  const r = rateLimit(`${route}:${clientIp(req)}`, limit, windowMs);
  return r.ok ? null : tooManyRequests(r.retryAfterSec);
}

function bearer(req: Request): string | null {
  const auth = req.headers.get("authorization")?.trim();
  if (!auth || !/^bearer\s+/i.test(auth)) return null;
  return auth.replace(/^bearer\s+/i, "") || null;
}

// Admin routes: rate limited per client, then require ADMIN_TOKEN (sent as the
// x-admin-token header or an Authorization: Bearer header).
export function requireAdmin(req: Request, route: string, limit = 10): NextResponse | null {
  const limited = guardRate(req, `admin:${route}`, limit);
  if (limited) return limited;

  const expected = process.env.ADMIN_TOKEN ?? "";
  if (!expected) {
    if (isProduction()) {
      return NextResponse.json(
        { error: "this admin action is disabled until ADMIN_TOKEN is configured" },
        { status: 503 }
      );
    }
    return null; // local dev: open
  }
  const provided = req.headers.get(ADMIN_TOKEN_HEADER) ?? bearer(req) ?? "";
  if (!provided || !safeEqual(provided, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

// Inbound webhook: require PHOTON_WEBHOOK_SECRET, sent as the
// x-photon-webhook-secret header or a `secret` field in the JSON body.
export function verifyWebhookSecret(req: Request, bodySecret: unknown): NextResponse | null {
  const expected = process.env.PHOTON_WEBHOOK_SECRET ?? "";
  if (!expected) {
    if (isProduction()) {
      return NextResponse.json(
        { error: "webhook is disabled until PHOTON_WEBHOOK_SECRET is configured" },
        { status: 503 }
      );
    }
    return null; // local dev: open
  }
  const provided =
    req.headers.get(WEBHOOK_SECRET_HEADER) ?? (typeof bodySecret === "string" ? bodySecret : "");
  if (!provided || !safeEqual(provided, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}
