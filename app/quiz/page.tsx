import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/nextAuth";
import QuizCreation from "@/components/QuizCreation";

export const metadata = {
  title: "Quiz | Quizo",
  description: "Quiz yourself on anything!",
};

interface Props {
  searchParams: Promise<{
    topic?: string;
  }>;
}

const Quiz = async ({ searchParams }: Props) => {
  const session = await getAuthSession();
  if (!session?.user) {
    redirect("/");
  }

  const params = await searchParams; // must await

  return <QuizCreation topic={params.topic ?? ""} />;
};

export default Quiz;
