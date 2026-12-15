import { describe, expect, it, vi } from "vitest";
import { badRequest, serverError } from "@/lib/http";

describe("serverError", () => {
  it("logs the detail but returns a generic message", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = serverError("catch-up", new Error("Butterbase GET /users -> 500 secret body"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "catch-up failed" });
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });
});

describe("badRequest", () => {
  it("returns a 400 with the given message", async () => {
    const res = badRequest("courseId is required");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "courseId is required" });
  });
});
