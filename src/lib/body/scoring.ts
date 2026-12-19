import type { BodyExerciseResult } from "@/db/schema";
import type { BodyExercise } from "./exercises";
import { SIDES, type Reading, type Side } from "./measure";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Smoothing time of the camera readings: removes jitter without a visible delay. */
const SMOOTH_MS = 110;
/** A range counts only if it is held this long, so one bad frame never becomes a record. */
const STEADY_MS = 300;

/**
 * Counts one side's repetitions: reach the target, hold it, come back to rest.
 * Also keeps the widest range that was really held.
 */
export class SideCounter {
  reps = 0;
  /** Smoothed current range; null while the side is out of view. */
  value: number | null = null;
  range = 0;
  phase: "rest" | "holding" | "release" = "rest";
  private holdStart = 0;
  private last = 0;
  private recent: { at: number; value: number }[] = [];

  constructor(
    private readonly target: number,
    private readonly rest: number,
    private readonly holdMs: number,
    private readonly goal: number,
  ) {}

  /** Returns true when a repetition has just been completed. */
  update(now: number, raw: number | null): boolean {
    if (raw === null) {
      this.value = null;
      this.recent = [];
      if (this.phase === "holding") this.phase = "rest";
      return false;
    }
    const step = this.value === null ? 1 : 1 - Math.exp(-(now - this.last) / SMOOTH_MS);
    this.value = this.value === null ? raw : this.value + (raw - this.value) * step;
    this.last = now;

    this.recent.push({ at: now, value: this.value });
    while (this.recent.length > 2 && now - this.recent[1].at >= STEADY_MS) this.recent.shift();
    if (now - this.recent[0].at >= STEADY_MS) this.range = Math.max(this.range, Math.min(...this.recent.map((r) => r.value)));

    if (this.phase === "rest") {
      if (this.value >= this.target && !this.done) {
        this.phase = "holding";
        this.holdStart = now;
      }
    } else if (this.phase === "holding") {
      // A little slack below the target, so a trembling arm does not lose the hold.
      if (this.value < this.target * 0.88) this.phase = "rest";
      else if (now - this.holdStart >= this.holdMs) {
        this.reps++;
        this.phase = "release";
        return true;
      }
    } else if (this.value <= this.rest) {
      this.phase = "rest";
    }
    return false;
  }

  holdProgress(now: number) {
    return this.phase === "holding" ? clamp01((now - this.holdStart) / this.holdMs) : this.phase === "release" ? 1 : 0;
  }

  get done() {
    return this.reps >= this.goal;
  }
}

/** Both sides of one exercise. */
export class BodyCounter {
  readonly sides: Record<Side, SideCounter>;
  readonly target: number;

  constructor(private readonly ex: BodyExercise, factor = 1) {
    this.target = ex.target * factor;
    const make = () => new SideCounter(this.target, Math.min(ex.rest, this.target * 0.6), ex.holdMs, ex.reps);
    this.sides = { left: make(), right: make() };
  }

  /** The sides that completed a repetition in this frame. */
  update(now: number, reading: Reading): Side[] {
    return SIDES.filter((s) => this.sides[s].update(now, reading[s]));
  }

  get done() {
    return SIDES.every((s) => this.sides[s].done);
  }

  result(): BodyExerciseResult {
    const { ex } = this;
    const side = (s: Side) => ({ reps: this.sides[s].reps, range: Math.round(this.sides[s].range) });
    return scoreExercise(ex, side("left"), side("right"));
  }
}

/**
 * 50 % repetitions, 30 % range compared with a healthy movement, 20 % symmetry: the same weights
 * as the face. Going beyond the healthy range earns nothing and does not make the other side look weak.
 */
export function scoreExercise(
  ex: Pick<BodyExercise, "id" | "reps" | "full" | "most">,
  leftSide: BodyExerciseResult["left"],
  rightSide: BodyExerciseResult["right"],
): BodyExerciseResult {
  const [left, right] = [leftSide, rightSide].map((s) => ({ reps: s.reps, range: Math.min(s.range, ex.most) }));
  const reps = mean([left, right].map((s) => clamp01(s.reps / ex.reps)));
  const reach = [left, right].map((s) => clamp01(s.range / ex.full));
  const range = mean(reach);
  const widest = Math.max(...reach);
  const symmetry = widest >= 0.1 ? Math.round((Math.min(...reach) / widest) * 100) : null;
  const score = Math.round(100 * (0.5 * reps + 0.3 * range + 0.2 * (symmetry === null ? reps : symmetry / 100)));
  return { exerciseId: ex.id, repsTarget: ex.reps, left, right, symmetry, score };
}

export function summarizeBody(results: BodyExerciseResult[]) {
  const symmetry = results.map((r) => r.symmetry).filter((s): s is number => s !== null);
  return { score: Math.round(mean(results.map((r) => r.score))), symmetry: symmetry.length ? Math.round(mean(symmetry)) : null };
}

/** The side that moves clearly less (by 15 % or more on average), if there is one. */
export function weakerBodySide(results: Pick<BodyExerciseResult, "left" | "right">[]): Side | null {
  const gaps = results
    .filter((r) => Math.max(r.left.range, r.right.range) > 0)
    .map((r) => (r.left.range - r.right.range) / Math.max(r.left.range, r.right.range));
  const gap = mean(gaps);
  return Math.abs(gap) < 0.15 ? null : gap < 0 ? "left" : "right";
}
