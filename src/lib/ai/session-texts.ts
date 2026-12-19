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
    const raw = await generateText({ instructions, input: JSON.stringify(data) });
    return SessionTexts.parse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")));
  } catch (error) {
    console.error("Session report AI failed, using template", error);
    return null;
  }
}
