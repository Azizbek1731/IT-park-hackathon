"use client";

import { ArrowRight, BicepsFlexed, Check, Footprints, Hand, LoaderCircle, RotateCcw, Send, Sparkles, Volume2 } from "lucide-react";
import Link from "next/link";
import { Badge, Button, buttonClass, Card, IconChip } from "@/components/ui";
import type { BodyExerciseResult, BodyPart } from "@/db/schema";
import { useI18n } from "@/i18n/client";
import { BODY_CUES, BODY_EXERCISES, BODY_PARTS, bodyPart, type BodyExercise } from "@/lib/body/exercises";
import { SIDES, type Side } from "@/lib/body/measure";
import { summarizeBody } from "@/lib/body/scoring";
import { cn } from "@/lib/cn";

/** What the screen shows about one side right now. */
export type SideLive = { value: number | null; reps: number; hold: number; hit: boolean; over: boolean };
export type Live = { visible: boolean; sides: Record<Side, SideLive>; secondsLeft: number; steady: number };

/** The server's answer to a saved session. */
export type Outcome = {
  score: number;
  symmetry: number | null;
  results: BodyExerciseResult[];
  feedback: { text: string; token: string };
  report: { title: string; body: string; author: string; deliveredVia: string };
};

const PART_ICON: Record<BodyPart, typeof Hand> = { arm: BicepsFlexed, hand: Hand, leg: Footprints };
export const SIDE_LABEL: Record<Side, string> = { left: "Chap", right: "Oʻng" };

export function PartPicker({ part, onChoose }: { part: BodyPart; onChoose: (p: BodyPart) => void }) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:gap-4" role="radiogroup" aria-label={t("Qaysi tana qismi")}>
      {BODY_PARTS.map((p, i) => {
        const Icon = PART_ICON[p.id];
        const selected = p.id === part;
        return (
          <button key={p.id} type="button" role="radio" aria-checked={selected} onClick={() => onChoose(p.id)}
            className={cn("flex flex-col items-center gap-2 rounded-xl border bg-surface p-3 text-center shadow-card transition-colors sm:flex-row sm:gap-4 sm:p-5 sm:text-left",
              selected ? "border-primary ring-2 ring-primary/25" : "border-border hover:bg-surface-2")}>
            <IconChip tone={(["primary", "violet", "sky"] as const)[i]} className="size-11 sm:size-12"><Icon className="size-5 sm:size-6" aria-hidden /></IconChip>
            <span className="min-w-0">
              <span className="block font-bold leading-tight sm:text-lg">{t(p.title)}</span>
              <span className="block text-xs text-muted sm:text-sm">{t(p.subtitle)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Large text over the camera picture, readable from where the patient sits. */
export function Caption({ title, text, progress, busy }: { title: string; text: string; progress?: number; busy?: boolean }) {
  return (
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/60 to-transparent px-5 pb-5 pt-14 text-center text-white">
      {busy ? <LoaderCircle className="mx-auto mb-3 size-9 animate-spin" aria-hidden /> : null}
      <div className="text-2xl font-bold leading-tight sm:text-3xl">{title}</div>
      <div className="mx-auto mt-1.5 max-w-md text-white/90 sm:text-lg">{text}</div>
      {progress !== undefined ? (
        <div className="mx-auto mt-4 h-2.5 max-w-xs overflow-hidden rounded-full bg-white/25">
          <div className="h-full rounded-full bg-good transition-[width] duration-100" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      ) : null}
    </div>
  );
}

/** Both counters on the picture itself, left on the left like in a mirror. */
export function CameraHud({ exercise, live }: { exercise: BodyExercise; live: Live }) {
  const { t } = useI18n();
  const ring = 2 * Math.PI * 30;
  const over = SIDES.some((s) => live.sides[s].over);
  return (
    <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between bg-gradient-to-t from-black/80 to-transparent px-4 pb-4 pt-16 text-white">
      {over ? (
        <p role="alert" className="mb-3 w-full rounded-xl bg-[#b45309] px-4 py-2.5 text-center text-lg font-bold">{t(BODY_CUES.tooHigh)}</p>
      ) : null}
      {SIDES.map((s) => {
        const side = live.sides[s];
        const done = side.reps >= exercise.reps;
        return (
          <div key={s} className={cn("flex items-center gap-3", s === "right" && "flex-row-reverse text-right")}>
            <div className="relative size-[4.5rem] shrink-0 sm:size-20">
              <svg viewBox="0 0 72 72" className="size-full -rotate-90" aria-hidden>
                <circle cx="36" cy="36" r="30" fill="rgb(0 0 0 / 0.35)" stroke="rgb(255 255 255 / 0.25)" strokeWidth="7" />
                <circle cx="36" cy="36" r="30" fill="none" stroke="#22c07f" strokeWidth="7" strokeLinecap="round" strokeDasharray={ring}
                  strokeDashoffset={ring * (1 - (done ? 1 : side.hold))} className="transition-[stroke-dashoffset] duration-100" />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-xl font-extrabold tabular-nums sm:text-2xl">
                {done ? <Check className="size-8" aria-hidden /> : <span>{side.reps}/{exercise.reps}</span>}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-white/80">{t(SIDE_LABEL[s])}</div>
              <div className={cn("text-2xl font-extrabold leading-none tabular-nums sm:text-3xl", side.over && "text-[#fbbf24]")}>{side.value === null ? "—" : `${Math.round(side.value)}${exercise.unit}`}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Half-circle dial of one side: current range, the target mark and finished repetitions. */
export function Gauge({ label, side, exercise, target }: { label: string; side: SideLive; exercise: BodyExercise; target: number }) {
  const arc = Math.PI * 50;
  const share = Math.min(1, Math.max(0, (side.value ?? 0) / exercise.full));
  const mark = Math.PI * (1 - Math.min(1, target / exercise.full));
  const at = (r: number) => ({ x: 64 + r * Math.cos(mark), y: 64 - r * Math.sin(mark) });
  return (
    <div className="rounded-xl border border-border p-3 text-center sm:p-4">
      <div className="text-sm font-semibold text-muted">{label}</div>
      <div className="relative mx-auto mt-1 max-w-44">
        <svg viewBox="0 0 128 74" className="w-full" aria-hidden>
          <path d="M14 64 A50 50 0 0 1 114 64" fill="none" stroke="var(--surface-2)" strokeWidth="11" strokeLinecap="round" />
          <path d="M14 64 A50 50 0 0 1 114 64" fill="none" stroke={side.over ? "var(--warn)" : side.hit ? "var(--good)" : "var(--chart-1)"} strokeWidth="11" strokeLinecap="round"
            strokeDasharray={arc} strokeDashoffset={arc * (1 - share)} className="transition-[stroke-dashoffset] duration-100" style={{ opacity: share > 0.02 ? 1 : 0 }} />
          <line x1={at(41).x} y1={at(41).y} x2={at(59).x} y2={at(59).y} stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-2xl font-extrabold tabular-nums sm:text-3xl">{side.value === null ? "—" : `${Math.round(side.value)}${exercise.unit}`}</div>
      </div>
      <div className="mt-3 flex justify-center gap-1.5" role="img" aria-label={`${side.reps}/${exercise.reps}`}>
        {Array.from({ length: exercise.reps }, (_, i) => <span key={i} className={cn("h-2 w-7 rounded-full", i < side.reps ? "bg-good" : "bg-surface-2")} />)}
      </div>
    </div>
  );
}

export function BodySummary({ part, results, outcome, error, onChoose, onListen, listening }: {
  part: BodyPart;
  results: BodyExerciseResult[];
  outcome: Outcome | null;
  error: string | null;
  onChoose: (p: BodyPart) => void;
  onListen: () => void;
  listening: boolean;
}) {
  const { t } = useI18n();
  const { score, symmetry } = outcome ?? summarizeBody(results);
  const next = BODY_PARTS[(BODY_PARTS.findIndex((p) => p.id === part) + 1) % BODY_PARTS.length];
  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[1fr_1.1fr]">
      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-5">
          <div className="grid size-24 shrink-0 place-items-center rounded-full bg-grad-brand text-center text-white">
            <div>
              <div className="text-3xl font-extrabold tabular-nums">{score}</div>
              <div className="text-[10px] font-semibold uppercase">{t("ball")}</div>
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-bold">{t("{part} mashqlari tugadi", { part: t(bodyPart(part).title) })}</h2>
            <p className="text-muted">{symmetry !== null ? t("Chap va oʻng nisbati: {pct}%", { pct: symmetry }) : t("Simmetriya oʻlchanmadi")}</p>
          </div>
        </div>
        <ul className="mt-6 space-y-5">
          {results.map((r) => {
            const ex = BODY_EXERCISES.find((e) => e.id === r.exerciseId)!;
            return (
              <li key={r.exerciseId}>
                <div className="flex items-center gap-2 font-semibold">
                  <span aria-hidden>{ex.emoji}</span>
                  <span className="flex-1">{t(ex.title)}</span>
                  <span className="tabular-nums">{r.score}</span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {SIDES.map((s) => (
                    <div key={s} className="flex items-center gap-3 text-sm">
                      <span className="w-10 text-muted">{t(SIDE_LABEL[s])}</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                        <div className={cn("h-full rounded-full", s === "left" ? "bg-grad-violet" : "bg-grad-pink")} style={{ width: `${Math.min(100, (r[s].range / ex.full) * 100)}%` }} />
                      </div>
                      <span className="w-12 text-right font-semibold tabular-nums">{r[s].range}{ex.unit}</span>
                      <span className="w-8 text-right text-muted tabular-nums">{r[s].reps}/{r.repsTarget}</span>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="flex flex-col gap-4 sm:gap-6">
        {error ? <p role="alert" className="rounded-xl bg-bad-soft p-4 text-bad">{error}</p> : null}
        {outcome ? (
          <>
            <Card className="overflow-hidden">
              <div className="flex items-center gap-2 bg-grad-brand px-5 py-3 font-semibold text-white"><Sparkles className="size-5" aria-hidden /> {t("AI fikri")}</div>
              <div className="p-5">
                <p className="text-lg leading-snug">{outcome.feedback.text}</p>
                <Button variant="secondary" className="mt-4" onClick={onListen}>
                  {listening ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Volume2 className="size-4" aria-hidden />} {t("Tinglash")}
                </Button>
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold"><Send className="size-4 text-good" aria-hidden /> {t("Vrachga hisobot yuborildi")}</div>
                <Badge tone={outcome.report.author === "ai" ? "violet" : "neutral"}>
                  {outcome.report.author === "ai" ? t("AI yozgan") : t("Shablon")} · {outcome.report.deliveredVia === "telegram" ? t("Telegram + panel") : t("Vrach paneli")}
                </Badge>
              </div>
              <div className="mt-3 text-sm font-semibold text-muted">{outcome.report.title}</div>
              <p className="mt-1 text-sm leading-relaxed">{outcome.report.body}</p>
            </Card>
          </>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => onChoose(next.id)}>{t("Keyingi: {part}", { part: t(next.title) })} <ArrowRight className="size-5" aria-hidden /></Button>
          <Button variant="secondary" size="lg" onClick={() => onChoose(part)}><RotateCcw className="size-5" aria-hidden /> {t("Qayta")}</Button>
          <Link href="/vrach#tana" className={buttonClass("secondary", "lg")}>{t("Vrach paneli")}</Link>
        </div>
      </div>
    </div>
  );
}
