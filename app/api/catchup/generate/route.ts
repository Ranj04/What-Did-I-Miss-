import { NextResponse } from "next/server";
import { runCatchUpAgent } from "@/lib/agents";
import { badRequest, serverError } from "@/lib/http";
import { guardRate } from "@/lib/security";
import {
  dateString,
  idString,
  objectValue,
  requiredString,
  ValidationError,
} from "@/lib/validation";

// POST /api/catchup/generate
// Body: { userId, courseId, question, missedStartDate, missedEndDate }
// Runs the multi-tool catch-up agent (Butterbase + XTrace + RocketRide + Photon).
export const runtime = "edge";

export async function POST(req: Request) {
  const limited = guardRate(req, "catchup", 10);
  if (limited) return limited;

  try {
    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return badRequest("invalid JSON");
    }
    const body = objectValue(json);
    const userId = "user_demo";
    const courseId = idString(body.courseId, "courseId");
    const question = requiredString(body.question, "question", 2_000);
    const missedStartDate = dateString(
      body.missedStartDate,
      "missedStartDate",
      "2026-05-25T00:00:00.000Z"
    );
    const missedEndDate = dateString(
      body.missedEndDate,
      "missedEndDate",
      "2026-06-02T00:00:00.000Z"
    );

    const result = await runCatchUpAgent({
      userId,
      courseId,
      question,
      missedStartDate,
      missedEndDate,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("catch-up", err);
  }
}
