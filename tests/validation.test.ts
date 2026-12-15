import { describe, expect, it } from "vitest";
import {
  dateString,
  enumValue,
  idString,
  MEMORY_TYPES,
  objectValue,
  optionalString,
  quizQuestion,
  requiredString,
  SOURCE_TYPES,
  ValidationError,
} from "@/lib/validation";

describe("string validation", () => {
  it("accepts bounded required and optional strings", () => {
    expect(requiredString("hello", "query", 5)).toBe("hello");
    expect(optionalString(undefined, "name", 200, "fallback")).toBe("fallback");
  });

  it("rejects blank, non-string, and oversized values", () => {
    expect(() => requiredString("  ", "query", 2_000)).toThrow("query is required");
    expect(() => requiredString(42, "query", 2_000)).toThrow(ValidationError);
    expect(() => requiredString("x".repeat(2_001), "query", 2_000)).toThrow(
      "query is too long"
    );
  });
});

describe("structured validation", () => {
  it("accepts safe ids and rejects path-like ids", () => {
    expect(idString("course_123-test", "courseId")).toBe("course_123-test");
    expect(() => idString("a/../b", "courseId")).toThrow("courseId is invalid");
    expect(() => idString("x".repeat(129), "courseId")).toThrow("courseId is too long");
  });

  it("validates dates and declared enums", () => {
    expect(dateString("2026-06-02T00:00:00.000Z", "missedEndDate")).toBe(
      "2026-06-02T00:00:00.000Z"
    );
    expect(() => dateString("not-a-date", "missedEndDate")).toThrow(
      "missedEndDate is invalid"
    );
    expect(enumValue("deadline", "memoryType", MEMORY_TYPES)).toBe("deadline");
    expect(enumValue("notes", "sourceType", SOURCE_TYPES)).toBe("notes");
    expect(() => enumValue("unknown", "memoryType", MEMORY_TYPES)).toThrow(
      "memoryType is invalid"
    );
  });

  it("requires JSON objects", () => {
    expect(objectValue({ ok: true })).toEqual({ ok: true });
    expect(() => objectValue([])).toThrow("body must be an object");
  });

  it("validates every quiz field used by grading", () => {
    const valid = {
      question: "Which protocol stays open?",
      correctAnswer: "WebSocket",
      conceptTag: "rest_vs_websocket",
      explanation: "WebSocket is persistent.",
    };
    expect(quizQuestion(valid).correctAnswer).toBe("WebSocket");
    expect(() => quizQuestion({ ...valid, explanation: 3 })).toThrow(
      "question.explanation is required"
    );
    expect(() => quizQuestion({ ...valid, question: "x".repeat(2_001) })).toThrow(
      "question.question is too long"
    );
  });
});
