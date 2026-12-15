import { NextResponse } from "next/server";
import { storeMaterial } from "@/lib/butterbase";
import { runDocumentIngestionPipeline } from "@/lib/rocketride";
import { writeMemory } from "@/lib/xtrace";
import { badRequest, serverError } from "@/lib/http";
import { guardRate } from "@/lib/security";
import {
  enumValue,
  idString,
  objectValue,
  optionalString,
  SOURCE_TYPES,
  ValidationError,
} from "@/lib/validation";

// POST /api/materials/ingest
// Pipeline A: parse -> classify -> extract -> store (Butterbase) -> memory (XTrace)
export const runtime = "edge";

export async function POST(req: Request) {
  const limited = guardRate(req, "materials-ingest", 10);
  if (limited) return limited;

  try {
    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return badRequest("invalid JSON");
    }
    const body = objectValue(json);
    const courseId = idString(body.courseId, "courseId");
    const userId = "user_demo";
    const fileName = optionalString(body.fileName, "fileName", 255, "Untitled.txt");
    const materialType = optionalString(body.materialType, "materialType", 100, "text/plain");
    const sourceType = enumValue(body.sourceType, "sourceType", SOURCE_TYPES, "other");
    const parsedText = optionalString(body.parsedText, "parsedText", 100_000);
    const fileUrl = optionalString(
      body.fileUrl,
      "fileUrl",
      2_000,
      `mock://storage/${Date.now()}`
    );

    // RocketRide A — extract structured data from the raw text.
    const extraction = await runDocumentIngestionPipeline({
      fileName,
      parsedText,
      sourceType,
    });

    // Butterbase — persist the material row.
    const material = await storeMaterial({
      courseId,
      fileName,
      materialType,
      fileUrl,
      parsedText,
      sourceType: extraction.sourceType,
    });

    // XTrace — write durable facts / clarifications as memory.
    const memoriesWritten = [];
    for (const fact of extraction.durableFacts) {
      memoriesWritten.push(
        await writeMemory({
          userId,
          courseId,
          memoryText: fact,
          memoryType: "clarification",
          source: "ingestion",
        })
      );
    }

    return NextResponse.json({ material, extraction, memoriesWritten });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("ingest", err);
  }
}
