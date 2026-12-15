import { NextResponse } from "next/server";
import { getCourse, listMaterials } from "@/lib/butterbase";
import { runQuizGenerationPipeline } from "@/lib/rocketride";
import { badRequest, serverError } from "@/lib/http";
import { idString, ValidationError } from "@/lib/validation";

// GET /api/quiz/questions?courseId=... — RocketRide C generates practice questions.
export const runtime = "edge";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const courseId = idString(searchParams.get("courseId") ?? undefined, "courseId");
    const course = await getCourse(courseId);
    if (!course) {
      return NextResponse.json({ error: "course not found" }, { status: 404 });
    }
    const materials = await listMaterials(courseId);
    const questions = await runQuizGenerationPipeline({ course, materials });
    return NextResponse.json({ questions });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("quiz questions", err);
  }
}
