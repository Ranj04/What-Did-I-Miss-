import { NextResponse } from "next/server";
import { createCourse, listCourses } from "@/lib/butterbase";
import { badRequest, serverError } from "@/lib/http";
import { guardRate } from "@/lib/security";
import {
  objectValue,
  optionalString,
  requiredString,
  ValidationError,
} from "@/lib/validation";

// GET  /api/courses        — list courses for the demo user
// POST /api/courses        — create a course
export const runtime = "edge";

export async function GET() {
  try {
    const courses = await listCourses("user_demo");
    return NextResponse.json({ courses });
  } catch (err) {
    return serverError("list courses", err);
  }
}

export async function POST(req: Request) {
  const limited = guardRate(req, "courses-create", 10);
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
    const name = requiredString(body.name, "name", 200);
    const professor = optionalString(body.professor, "professor", 200);
    const term = optionalString(body.term, "term", 200);
    const description = optionalString(body.description, "description", 2_000);
    const currentUnit = optionalString(body.currentUnit, "currentUnit", 200);
    const currentProject = optionalString(body.currentProject, "currentProject", 200);

    const course = await createCourse({
      userId,
      name,
      professor,
      term,
      description,
      currentUnit,
      currentProject,
    });
    return NextResponse.json({ course });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("create course", err);
  }
}
