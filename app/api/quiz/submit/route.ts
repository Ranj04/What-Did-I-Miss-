import { NextResponse } from "next/server";
import { storeQuizAttempt } from "@/lib/butterbase";
import { gradeQuizAnswer, type QuizQuestion } from "@/lib/rocketride";
import { sendPracticeNudge } from "@/lib/photon";
import { writeMemory } from "@/lib/xtrace";
import { badRequest, serverError } from "@/lib/http";
import { guardRate } from "@/lib/security";
import {
  idString,
  objectValue,
  quizQuestion,
  requiredString,
  ValidationError,
} from "@/lib/validation";

// POST /api/quiz/submit
// Pipeline C: grade -> detect weakness -> store attempt (Butterbase)
//             -> learning-gap memory (XTrace) -> practice nudge (Photon)
export const runtime = "edge";

export async function POST(req: Request) {
  const limited = guardRate(req, "quiz-submit", 20);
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
    const question: QuizQuestion = quizQuestion(body.question);
    const studentAnswer = requiredString(body.studentAnswer, "studentAnswer", 2_000);

    const grade = await gradeQuizAnswer({ question, studentAnswer });

    const attempt = await storeQuizAttempt({
      userId,
      courseId,
      question: question.question,
      studentAnswer,
      correctAnswer: grade.correctAnswer,
      isCorrect: grade.isCorrect,
      conceptTag: grade.conceptTag,
    });

    let learningGapMemory = null;
    let nudge = null;
    if (!grade.isCorrect && grade.learningGapMemory) {
      // XTrace — remember the specific misunderstanding.
      learningGapMemory = await writeMemory({
        userId,
        courseId,
        memoryText: grade.learningGapMemory,
        memoryType: "learning_gap",
        source: "quiz",
      });
      // Photon — nudge with a targeted practice prompt.
      nudge = await sendPracticeNudge(
        userId,
        courseId,
        "Review the difference between REST (login/room list) and WebSocket (live messages)."
      );
    }

    return NextResponse.json({ grade, attempt, learningGapMemory, nudge });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    return serverError("quiz submit", err);
  }
}
