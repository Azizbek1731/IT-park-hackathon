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
 *
 * One phrase at a time, and none once the component has left the screen. Next
 * hides a page with <Activity> when the user moves to another one: its effects
 * are cleaned up, but async code keeps running. A phrase that was still loading
 * (an AI reply from /api/tts takes seconds) or queued behind an `await` must not
 * start over the next page.
 */
export function useSpeaker() {
  const playbackRef = useRef<Playback | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  /** Grows with every stop(): a phrase asked for before the latest stop never starts. */
  const generationRef = useRef(0);
  /** False while the component is hidden or unmounted. */
  const shownRef = useRef(true);
  const [active, setActive] = useState<{ id: string; phase: SpeakerPhase } | null>(null);
  const { lang } = useI18n();

  const stop = useCallback(() => {
    generationRef.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    playbackRef.current?.stop();
    playbackRef.current = null;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setActive(null);
  }, []);

  useEffect(() => {
    shownRef.current = true;
    return () => {
      shownRef.current = false;
      stop();
    };
  }, [stop]);

  const play = useCallback(async (id: string, src: string, generation: number): Promise<boolean> => {
    if (!shownRef.current || generation !== generationRef.current) return false;
    const playback = playUrl(src, () => {
      if (generation === generationRef.current) setActive({ id, phase: "playing" });
    });
    playbackRef.current = playback;
    const result = await playback.done;
    if (generation === generationRef.current) setActive(null);
    return result === "ended";
  }, []);

  const speak = useCallback(
    async (phraseId: string) => {
      stop();
      const generation = generationRef.current;
      if (!shownRef.current) return false;
      setActive({ id: phraseId, phase: "loading" });
      // Pre-rendered phrases play instantly and offline; the rest come from /api/tts.
      return play(phraseId, phraseUrl(phraseId, lang), generation);
    },
    [lang, play, stop],
  );

  const speakText = useCallback(
    async (id: string, text: string, token: string) => {
      stop();
      const generation = generationRef.current;
      if (!shownRef.current) return false;
      setActive({ id, phase: "loading" });
      const request = new AbortController();
      requestRef.current = request;
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, token }),
        signal: request.signal,
      }).catch(() => null);
      const audio = response?.ok ? await response.blob().catch(() => null) : null;
      // Stopped while it was loading: a newer phrase, the Stop button, or the page was left.
      if (generation !== generationRef.current) return false;
      requestRef.current = null;
      if (!audio) {
        setActive(null);
        return false;
      }
      const url = URL.createObjectURL(audio);
      objectUrlRef.current = url;
      return play(id, url, generation);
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
