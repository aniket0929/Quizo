import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

interface OutputFormat {
  [key: string]: string | string[] | OutputFormat;
}

export async function strictOutput(
  systemPrompt: string,
  userPrompt: string | string[],
  outputFormat: OutputFormat,
  numTries: number = 3,
  temperature: number = 0.7,
  verbose: boolean = false
): Promise<any[]> {
  const listInput = Array.isArray(userPrompt);
  const formatHint = JSON.stringify(outputFormat, null, 2);

  let errorMsg = "";

  for (let i = 0; i < numTries; i++) {
    const fullInstruction = `
${systemPrompt}

Your output MUST be valid JSON and match this schema:
${formatHint}

Do not include any text outside the JSON.
${errorMsg}
`;

    try {
      const instructedModel = genAI.getGenerativeModel({
        model: "gemini-2.5-flash",
        systemInstruction: fullInstruction,
      });

      const result = await instructedModel.generateContent({
        contents: [
          { role: "user", parts: [{ text: listInput ? JSON.stringify(userPrompt) : String(userPrompt) }] },
        ],
        generationConfig: { temperature, responseMimeType: "application/json" as any },
      });

      let text = result.response.text();
      if (verbose) console.log("Gemini raw output:", text);

      // Strip markdown code fences if present
      const fencedMatch = text.match(/```[a-zA-Z]*\n([\s\S]*?)\n```/);
      if (fencedMatch && fencedMatch[1]) {
        text = fencedMatch[1].trim();
      } else {
        // Also handle single-line fenced or accidental backticks
        text = text.replace(/^```[a-zA-Z]*\s*/,'').replace(/\s*```$/,'').trim();
      }

      const parsed = JSON.parse(text);

      if (listInput && !Array.isArray(parsed)) {
        throw new Error("Expected array output but got object");
      }

      return listInput ? parsed : [parsed];
    } catch (err: any) {
      errorMsg = `\nThe last attempt failed with error: ${err?.message}. Please try again strictly following JSON format.`;
      console.error("Gemini parsing error:", err);
    }
  }

  return [];
}

export async function generateQuestions(
  systemPrompt: string,
  userPrompt: string[],
  isMcq: boolean
) {
    const schema: Record<string, string>= isMcq
    ? {
        question: "string",
        answer: "string (correct answer)",
        option1: "string",
        option2: "string",
        option3: "string",
      }
    : {
        question: "string",
        answer: "string",
      };

  const raw = await strictOutput(systemPrompt, userPrompt, schema, 3, 0.7, false);

  //  Post-process: strip out extra fields for open-ended
  if (!isMcq) {
    return raw.map((q) => ({
      question: q.question,
      answer: q.answer,
    }));
  }

  return raw;
}
