import { z } from "zod";
import { generateText, isOpenAIConfigured } from "./openai";

const SessionTexts = z.object({ patient: z.string().min(1).max(400), doctor: z.string().min(1).max(1500) });

/**
 * One exercise session in words, written by GPT from the measured numbers: a
 * sentence for the patient and a note for the doctor. Null when GPT is
 * unavailable; the callers then use their template texts.
 */
export async function writeSessionTexts(instructions: string, data: unknown) {
  if (!isOpenAIConfigured()) return null;
  try {
    const raw = await generateText({
      instructions,
      input: JSON.stringify(data),
      // The patient waits on "Saqlanmoqda" and the template text is ready: never make them wait for a retry.
      timeoutMs: 15_000,
      maxRetries: 0,
      maxOutputTokens: 2000,
    });
    return SessionTexts.parse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")));
  } catch (error) {
    console.error("Session report AI failed, using template", error);
    return null;
  }
}
