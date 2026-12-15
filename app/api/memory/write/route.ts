import { NextResponse } from "next/server";
import { supersedeMemory, writeMemory } from "@/lib/xtrace";
import { listMemoryRefs } from "@/lib/butterbase";
import { badRequest, serverError } from "@/lib/http";
import { guardRate } from "@/lib/security";
import {
  enumValue,
  idString,
  MEMORY_SOURCES,
  MEMORY_TYPES,
  objectValue,
  optionalId,
  requiredString,
  ValidationError,
} from "@/lib/validation";

// POST /api/memory/write
// Body (write):     { userId, courseId, memoryText, memoryType, source }
// Body (supersede): { supersedesMemoryId, userId, courseId, memoryText, memoryType, source }
export const runtime = "edge";

export async function POST(req: Request) {
  const limited = guardRate(req, "memory-write", 20);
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
    const memoryText = requiredString(body.memoryText, "memoryText", 2_000);
    const memoryType = enumValue(body.memoryType, "memoryType", MEMORY_TYPES, "course_fact");
    const source = enumValue(body.source, "source", MEMORY_SOURCES, "manual");
    const supersedesMemoryId = optionalId(body.supersedesMemoryId, "supersedesMemoryId");

    if (supersedesMemoryId) {
      // Only a memory that belongs to this course can be superseded.
      const existing = (await listMemoryRefs(courseId)).find((m) => m.id === supersedesMemoryId);
      if (!existing) {
        return NextResponse.json(
          { error: "supersedesMemoryId not found in this course" },
          { status: 404 }
        );
      }
      if (existing.status !== "active") {
        return NextResponse.json({ error: "memory is already superseded" }, { status: 409 });
      }
      const result = await supersedeMemory(supersedesMemoryId, {
        userId,
        courseId,
        memoryText,
        memoryType,
        source,
      });
      return NextResponse.json(result);
    }

    const created = await writeMemory({ userId, courseId, memoryText, memoryType, source });
    return NextResponse.json({ created });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("memory write", err);
  }
}
