import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as reset } from "@/app/api/demo/reset/route";
import { POST as send } from "@/app/api/photon/send/route";
import { POST as test } from "@/app/api/photon/test/route";
import { resetRateLimits } from "@/lib/security";

function post(path: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

const ADMIN = { "x-admin-token": "admin-test-token" };

beforeEach(() => resetRateLimits());
afterEach(() => vi.unstubAllEnvs());

describe("admin routes in production without ADMIN_TOKEN", () => {
  it("refuse every request", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await reset(post("/api/demo/reset"))).status).toBe(503);
    expect(
      (await send(post("/api/photon/send", { courseId: "course_csc413", messageText: "hi" }))).status
    ).toBe(503);
    expect((await test(post("/api/photon/test", {}))).status).toBe(503);
  });
});

describe("admin routes with ADMIN_TOKEN set (demo mode)", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_TOKEN", "admin-test-token");
  });

  it("reject a missing or wrong token", async () => {
    expect((await reset(post("/api/demo/reset"))).status).toBe(401);
    expect((await reset(post("/api/demo/reset", undefined, { "x-admin-token": "x" }))).status).toBe(
      401
    );
  });

  it("reset the in-memory demo store with the right token", async () => {
    const res = await reset(post("/api/demo/reset", undefined, ADMIN));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, mode: "demo" });
  });

  it("send validates input and logs a demo message", async () => {
    expect((await send(post("/api/photon/send", "{bad", ADMIN))).status).toBe(400);
    expect((await send(post("/api/photon/send", { courseId: "course_csc413" }, ADMIN))).status).toBe(
      400
    );
    expect(
      (
        await send(
          post("/api/photon/send", { courseId: "../x", messageText: "hi" }, ADMIN)
        )
      ).status
    ).toBe(400);
    expect(
      (
        await send(
          post(
            "/api/photon/send",
            { courseId: "course_csc413", messageText: "x".repeat(2001) },
            ADMIN
          )
        )
      ).status
    ).toBe(400);

    const res = await send(
      post(
        "/api/photon/send",
        { courseId: "course_csc413", messageText: "Deadline update", userId: "someone_else" },
        ADMIN
      )
    );
    expect(res.status).toBe(200);
    const { message } = await res.json();
    expect(message.status).toBe("demo");
    expect(message.userId).toBe("user_demo");
  });

  it("test rejects a malformed body but accepts an empty one", async () => {
    expect((await test(post("/api/photon/test", "{broken", ADMIN))).status).toBe(400);
    expect((await test(post("/api/photon/test", undefined, ADMIN))).status).toBe(200);
  });

  it("test sends a demo connectivity check", async () => {
    const res = await test(post("/api/photon/test", { courseId: "course_csc413" }, ADMIN));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, mode: "demo" });
  });

  it("rate limit repeated calls", async () => {
    let last = 0;
    for (let i = 0; i < 6; i++) last = (await reset(post("/api/demo/reset", undefined, ADMIN))).status;
    expect(last).toBe(429);
  });
});
