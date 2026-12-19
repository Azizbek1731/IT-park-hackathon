"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { phraseUrl } from "./phrase-url";
import { playUrl, type Playback } from "./audio-context";

export type SpeakerPhase = "loading" | "playing";

/**
 * Plays Uzbek speech through the shared, tap-unlocked AudioContext, so it also
 * works on phones when the audio arrives seconds after the tap:
 * - speak(phraseId): a known phrase, from the pre-rendered file or /api/tts.
 * - speakText(text, token): AI-generated text signed by our server.
 * Returns false when no TTS engine is available, so the UI keeps showing text.
 */
export function useSpeaker() {
  const playbackRef = useRef<Playback | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [active, setActive] = useState<{ id: string; phase: SpeakerPhase } | null>(null);
  const { lang } = useI18n();

  const stop = useCallback(() => {
    playbackRef.current?.stop();
    playbackRef.current = null;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback(async (id: string, src: string): Promise<boolean> => {
    const playback = playUrl(src, () => setActive({ id, phase: "playing" }));
    playbackRef.current = playback;
    const result = await playback.done;
    setActive((current) => (current?.id === id ? null : current));
    return result === "ended";
  }, []);

  const speak = useCallback(
    async (phraseId: string) => {
      stop();
      setActive({ id: phraseId, phase: "loading" });
      // Pre-rendered phrases play instantly and offline; the rest come from /api/tts.
      return play(phraseId, phraseUrl(phraseId, lang));
    },
    [lang, play, stop],
  );

  const speakText = useCallback(
    async (id: string, text: string, token: string) => {
      stop();
      setActive({ id, phase: "loading" });
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, token }),
      }).catch(() => null);
      if (!response?.ok) {
        setActive(null);
        return false;
      }
      const url = URL.createObjectURL(await response.blob());
      objectUrlRef.current = url;
      return play(id, url);
    },
    [play, stop],
  );

  return {
    speak,
    speakText,
    stop,
    /** Kept for components that only need the id being spoken. */
    speakingId: active?.id ?? null,
    active,
  };
}
