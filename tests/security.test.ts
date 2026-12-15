import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clientIp,
  rateLimit,
  requireAdmin,
  resetRateLimits,
  safeEqual,
  verifyWebhookSecret,
} from "@/lib/security";

function req(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/x", { method: "POST", headers });
}

beforeEach(() => resetRateLimits());
afterEach(() => vi.unstubAllEnvs());

describe("safeEqual", () => {
  it("matches equal strings only", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "a")).toBe(false);
  });
});

describe("clientIp", () => {
  it("prefers cf-connecting-ip, then the first x-forwarded-for hop", () => {
    expect(clientIp(req({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe(
      "1.1.1.1"
    );
    expect(clientIp(req({ "x-forwarded-for": "3.3.3.3, 4.4.4.4" }))).toBe("3.3.3.3");
    expect(clientIp(req())).toBe("unknown");
  });
});

describe("rateLimit", () => {
  it("allows `limit` hits per window, then blocks until the window resets", () => {
    const t = 1_000_000;
    expect(rateLimit("k", 2, 1000, t).ok).toBe(true);
    expect(rateLimit("k", 2, 1000, t).ok).toBe(true);
    const blocked = rateLimit("k", 2, 1000, t + 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(1);
    expect(rateLimit("k", 2, 1000, t + 1000).ok).toBe(true);
  });
});

describe("rateLimit eviction", () => {
  it("keeps recent clients' counts when the bucket table fills up", () => {
    const t = 5_000_000;
    rateLimit("busy", 1, 60_000, t);
    for (let i = 0; i < 5000; i++) rateLimit(`filler-${i}`, 1, 60_000, t);
    // "busy" was the oldest entry and may be evicted, but the newest fillers
    // must still be limited.
    expect(rateLimit("filler-4999", 1, 60_000, t).ok).toBe(false);
  });
});

describe("requireAdmin", () => {
  it("is open in local dev when ADMIN_TOKEN is unset", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(requireAdmin(req(), "t")).toBeNull();
  });

  it("fails closed in production when ADMIN_TOKEN is unset", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(requireAdmin(req(), "t")?.status).toBe(503);
  });

  it("requires a matching token once ADMIN_TOKEN is set", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_TOKEN", "s3cret");
    expect(requireAdmin(req(), "t")?.status).toBe(401);
    expect(requireAdmin(req({ "x-admin-token": "wrong" }), "t")?.status).toBe(401);
    expect(requireAdmin(req({ "x-admin-token": "s3cret" }), "t")).toBeNull();
    expect(requireAdmin(req({ authorization: "Bearer s3cret" }), "t")).toBeNull();
  });

  it("rate limits per client", () => {
    vi.stubEnv("NODE_ENV", "development");
    const r = req({ "x-forwarded-for": "9.9.9.9" });
    for (let i = 0; i < 3; i++) expect(requireAdmin(r, "t", 3)).toBeNull();
    const res = requireAdmin(r, "t", 3);
    expect(res?.status).toBe(429);
    expect(res?.headers.get("Retry-After")).toBeTruthy();
    expect(requireAdmin(req({ "x-forwarded-for": "8.8.8.8" }), "t", 3)).toBeNull();
  });
});

describe("verifyWebhookSecret", () => {
  it("is open in local dev when the secret is unset", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(verifyWebhookSecret(req(), undefined)).toBeNull();
  });

  it("fails closed in production when the secret is unset", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(verifyWebhookSecret(req(), "anything")?.status).toBe(503);
  });

  it("accepts the secret from the header or the body, and nothing else", () => {
    vi.stubEnv("PHOTON_WEBHOOK_SECRET", "whsec");
    expect(verifyWebhookSecret(req(), undefined)?.status).toBe(401);
    expect(verifyWebhookSecret(req(), "nope")?.status).toBe(401);
    expect(verifyWebhookSecret(req(), 123)?.status).toBe(401);
    expect(verifyWebhookSecret(req({ "x-photon-webhook-secret": "whsec" }), undefined)).toBeNull();
    expect(verifyWebhookSecret(req(), "whsec")).toBeNull();
  });
});
