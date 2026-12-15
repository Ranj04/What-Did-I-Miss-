import { NextResponse } from "next/server";
import { searchMemory } from "@/lib/xtrace";
import { runPhotonReplyPipeline } from "@/lib/rocketride";
import { badRequest, serverError } from "@/lib/http";
import { guardRate } from "@/lib/security";
import {
  idString,
  objectValue,
  requiredString,
  ValidationError,
} from "@/lib/validation";

// POST /api/memory/search
// Body: { query, courseId, userId?, reply? }
// Searches XTrace; when reply=true, also returns a memory-aware answer
// (RocketRide E) — this powers "Explain the chat connection part."
export const runtime = "edge";

export async function POST(req: Request) {
  const limited = guardRate(req, "memory-search", 20);
  if (limited) return limited;

  try {
    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return badRequest("invalid JSON");
    }
    const body = objectValue(json);
    const query = requiredString(body.query, "query", 2_000);
    const courseId = idString(body.courseId, "courseId");
    const userId = "user_demo";
    const reply = body.reply ?? false;
    if (typeof reply !== "boolean") return badRequest("reply must be a boolean");

    const matches = await searchMemory(query, { courseId, userId, includeSuperseded: false });

    let answer: string | undefined;
    if (reply) {
      answer = await runPhotonReplyPipeline({ incomingText: query, memories: matches });
    }

    return NextResponse.json({ matches, answer });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("memory search", err);
  }
}
