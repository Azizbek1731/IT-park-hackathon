import { connection } from "next/server";
import { isOpenAIConfigured, TEXT_MODEL } from "@/lib/ai/openai";
import { getSttProvider } from "@/lib/speech/stt";
import { ttsEngine } from "@/lib/speech/tts";

/** Which AI engines are live right now; shown as status chips in the app header. */
export async function GET() {
  // Read at request time: the server's own keys decide, not the machine that built the app.
  await connection();
  const tts = await ttsEngine();
  return Response.json(
    {
      tts,
      stt: getSttProvider(),
      llm: isOpenAIConfigured() ? TEXT_MODEL : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
