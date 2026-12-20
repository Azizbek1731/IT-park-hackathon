import { z } from "zod";
import { generateText, isOpenAIConfigured } from "@/lib/ai/openai";
import { getRequestI18n } from "@/i18n/request";
import { CALL_INSTRUCTIONS, companionInstructions, hasRedFlag, redFlagReply, splitSentences } from "@/lib/ai/companion";
import { signText } from "@/lib/ai/sign";
import { apiAccount } from "@/lib/auth/access";

const Chat = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(500),
      }),
    )
    .min(1)
    .max(12),
  /** "call": hands-free voice call, replies are kept to one short sentence. */
  mode: z.enum(["chat", "call"]).default("chat"),
});

/** Every sentence is signed separately, so the client can voice them one by one. */
function reply(text: string, alert: boolean) {
  return Response.json({
    reply: text,
    token: signText(text),
    parts: splitSentences(text).map((part) => ({ text: part, token: signText(part) })),
    alert,
  });
}

/** Companion reply: GPT writes the text, the client then voices it (Gemini TTS or Navoiy). */
export async function POST(request: Request) {
  // Paid AI: only for signed-in accounts.
  const account = await apiAccount(["patient", "doctor", "admin"]);
  if (account instanceof Response) return account;
  const { lang, t } = await getRequestI18n();
  const parsed = Chat.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") {
    return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  }
  const { messages, mode } = parsed.data;

  if (hasRedFlag(messages.at(-1)!.content)) return reply(redFlagReply(lang), true);
  if (!isOpenAIConfigured()) {
    return Response.json(
      { code: "llm_not_configured", error: t("AI matn generatsiyasi sozlanmagan (OPENAI_API_KEY).") },
      { status: 503 },
    );
  }

  try {
    const text = await generateText({
      instructions: mode === "call" ? companionInstructions(lang) + CALL_INSTRUCTIONS : companionInstructions(lang),
      input: messages,
      // Someone is waiting in a conversation: after 12 s, asking them to try again beats a silent retry.
      timeoutMs: 12_000,
      maxRetries: 0,
      maxOutputTokens: 1000,
    });
    if (!text) throw new Error("empty reply");
    return reply(text, hasRedFlag(text));
  } catch (error) {
    console.error("AI chat failed", error);
    return Response.json({ error: t("AI javob bera olmadi. Birozdan keyin urinib koʻring.") }, { status: 502 });
  }
}
