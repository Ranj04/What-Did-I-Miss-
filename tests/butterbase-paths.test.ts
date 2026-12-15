import { afterEach, describe, expect, it, vi } from "vitest";

describe("Butterbase REST paths", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("encodes row ids before putting them in live-mode paths", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUTTERBASE_URL", "https://example.invalid");
    vi.stubEnv("BUTTERBASE_API_KEY", "test");
    vi.stubEnv("BUTTERBASE_APP_ID", "app_test");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      void input;
      return new Response(
        JSON.stringify({
          id: "a/../b",
          user_id: "user_demo",
          course_id: "course_csc413",
          created_at: "2026-01-01T00:00:00.000Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules();

    const { getCatchUpSession } = await import("@/lib/butterbase");
    await getCatchUpSession("a/../b");

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "https://example.invalid/v1/app_test/catchup_sessions/a%2F..%2Fb"
    );
  });

  it("encodes row ids in live-mode patch paths", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUTTERBASE_URL", "https://example.invalid");
    vi.stubEnv("BUTTERBASE_API_KEY", "test");
    vi.stubEnv("BUTTERBASE_APP_ID", "app_test");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return new Response(JSON.stringify({ id: "a/../b", status: "submitted" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules();

    const { updateAssignment } = await import("@/lib/butterbase");
    await updateAssignment("a/../b", { status: "submitted" });

    expect(String(fetchMock.mock.calls[0][0])).toContain("/assignments/a%2F..%2Fb");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PATCH");
  });

  it("encodes row ids in live-mode delete paths", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUTTERBASE_URL", "https://example.invalid");
    vi.stubEnv("BUTTERBASE_API_KEY", "test");
    vi.stubEnv("BUTTERBASE_APP_ID", "app_test");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      const url = String(input);
      const rows = url.includes("/courses?") ? [{ id: "a/../b" }] : [];
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules();

    const { wipeDemo } = await import("@/lib/butterbase");
    await wipeDemo();

    const deleteCall = fetchMock.mock.calls.find(([, init]) => init?.method === "DELETE");
    expect(deleteCall).toBeDefined();
    expect(String(deleteCall?.[0])).toContain("/courses/a%2F..%2Fb");
  });
});
