"use client";

import { Camera, Check, LoaderCircle, PersonStanding, ShieldCheck, SkipForward, Square, Volume2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import type { BodyExerciseResult, BodyPart } from "@/db/schema";
import { useI18n } from "@/i18n/client";
import { useSpeaker } from "@/lib/audio/use-speaker";
import type { Overlay } from "@/lib/body/draw";
import { BODY_EASY_FACTOR, bodyPart, exercisesFor } from "@/lib/body/exercises";
import { partVisible, readBody, restPose, SIDES, type BodyFrame, type RestPose, type Side } from "@/lib/body/measure";
import { BodyCounter } from "@/lib/body/scoring";
import { preloadBodyModel, useBodyTracker, type BodyFrameHandler } from "@/lib/body/use-body-tracker";
import { cn } from "@/lib/cn";
import { useBeep } from "@/lib/face/use-face-tracker";
import { BodySummary, CameraHud, Caption, Gauge, PartPicker, SIDE_LABEL, type Live, type Outcome, type SideLive } from "./body-views";

type Phase = "intro" | "starting" | "ready" | "instruct" | "active" | "saving" | "summary";
/** The patient walks away from the phone: start only after they have been in view this long. */
const READY_MS = 2000;
/** Time limit of one exercise; it runs only while the patient is in view. */
const ACTIVE_MS = 60_000;
const INSTRUCT_MIN_MS = 3000;
const INSTRUCT_MAX_MS = 9000;

const NO_SIDE: SideLive = { value: null, reps: 0, hold: 0, hit: false, over: false };
const EMPTY_LIVE: Live = { visible: false, sides: { left: NO_SIDE, right: NO_SIDE }, secondsLeft: ACTIVE_MS / 1000, steady: 0 };

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * Guided arm, hand or leg session. The camera measures both sides separately,
 * the voice leads through the exercises without touching the phone, and the
 * ranges go to the doctor at the end.
 */
export function BodySession() {
  const { t } = useI18n();
  const [part, setPart] = useState<BodyPart>("arm");
  const [phase, setPhaseState] = useState<Phase>("intro");
  const [index, setIndex] = useState(0);
  const [live, setLive] = useState<Live>(EMPTY_LIVE);
  const [easyMode, setEasyMode] = useState(false);
  const [results, setResults] = useState<BodyExerciseResult[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const phaseRef = useRef<Phase>("intro");
  /** Grows with every start and stop, so a voice cue that ends late cannot move a newer session on. */
  const runRef = useRef(0);
  const partRef = useRef<BodyPart>("arm");
  const easyRef = useRef(false);
  const indexRef = useRef(0);
  const counterRef = useRef<BodyCounter | null>(null);
  const resultsRef = useRef<BodyExerciseResult[]>([]);
  const readyFrames = useRef<{ at: number; frame: BodyFrame }[]>([]);
  const restRef = useRef<RestPose | null>(null);
  const activeMsRef = useRef(0);
  const lastFrameRef = useRef(0);
  const lastUiRef = useRef(0);
  const lastCueRef = useRef(0);
  const otherSideSaid = useRef(false);
  const sessionStartRef = useRef(0);
  const stopTrackerRef = useRef<() => void>(() => {});
  const cameraRef = useRef<HTMLDivElement>(null);

  const { speak, speakText, stop: stopSpeech, active: speaking } = useSpeaker();
  const { unlock, beep } = useBeep();

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const save = useCallback(
    async (all: BodyExerciseResult[]) => {
      const run = runRef.current;
      stopTrackerRef.current();
      setPhase("saving");
      setSaveError(null);
      const response = await fetch("/api/body/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          part: partRef.current,
          durationSec: Math.max(5, Math.round((performance.now() - sessionStartRef.current) / 1000)),
          easyMode: easyRef.current,
          results: all.map(({ exerciseId, left, right }) => ({ exerciseId, left, right })),
        }),
      }).catch(() => null);
      const data = await response?.json().catch(() => null);
      if (!response?.ok || !data) {
        setSaveError(data?.error ?? t("Natijani saqlab boʻlmadi. Internetni tekshirib, qayta urinib koʻring."));
        setPhase("summary");
        return;
      }
      setOutcome(data);
      setPhase("summary");
      // Another part chosen or the page left while the report was being written: stay silent.
      if (run !== runRef.current) return;
      await speak("bc:done");
      if (run !== runRef.current) return;
      await speakText("body-feedback", data.feedback.text, data.feedback.token);
    },
    [setPhase, speak, speakText, t],
  );

  const startExercise = useCallback(
    async (i: number) => {
      const run = runRef.current;
      const ex = exercisesFor(partRef.current)[i];
      indexRef.current = i;
      setIndex(i);
      counterRef.current = new BodyCounter(ex, easyRef.current ? BODY_EASY_FACTOR : 1);
      activeMsRef.current = 0;
      otherSideSaid.current = false;
      setPhase("instruct");
      // Counting starts when the voice has finished explaining, or on time if there is no sound.
      await Promise.race([Promise.all([speak(`body:${ex.id}`), wait(INSTRUCT_MIN_MS)]), wait(INSTRUCT_MAX_MS)]);
      if (run === runRef.current && phaseRef.current === "instruct") setPhase("active");
    },
    [setPhase, speak],
  );

  const finishExercise = useCallback(async () => {
    if (phaseRef.current !== "active" || !counterRef.current) return;
    const run = runRef.current;
    resultsRef.current = [...resultsRef.current, counterRef.current.result()];
    setResults(resultsRef.current);
    setPhase("instruct");
    const next = indexRef.current + 1;
    if (next >= exercisesFor(partRef.current).length) return save(resultsRef.current);
    beep(660, 220);
    await wait(900);
    if (run === runRef.current) await startExercise(next);
  }, [beep, save, setPhase, startExercise]);

  const onFrame = useCallback<BodyFrameHandler>(
    (frame, now) => {
      const visible = partVisible(partRef.current, frame);
      const ex = exercisesFor(partRef.current)[indexRef.current];
      const counter = counterRef.current;
      const over = (value: number | null) => value !== null && ex.limit !== undefined && value > ex.limit;
      const step = Math.min(200, now - lastFrameRef.current);
      lastFrameRef.current = now;
      let steady = 0;
      let overlay: Overlay | null = null;

      if (phaseRef.current === "ready") {
        const frames = readyFrames.current;
        if (frames.length && now - frames[frames.length - 1].at > 600) frames.length = 0;
        if (visible) frames.push({ at: now, frame });
        steady = frames.length ? Math.min(1, (now - frames[0].at) / READY_MS) : 0;
        if (steady >= 1 && frames.length >= 10) {
          restRef.current = partRef.current === "leg" ? restPose(frames.map((f) => f.frame)) : null;
          readyFrames.current = [];
          sessionStartRef.current = now;
          void startExercise(0);
        }
      } else if (phaseRef.current === "active" && counter) {
        const completed = counter.update(now, readBody(ex.measure, frame, restRef.current));
        if (visible) activeMsRef.current += step;
        if (completed.length) {
          beep();
          const waiting = SIDES.find((s) => !counter.sides[s].done);
          if (!waiting) {
            const run = runRef.current;
            window.setTimeout(() => {
              if (run === runRef.current) void finishExercise();
            }, 600);
          } else if (SIDES.some((s) => counter.sides[s].done) && !otherSideSaid.current) {
            otherSideSaid.current = true;
            lastCueRef.current = now;
            void speak("bc:otherSide");
          } else if (now - lastCueRef.current > 3500) {
            lastCueRef.current = now;
            void speak("fc:relax");
          }
        }
        // A weak shoulder can be hurt above shoulder height: say so each time, but not in every frame.
        if (now - lastCueRef.current > 3500 && SIDES.some((s) => over(counter.sides[s].value))) {
          lastCueRef.current = now;
          void speak("bc:tooHigh");
        }
        if (activeMsRef.current >= ACTIVE_MS) void finishExercise();
        const side = (s: Side) => {
          const { value } = counter.sides[s];
          return value === null ? null : { text: `${Math.round(value)}${ex.unit}`, hit: value >= counter.target, over: over(value) };
        };
        overlay = { left: side("left"), right: side("right") };
      }

      if (now - lastUiRef.current > 80) {
        lastUiRef.current = now;
        const side = (s: Side): SideLive => {
          const c = phaseRef.current === "active" ? counter?.sides[s] : undefined;
          return c ? { value: c.value, reps: c.reps, hold: c.holdProgress(now), hit: c.value !== null && c.value >= counter!.target, over: over(c.value) } : NO_SIDE;
        };
        setLive({
          visible,
          steady,
          sides: { left: side("left"), right: side("right") },
          secondsLeft: Math.max(0, Math.ceil((ACTIVE_MS - activeMsRef.current) / 1000)),
        });
      }
      return { measure: ex.measure, overlay };
    },
    [beep, finishExercise, speak, startExercise],
  );

  const { videoRef, canvasRef, status, error: trackerError, start: startTracker, stop: stopTracker } = useBodyTracker(onFrame);
  useEffect(() => {
    stopTrackerRef.current = stopTracker;
  }, [stopTracker]);

  // Warms up the model for the chosen part, so the camera opens without a long wait.
  useEffect(() => {
    if (phase === "intro") preloadBodyModel(part);
  }, [part, phase]);
  // Next keeps a page mounted but hidden (<Activity>) after the user moves to another one, and
  // runs only its effect cleanups. Leaving ends the session: late cues are silenced (camera and
  // voice stop in their own hooks), and coming back shows the start screen instead of a frozen
  // exercise. A finished session keeps its summary.
  useLayoutEffect(
    () => () => {
      runRef.current++;
      if (phaseRef.current === "summary" || phaseRef.current === "saving") return;
      counterRef.current = null;
      resultsRef.current = [];
      readyFrames.current = [];
      setIndex(0);
      setResults([]);
      setLive(EMPTY_LIVE);
      setPhase("intro");
    },
    [setPhase],
  );

  async function begin() {
    unlock();
    const run = ++runRef.current;
    partRef.current = part;
    easyRef.current = easyMode;
    indexRef.current = 0;
    counterRef.current = null;
    resultsRef.current = [];
    readyFrames.current = [];
    setIndex(0);
    setResults([]);
    setOutcome(null);
    setLive(EMPTY_LIVE);
    setPhase("starting");
    // On a phone the camera sits above the fold once the session starts: bring it into view.
    window.requestAnimationFrame(() => cameraRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    const ok = await startTracker(part);
    if (run !== runRef.current) return;
    if (!ok) return setPhase("intro");
    setPhase("ready");
    void speak(`bc:${part}`);
  }

  function stopSession() {
    runRef.current++;
    stopSpeech();
    const done = phaseRef.current === "active" && counterRef.current ? [...resultsRef.current, counterRef.current.result()] : resultsRef.current;
    stopTracker();
    resultsRef.current = done;
    setResults(done);
    if (done.length) void save(done);
    else setPhase("intro");
  }

  function choose(next: BodyPart) {
    runRef.current++;
    stopSpeech();
    stopTracker();
    setPart(next);
    setIndex(0);
    setResults([]);
    setOutcome(null);
    setSaveError(null);
    setPhase("intro");
  }

  if (phase === "summary") {
    return (
      <BodySummary part={part} results={outcome?.results ?? results} outcome={outcome} error={saveError} onChoose={choose}
        onListen={() => outcome && speakText("body-feedback", outcome.feedback.text, outcome.feedback.token)} listening={speaking?.id === "body-feedback"} />
    );
  }

  const exercises = exercisesFor(part);
  const exercise = exercises[index];
  const running = phase !== "intro";
  const target = exercise.target * (easyMode ? BODY_EASY_FACTOR : 1);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      {running ? null : <PartPicker part={part} onChoose={choose} />}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[1.15fr_1fr]">
        {/* Phones: before the start the empty camera box is hidden, so the start button is in reach. */}
        <Card className={cn("self-start overflow-hidden p-2 sm:p-3", !running && "max-sm:hidden")}>
          <div ref={cameraRef}
            className="relative aspect-[3/4] scroll-mt-[calc(4rem+env(safe-area-inset-top))] overflow-hidden rounded-xl bg-[#1b1c28] sm:aspect-[4/3]">
            <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
            <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover" />

            {!running || status !== "ready" ? (
              <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
                {phase === "starting" ? (
                  <div className="flex flex-col items-center gap-3">
                    <LoaderCircle className="size-10 animate-spin" aria-hidden />
                    <p>{t("Kamera va harakat modeli yuklanmoqda…")}</p>
                  </div>
                ) : phase === "saving" ? null : (
                  <div className="flex max-w-sm flex-col items-center gap-3">
                    <span className="grid size-16 place-items-center rounded-full bg-grad-brand"><PersonStanding className="size-8" aria-hidden /></span>
                    <p className="text-lg font-semibold">{t(bodyPart(part).setup)}</p>
                    <p className="text-sm text-white/80">{t("Video qurilmadan chiqmaydi: harakatlar shu brauzerning oʻzida oʻlchanadi.")}</p>
                  </div>
                )}
              </div>
            ) : null}

            {status === "ready" ? (
              <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white backdrop-blur", live.visible ? "bg-good/85" : "bg-bad/85")}>
                  <span className="size-1.5 rounded-full bg-white" aria-hidden />
                  {live.visible ? t("Harakat aniqlandi") : t("Kadrga toʻliq kiring")}
                </span>
                {easyMode ? <span className="rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white">{t("Oson rejim")}</span> : null}
                {phase === "active" ? <span className="ml-auto rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white tabular-nums">{t("{n} s", { n: live.secondsLeft })}</span> : null}
              </div>
            ) : null}

            {phase === "ready" ? (
              <Caption title={live.visible ? t("Shu holatda turing") : t("Joylashib oling")} text={t(bodyPart(part).setup)} progress={live.steady} />
            ) : null}
            {phase === "instruct" ? <Caption title={`${exercise.emoji} ${t(exercise.title)}`} text={t(exercise.instruction)} /> : null}
            {phase === "saving" ? <Caption title={t("Natijalar saqlanmoqda")} text={t("AI vrach uchun hisobot yozmoqda…")} busy /> : null}
            {phase === "active" ? <CameraHud exercise={exercise} live={live} /> : null}
          </div>
          {trackerError ? <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{t(trackerError)}</p> : null}
        </Card>

        {phase === "intro" || phase === "starting" ? (
          <Card className="p-5 sm:p-6">
            <h2 className="text-xl font-bold">{t("{part} mashqlari", { part: t(bodyPart(part).title) })}</h2>
            <p className="mt-2 text-muted sm:hidden">{t(bodyPart(part).setup)}</p>
            <ul className="mt-4 space-y-3">
              {exercises.map((ex) => (
                <li key={ex.id} className="flex gap-3 rounded-xl border border-border p-3.5">
                  <span className="text-2xl" aria-hidden>{ex.emoji}</span>
                  <div className="min-w-0">
                    <div className="font-semibold">{t(ex.title)}</div>
                    <div className="text-sm text-muted">{t(ex.focus)} · {t("har tomonga {n} marta", { n: ex.reps })}</div>
                  </div>
                </li>
              ))}
            </ul>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /> {t("Faqat oʻtirgan holda bajaring, yoningizda yaqiningiz boʻlsin.")}</li>
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /> {t("Harakatni ogʻriqsiz, sekin bajaring. Ogʻriq boʻlsa toʻxtating.")}</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /> {t("Natija va hisobot vrachga avtomatik yuboriladi.")}</li>
            </ul>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4">
              <input type="checkbox" checked={easyMode} onChange={(e) => setEasyMode(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)] sm:mt-1 sm:size-4" />
              <span>
                <span className="font-semibold">{t("Oson rejim")}</span>
                <span className="block text-sm text-muted">{t("Qoʻl yoki oyoq juda kuchsiz boʻlsa: kerakli burchak kamaytiriladi.")}</span>
              </span>
            </label>
            <Button size="xl" className="mt-6 w-full" onClick={begin} disabled={phase === "starting"}>
              {phase === "starting" ? <LoaderCircle className="size-6 animate-spin" aria-hidden /> : <Camera className="size-6" aria-hidden />}
              {t("Mashqni boshlash")}
            </Button>
          </Card>
        ) : (
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Badge tone="primary">{t(exercise.focus)}</Badge>
                <h2 className="mt-2 text-2xl font-bold">{exercise.emoji} {t(exercise.title)}</h2>
              </div>
              <span className="shrink-0 text-sm text-muted tabular-nums">{index + 1} / {exercises.length}</span>
            </div>
            <p className="mt-3 text-lg leading-snug">{t(exercise.instruction)}</p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
              {SIDES.map((s) => <Gauge key={s} label={t(SIDE_LABEL[s])} side={live.sides[s]} exercise={exercise} target={target} />)}
            </div>
            <p className="mt-3 text-center text-sm text-muted" aria-live="polite">
              {phase !== "active" ? t("Tayyorlaning…")
                : SIDES.some((s) => live.sides[s].hold > 0 && live.sides[s].hold < 1) ? t("Ushlab turing…")
                : t("Belgigacha harakat qiling, ushlab turing va qaytaring.")}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => speak(`body:${exercise.id}`)}><Volume2 className="size-4" aria-hidden /> {t("Yoʻriqnoma")}</Button>
              <Button variant="secondary" onClick={() => void finishExercise()} disabled={phase !== "active"}><SkipForward className="size-4" aria-hidden /> {t("Keyingisi")}</Button>
              <Button variant="ghost" onClick={stopSession} disabled={phase === "saving"} className="ml-auto text-bad"><Square className="size-4" aria-hidden /> {t("Tugatish")}</Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
