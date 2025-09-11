import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";
import { z } from "zod";
import axios from "axios";
import { quizCreationSchema } from "@/app/schemas/form/quiz";
import { getAuthSession } from "@/lib/nextAuth";
import { generateQuestions } from "@/lib/gemini";


export async function POST(req: Request, res: Response) {
  try {
    const session = await getAuthSession();
    if (!session?.user) {
      return NextResponse.json(
        { error: "You must be logged in to create a game." },
        {
          status: 401,
        }
      );
    }   
    const body = await req.json();
    const { topic, type, amount } = quizCreationSchema.parse(body);
    const game = await prisma.game.create({
      data: {
        gameType: type,
        timeStarted: new Date(),
        userId: session.user.id,
        topic,
      },
    });
    await prisma.topic_count.upsert({
      where: {
        topic,
      },
      create: {
        topic,
        count: 1,
      },
      update: {
        count: {
          increment: 1,
        },
      },
    });

    // Generate questions directly to avoid external HTTP dependency
    const systemPrompt =
      type === "mcq"
        ? "You are a helpful AI that generates multiple choice questions (MCQ). Each question must have exactly 3 options and 1 correct answer. Each option and answer must be max 15 words."
        : "You are a helpful AI that generates open-ended questions with short answers (max 15 words).";

    const userPrompt = Array.from({ length: amount }, () =>
      `Generate a challenging ${type} question about ${topic}.`
    );

    const generated = await generateQuestions(
      systemPrompt,
      userPrompt,
      type === "mcq"
    );
    const data = { questions: generated } as const;

    if (!data?.questions || data.questions.length === 0) {
      // cleanup created game and revert topic count increment
      await prisma.game.delete({ where: { id: game.id } });
      await prisma.topic_count.update({
        where: { topic },
        data: { count: { decrement: 1 } },
      });
      return NextResponse.json(
        { error: "No questions generated. Please try again." },
        { status: 502 }
      );
    }

    if (type === "mcq") {
      type mcqQuestion = {
        question: string;
        answer: string;
        option1: string;
        option2: string;
        option3: string;
      };

      const manyData = data.questions.map((question: mcqQuestion) => {
        // Build exactly 3 options: 2 distractors + correct answer
        const allDistractors = [
          question.option1,
          question.option2,
          question.option3,
        ].filter((opt) => opt && opt.trim().length > 0 && opt !== question.answer);
        // Shuffle and take first two
        const twoDistractors = allDistractors
          .sort(() => Math.random() - 0.5)
          .slice(0, 2);
        const options = [...twoDistractors, question.answer].sort(
          () => Math.random() - 0.5
        );
        return {
          question: question.question,
          answer: question.answer,
          options: JSON.stringify(options),
          gameId: game.id,
          questionType: "mcq" as any,
        };
      });

      if (manyData.length === 0) {
        await prisma.game.delete({ where: { id: game.id } });
        await prisma.topic_count.update({
          where: { topic },
          data: { count: { decrement: 1 } },
        });
        return NextResponse.json(
          { error: "No MCQ questions to save." },
          { status: 502 }
        );
      }
      await prisma.question.createMany({ data: manyData });
    } else if (type === "open_ended") {
      type openQuestion = {
        question: string;
        answer: string;
      };
      const openData = data.questions.map((question: openQuestion) => ({
        question: question.question,
        answer: question.answer,
        gameId: game.id,
        questionType: "open_ended" as any,
      }));
      if (openData.length === 0) {
        await prisma.game.delete({ where: { id: game.id } });
        await prisma.topic_count.update({
          where: { topic },
          data: { count: { decrement: 1 } },
        });
        return NextResponse.json(
          { error: "No open-ended questions to save." },
          { status: 502 }
        );
      }
      await prisma.question.createMany({ data: openData });
    }

    return NextResponse.json({ gameId: game.id }, { status: 200 });
  } catch (error) {
    console.error("API /game error:", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues },
        {
          status: 400,
        }
      );
    } else {
      return NextResponse.json(
        { error: "An unexpected error occurred." },
        {
          status: 500,
        }
      );
    }
  }
}
export async function GET(req: Request, res: Response) {
  try {
    const session = await getAuthSession();
    if (!session?.user) {
      return NextResponse.json(
        { error: "You must be logged in to create a game." },
        {
          status: 401,
        }
      );
    }
    const url = new URL(req.url);
    const gameId = url.searchParams.get("gameId");
    if (!gameId) {
      return NextResponse.json(
        { error: "You must provide a game id." },
        {
          status: 400,
        }
      );
    }

    const game = await prisma.game.findUnique({
      where: {
        id: gameId,
      },
      include: {
        questions: true,
      },
    });
    if (!game) {
      return NextResponse.json(
        { error: "Game not found." },
        {
          status: 404,
        }
      );
    }

    return NextResponse.json(
      { game },
      {
        status: 200,
      }
    );
  } catch (error) {
    return NextResponse.json(
      { error: "An unexpected error occurred." },
      {
        status: 500,
      }
    );
  }
}