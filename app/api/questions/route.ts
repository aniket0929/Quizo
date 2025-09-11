import { getQuestionsSchema } from "@/app/schemas/questions";
import { generateQuestions } from "@/lib/gemini";
import { getAuthSession } from "@/lib/nextAuth";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export const runtime = "nodejs";
export const maxDuration = 500;

// POST: /api/questions
export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    // 🔐 Uncomment if login required
    // if (!session?.user) {
    //   return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    // }

    const body = await req.json();
    const { amount, topic, type } = getQuestionsSchema.parse(body);

    const systemPrompt =
      type === "mcq"
        ? "You are a helpful AI that generates multiple choice questions (MCQ). Each question must have exactly 3 options and 1 correct answer. Each option and answer must be max 15 words."
        : "You are a helpful AI that generates open-ended questions with short answers (max 15 words).";

    const userPrompt = Array.from({ length: amount }, () =>
      `Generate a challenging ${type} question about ${topic}.`
    );

    const questions = await generateQuestions(
      systemPrompt,
      userPrompt,
      type === "mcq"
    );

    return NextResponse.json({ questions }, { status: 200 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 });
    }
    console.error("Gemini error:", error);
    return NextResponse.json({ error: "Unexpected error" }, { status: 500 });
  }
}
