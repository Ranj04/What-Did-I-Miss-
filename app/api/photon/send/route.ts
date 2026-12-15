import { NextResponse } from "next/server";
import { sendMessage } from "@/lib/photon";
import { badRequest, serverError } from "@/lib/http";
import { requireAdmin } from "@/lib/security";
import type { Platform } from "@/lib/types";

// POST /api/photon/send
// Body: { courseId, messageText, platform? }
// Admin only: needs ADMIN_TOKEN (x-admin-token header); disabled in production
// until ADMIN_TOKEN is set. The message always goes to the configured channel.
export const runtime = "edge";

const PLATFORMS: Platform[] = ["slack", "discord", "telegram", "whatsapp", "imessage"];
const MAX_TEXT = 2000;
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export async function POST(req: Request) {
  const denied = requireAdmin(req, "photon-send", 10);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return badRequest("invalid JSON body");
  }
  const { courseId, messageText, platform } = body ?? {};

  if (typeof courseId !== "string" || typeof messageText !== "string" || !messageText.trim()) {
    return badRequest("courseId and messageText are required");
  }
  if (!ID_RE.test(courseId)) return badRequest("courseId is invalid");
  if (messageText.length > MAX_TEXT) {
    return badRequest(`messageText must be at most ${MAX_TEXT} characters`);
  }
  if (platform !== undefined && !PLATFORMS.includes(platform as Platform)) {
    return badRequest("platform is not supported");
  }

  try {
    // Single demo student until real auth lands; client-supplied userIds are ignored.
    const message = await sendMessage(platform as Platform | undefined, undefined, messageText, {
      userId: "user_demo",
      courseId,
    });
    return NextResponse.json({ message });
  } catch (err) {
    return serverError("send", err);
  }
}
