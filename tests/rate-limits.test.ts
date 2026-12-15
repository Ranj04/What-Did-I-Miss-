import { beforeEach, describe, expect, it } from "vitest";
import { POST as createCourse } from "@/app/api/courses/route";
import { POST as memorySearch } from "@/app/api/memory/search/route";
import { resetRateLimits } from "@/lib/security";

function post(path: string, body: unknown, ip: string) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

beforeEach(() => resetRateLimits());

describe("memory search input", () => {
  it("requires reply to be a boolean", async () => {
    const res = await memorySearch(
      post("/api/memory/search", { query: "chat", courseId: "course_csc413", reply: "false" }, "10.0.0.9")
    );
    expect(res.status).toBe(400);
  });
});

describe("public write routes are rate limited per client", () => {
  it("returns 429 after the per-minute limit, without blocking other clients", async () => {
    // Bodies are invalid on purpose: the limiter runs before validation, so no
    // course is created.
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await createCourse(post("/api/courses", {}, "10.0.0.1"))).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
    expect((await createCourse(post("/api/courses", {}, "10.0.0.2"))).status).toBe(400);
  });

  it("limits the LLM-backed memory search", async () => {
    let last = 0;
    for (let i = 0; i < 21; i++) {
      last = (await memorySearch(post("/api/memory/search", {}, "10.0.0.3"))).status;
    }
    expect(last).toBe(429);
  });
});
