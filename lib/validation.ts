import type { MemorySource, MemoryType, SourceType } from "./types";
import type { QuizQuestion } from "./rocketride";

export const MEMORY_TYPES = [
  "learning_gap",
  "deadline",
  "course_fact",
  "preference",
  "clarification",
] as const satisfies readonly MemoryType[];

export const SOURCE_TYPES = [
  "syllabus",
  "lecture_slides",
  "assignment",
  "announcement",
  "notes",
  "group_chat_summary",
  "other",
] as const satisfies readonly SourceType[];

export const MEMORY_SOURCES = [
  "ingestion",
  "catchup",
  "quiz",
  "contradiction",
  "manual",
] as const satisfies readonly MemorySource[];

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function objectValue(value: unknown, field = "body"): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ValidationError(`${field} must be an object`);
  }
  return value as Record<string, unknown>;
}

export function requiredString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`${field} is required`);
  }
  if (value.length > maxLength) {
    throw new ValidationError(`${field} is too long`);
  }
  return value;
}

export function optionalString(
  value: unknown,
  field: string,
  maxLength: number,
  fallback = ""
): string {
  if (value === undefined) return fallback;
  if (typeof value !== "string") {
    throw new ValidationError(`${field} must be a string`);
  }
  if (value.length > maxLength) {
    throw new ValidationError(`${field} is too long`);
  }
  return value;
}

export function idString(value: unknown, field: string): string {
  const id = requiredString(value, field, 128);
  if (!ID_PATTERN.test(id)) {
    throw new ValidationError(`${field} is invalid`);
  }
  return id;
}

export function optionalId(value: unknown, field: string): string | undefined {
  return value === undefined ? undefined : idString(value, field);
}

export function enumValue<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
  fallback?: T
): T {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new ValidationError(`${field} is invalid`);
  }
  return value as T;
}

export function dateString(value: unknown, field: string, fallback?: string): string {
  const date = value === undefined ? fallback : value;
  if (typeof date !== "string" || date.trim().length === 0 || Number.isNaN(Date.parse(date))) {
    throw new ValidationError(`${field} is invalid`);
  }
  return date;
}

export function quizQuestion(value: unknown): QuizQuestion {
  const question = objectValue(value, "question");
  const text = requiredString(question.question, "question.question", 2_000);
  const correctAnswer = requiredString(question.correctAnswer, "question.correctAnswer", 2_000);
  const conceptTag = requiredString(question.conceptTag, "question.conceptTag", 2_000);
  const explanation = requiredString(question.explanation, "question.explanation", 2_000);

  return {
    ...question,
    question: text,
    correctAnswer,
    conceptTag,
    explanation,
  } as unknown as QuizQuestion;
}
