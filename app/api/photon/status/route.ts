import { NextResponse } from "next/server";
import { getPhotonStatus } from "@/lib/photon";
import { listPhotonMessages } from "@/lib/butterbase";
import { badRequest, serverError } from "@/lib/http";
import { idString, ValidationError } from "@/lib/validation";

// GET /api/photon/status?courseId=...
// Returns Photon connectivity + the last logged message status.
export const runtime = "edge";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const courseId = idString(searchParams.get("courseId") ?? "course_csc413", "courseId");
    const status = getPhotonStatus();

    let lastMessage = null;
    try {
      const messages = await listPhotonMessages(courseId);
      const last = messages[messages.length - 1];
      if (last) {
        lastMessage = {
          status: last.status,
          direction: last.direction,
          platform: last.platform,
          createdAt: last.createdAt,
          providerMessageId: last.providerMessageId ?? null,
        };
      }
    } catch {
      /* status should still return even if the log read fails */
    }

    return NextResponse.json({ ...status, lastMessage });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("status", err);
  }
}
