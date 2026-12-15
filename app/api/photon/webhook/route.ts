import { NextResponse } from "next/server";
import { handleIncomingMessage, sendMessage } from "@/lib/photon";
import { searchMemory } from "@/lib/xtrace";
import { runPhotonReplyPipeline } from "@/lib/rocketride";
import { badRequest, serverError } from "@/lib/http";
import { guardRate, verifyWebhookSecret } from "@/lib/security";
import type { Platform } from "@/lib/types";

// POST /api/photon/webhook
// Inbound message from the messaging platform. Stores it, then generates and
// sends a memory-aware reply (RocketRide E + XTrace recall + Photon send).
// Requires PHOTON_WEBHOOK_SECRET (x-photon-webhook-secret header or `secret` in
// the body); in production the route refuses all requests until it is set.
export const runtime = "edge";

const PLATFORMS: Platform[] = ["slack", "discord", "telegram", "whatsapp", "imessage"];
const MAX_TEXT = 2000;
const MAX_ID = 128;

function optionalId(v: unknown): v is string | undefined {
  return v === undefined || (typeof v === "string" && v.length > 0 && v.length <= MAX_ID);
}

export async function POST(req: Request) {
  const limited = guardRate(req, "photon-webhook", 30);
  if (limited) return limited;

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return badRequest("invalid JSON body");
  }
  if (!payload || typeof payload !== "object") return badRequest("invalid JSON body");

  const denied = verifyWebhookSecret(req, payload.secret);
  if (denied) return denied;

  const { text, platform, userId, courseId } = payload;
  if (typeof text !== "string" || !text.trim()) return badRequest("text is required");
  if (text.length > MAX_TEXT) return badRequest(`text must be at most ${MAX_TEXT} characters`);
  if (platform !== undefined && !PLATFORMS.includes(platform as Platform)) {
    return badRequest("platform is not supported");
  }
  if (!optionalId(userId)) return badRequest("userId is invalid");
  if (!optionalId(courseId)) return badRequest("courseId is invalid");

  try {
    const { stored } = await handleIncomingMessage({
      text,
      platform: platform as Platform | undefined,
      userId,
      courseId,
    });

    const memories = await searchMemory(stored.messageText, {
      courseId: stored.courseId,
      userId: stored.userId,
      includeSuperseded: false,
    });
    const replyText = await runPhotonReplyPipeline({
      incomingText: stored.messageText,
      memories,
    });
    const reply = await sendMessage(stored.platform, undefined, replyText, {
      userId: stored.userId,
      courseId: stored.courseId,
    });

    return NextResponse.json({ stored, reply });
  } catch (err) {
    return serverError("webhook", err);
  }
}
