import type { BodyPart } from "@/db/schema";
import type { BodyMeasure } from "./exercises";
import { JOINTS, SIDES, type BodyFrame, type Point, type Side } from "./measure";

/** What the session wants written next to each side: the current angle, whether it reached the target or went too far. */
export type Overlay = Record<Side, { text: string; hit: boolean; over: boolean } | null>;

const COLOR: Record<Side, string> = { left: "#9b6bf2", right: "#f0528c" };
const HIT = "#22c07f";
const OVER = "#f59e0b";
const QUIET = "rgba(255,255,255,0.55)";

/** Bones of the hand, as pairs of MediaPipe hand landmarks. */
const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
] as const;

/** The joint whose angle is being measured: the label sits next to it. */
const LABEL_JOINT: Partial<Record<BodyMeasure, "shoulder" | "elbow" | "knee">> = {
  shoulderRaise: "shoulder",
  elbowBend: "elbow",
  kneeRaise: "knee",
  legExtend: "knee",
};

/**
 * Draws the measured joints over the camera picture. The canvas is mirrored
 * with CSS like the video, so text is flipped back to stay readable.
 */
export function drawBody(ctx: CanvasRenderingContext2D, part: BodyPart, measure: BodyMeasure, frame: BodyFrame, overlay: Overlay | null) {
  const { width: w, height: h } = ctx.canvas;
  const unit = Math.min(w, h) / 480;
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const seen = (p: Point | undefined) => Boolean(p) && (p!.visibility ?? 1) >= 0.5;
  const line = (a: Point, b: Point, color: string, size: number) => {
    if (!seen(a) || !seen(b)) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = size * unit;
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
  };
  const dot = (p: Point, color: string, size: number) => {
    if (!seen(p)) return;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, size * unit, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3 * unit;
    ctx.stroke();
  };
  const label = (p: Point, text: string, color: string, dy: number) => {
    ctx.save();
    ctx.translate(p.x * w, p.y * h + dy * unit);
    ctx.scale(-1, 1);
    ctx.font = `700 ${20 * unit}px Inter, system-ui, sans-serif`;
    const half = ctx.measureText(text).width / 2 + 9 * unit;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-half, -15 * unit, half * 2, 30 * unit, 15 * unit);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 1 * unit);
    ctx.restore();
  };
  const colorOf = (side: Side) => (overlay?.[side]?.over ? OVER : overlay?.[side]?.hit ? HIT : COLOR[side]);

  if (part === "hand") {
    for (const side of SIDES) {
      const hand = frame.hands[side]?.image;
      if (!hand) continue;
      const color = colorOf(side);
      for (const [a, b] of HAND_BONES) line(hand[a], hand[b], color, 4);
      for (const tip of [4, 8, 12, 16, 20]) dot(hand[tip], color, 4.5);
      if (overlay?.[side]) label(hand[0], overlay[side].text, color, 26);
    }
    return;
  }

  const body = frame.pose?.image;
  if (!body) return;
  const { left: l, right: r } = JOINTS;
  line(body[l.shoulder], body[r.shoulder], QUIET, 3);
  line(body[l.hip], body[r.hip], QUIET, 3);
  line(body[l.shoulder], body[l.hip], QUIET, 3);
  line(body[r.shoulder], body[r.hip], QUIET, 3);
  for (const side of SIDES) {
    const j = JOINTS[side];
    const chain = part === "arm" ? [j.shoulder, j.elbow, j.wrist] : [j.hip, j.knee, j.ankle];
    const color = colorOf(side);
    line(body[chain[0]], body[chain[1]], color, 7);
    line(body[chain[1]], body[chain[2]], color, 7);
    for (const i of chain) dot(body[i], color, 6);
    const joint = LABEL_JOINT[measure];
    if (joint && overlay?.[side] && seen(body[j[joint]])) label(body[j[joint]], overlay[side].text, color, -30);
  }
}
