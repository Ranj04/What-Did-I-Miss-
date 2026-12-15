import { NextResponse } from "next/server";
import { sendTestMessage, getPhotonStatus } from "@/lib/photon";
import { badRequest, serverError } from "@/lib/http";
import { requireAdmin } from "@/lib/security";

// POST /api/photon/test
// Sends "Photon test from What Did I Miss?: messaging integration is connected."
// In demo mode this returns a mock success and logs that demo mode is active.
// Admin only: needs ADMIN_TOKEN (x-admin-token header); disabled in production
// until ADMIN_TOKEN is set.
export const runtime = "edge";

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export async function POST(req: Request) {
  const denied = requireAdmin(req, "photon-test", 5);
  if (denied) return denied;

  // An empty body is fine (defaults apply); a body that isn't valid JSON is not.
  const raw = await req.text();
  let body: unknown = {};
  if (raw.trim()) {
    try {
      body = JSON.parse(raw);
    } catch {
      return badRequest("invalid JSON body");
    }
  }
  const { courseId } = (body ?? {}) as { courseId?: unknown };
  if (courseId !== undefined && (typeof courseId !== "string" || !ID_RE.test(courseId))) {
    return badRequest("courseId is invalid");
  }

  try {
    const status = getPhotonStatus();
    const message = await sendTestMessage("user_demo", courseId);
    return NextResponse.json({
      ok: message.status !== "failed",
      mode: status.mode,
      via: status.via,
      message,
      note:
        status.mode === "demo"
          ? "Demo mode is active — the message was logged, not sent to a real platform."
          : `Sent via ${status.via} to ${status.platform}.`,
    });
  } catch (err) {
    return serverError("test", err);
  }
}
