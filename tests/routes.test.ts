import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as generateCatchUp } from "@/app/api/catchup/generate/route";
import { POST as createCourse } from "@/app/api/courses/route";
import { POST as writeMemory } from "@/app/api/memory/write/route";
import { POST as submitQuiz } from "@/app/api/quiz/submit/route";
import { resetDb } from "@/lib/store";
import { resetRateLimits } from "@/lib/security";

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("API route validation and errors", () => {
  beforeEach(() => {
    resetDb();
    resetRateLimits();
  });

  it("returns 400 for missing fields", async () => {
    const res = await generateCatchUp(jsonRequest("http://localhost/api/catchup/generate", {}));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "courseId is required" });
  });

  it("returns 400 for oversized fields", async () => {
    const res = await createCourse(
      jsonRequest("http://localhost/api/courses", { name: "x".repeat(201) })
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "name is too long" });
  });

  it("returns 400 for invalid JSON", async () => {
    const req = new Request("http://localhost/api/memory/write", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{broken",
    });
    const res = await writeMemory(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid JSON" });
  });

  it("returns 400 for an incomplete quiz question", async () => {
    const res = await submitQuiz(
      jsonRequest("http://localhost/api/quiz/submit", {
        courseId: "course_csc413",
        question: { question: "Which protocol?" },
        studentAnswer: "WebSocket",
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("question.correctAnswer is required");
  });

  it("accepts a valid memory write and ignores a client userId", async () => {
    const res = await writeMemory(
      jsonRequest("http://localhost/api/memory/write", {
        userId: "attacker_selected_user",
        courseId: "course_csc413",
        memoryText: "The room token is reused for WebSocket connections.",
        memoryType: "clarification",
      })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).created.userId).toBe("user_demo");
  });

  it("only supersedes a memory that belongs to the given course", async () => {
    const first = await writeMemory(
      jsonRequest("http://localhost/api/memory/write", {
        courseId: "course_other",
        memoryText: "Quiz moved to Monday.",
        memoryType: "deadline",
      })
    );
    const otherId = (await first.json()).created.id as string;

    const cross = await writeMemory(
      jsonRequest("http://localhost/api/memory/write", {
        courseId: "course_csc413",
        memoryText: "Quiz moved to Tuesday.",
        memoryType: "deadline",
        supersedesMemoryId: otherId,
      })
    );
    expect(cross.status).toBe(404);

    const same = await writeMemory(
      jsonRequest("http://localhost/api/memory/write", {
        courseId: "course_other",
        memoryText: "Quiz moved to Tuesday.",
        memoryType: "deadline",
        supersedesMemoryId: otherId,
      })
    );
    expect(same.status).toBe(200);
    expect((await same.json()).superseded.status).toBe("superseded");

    const again = await writeMemory(
      jsonRequest("http://localhost/api/memory/write", {
        courseId: "course_other",
        memoryText: "Quiz moved to Wednesday.",
        memoryType: "deadline",
        supersedesMemoryId: otherId,
      })
    );
    expect(again.status).toBe(409);
  });

  it("accepts a valid catch-up request and ignores a client userId", async () => {
    const res = await generateCatchUp(
      jsonRequest("http://localhost/api/catchup/generate", {
        userId: "attacker_selected_user",
        courseId: "course_csc413",
        question: "What did I miss?",
        missedStartDate: "2026-05-25T00:00:00.000Z",
        missedEndDate: "2026-06-02T00:00:00.000Z",
      })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).session.userId).toBe("user_demo");
  });

  it("hides details from a forced server error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await generateCatchUp(
      jsonRequest("http://localhost/api/catchup/generate", {
        courseId: "course_missing",
        question: "What did I miss?",
      })
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "catch-up failed" });
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });
});
