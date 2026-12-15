import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/photon/webhook/route";
import { resetRateLimits } from "@/lib/security";

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/photon/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => resetRateLimits());
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/photon/webhook (demo mode)", () => {
  it("rejects every request in production when PHOTON_WEBHOOK_SECRET is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await POST(post({ text: "hi" }));
    expect(res.status).toBe(503);
  });

  it("rejects a wrong secret", async () => {
    vi.stubEnv("PHOTON_WEBHOOK_SECRET", "whsec");
    const res = await POST(post({ text: "hi", secret: "bad" }));
    expect(res.status).toBe(401);
  });

  it("validates the payload after the secret check", async () => {
    vi.stubEnv("PHOTON_WEBHOOK_SECRET", "whsec");
    const h = { "x-photon-webhook-secret": "whsec" };
    expect((await POST(post("{not json", h))).status).toBe(400);
    expect((await POST(post({}, h))).status).toBe(400);
    expect((await POST(post({ text: "x".repeat(2001) }, h))).status).toBe(400);
    expect((await POST(post({ text: "hi", platform: "fax" }, h))).status).toBe(400);
  });

  it("stores the message and replies when the secret matches", async () => {
    vi.stubEnv("PHOTON_WEBHOOK_SECRET", "whsec");
    const res = await POST(
      post(
        { text: "Explain the chat connection part.", courseId: "course_csc413" },
        { "x-photon-webhook-secret": "whsec" }
      )
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.stored.direction).toBe("inbound");
    expect(data.reply.direction).toBe("outbound");
    expect(data.reply.status).toBe("demo");
  });
});
