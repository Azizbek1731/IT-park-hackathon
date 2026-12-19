import type { BodyPart } from "@/db/schema";
import type { BodyMeasure } from "./exercises";

/** MediaPipe landmark: x and y are fractions of the image (y points down), world points are in metres. */
export type Point = { x: number; y: number; z: number; visibility?: number };

/** The same joints twice: where they are in the picture, and in metres around the body. */
export type Landmarks = { image: Point[]; world: Point[] };

/** One camera frame, already split into the patient's own left and right. */
export type BodyFrame = {
  /** 33 pose landmarks; null when no person is found. */
  pose: Landmarks | null;
  /** 21 landmarks per hand. */
  hands: Record<Side, Landmarks | null>;
  /** Image width / height, so distances along x and y are comparable. */
  aspect: number;
};

export type Side = "left" | "right";
export const SIDES: readonly Side[] = ["left", "right"];
export type Reading = Record<Side, number | null>;

/** Sitting position at rest, in image heights: what the leg movements are measured against. */
export type RestPose = Record<Side, { kneeBelowHip: number; shin: number } | null>;

/** MediaPipe pose indices for each side of the patient's body. */
export const JOINTS = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
} as const;
type Joint = keyof (typeof JOINTS)["left"];

const MIN_VISIBILITY = 0.5;
const DEG = 180 / Math.PI;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Vec = { x: number; y: number; z: number };
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: Vec) => Math.hypot(a.x, a.y, a.z);
const dist = (a: Vec, b: Vec) => len(sub(a, b));

/** Angle between two directions, in degrees. */
export function angleBetween(a: Vec, b: Vec): number {
  const size = len(a) * len(b);
  return size ? Math.acos(clamp((a.x * b.x + a.y * b.y + a.z * b.z) / size, -1, 1)) * DEG : 0;
}

/** True if the camera sees these joints of this side well enough to measure. */
function sees(frame: BodyFrame, side: Side, joints: Joint[]): boolean {
  const image = frame.pose?.image;
  return Boolean(image) && joints.every((j) => {
    const p = image![JOINTS[side][j]];
    return (p.visibility ?? 1) >= MIN_VISIBILITY && p.y > -0.05 && p.y < 1.05;
  });
}

/** Image point with x scaled so that both axes use the image height as their unit. */
function flat(frame: BodyFrame, index: number): Vec {
  const p = frame.pose!.image[index];
  return { x: p.x * frame.aspect, y: p.y, z: 0 };
}

const middle = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

/** Arm away from the trunk: 0° hanging down, 90° at shoulder height. */
function shoulderRaise(frame: BodyFrame, side: Side): number | null {
  if (!sees(frame, side, ["shoulder", "elbow"])) return null;
  const arm = sub(flat(frame, JOINTS[side].elbow), flat(frame, JOINTS[side].shoulder));
  // Along the trunk when the hips are in view, so leaning sideways does not count as lifting.
  const hipsSeen = sees(frame, "left", ["hip", "shoulder"]) && sees(frame, "right", ["hip", "shoulder"]);
  const trunk = hipsSeen
    ? sub(middle(flat(frame, JOINTS.left.hip), flat(frame, JOINTS.right.hip)), middle(flat(frame, JOINTS.left.shoulder), flat(frame, JOINTS.right.shoulder)))
    : { x: 0, y: 1, z: 0 };
  return angleBetween(arm, trunk);
}

/** Elbow flexion: 0° straight arm, ~140° hand at the shoulder. */
function elbowBend(frame: BodyFrame, side: Side): number | null {
  if (!sees(frame, side, ["shoulder", "elbow", "wrist"])) return null;
  const at = (j: Joint) => frame.pose!.world[JOINTS[side][j]];
  return 180 - angleBetween(sub(at("shoulder"), at("elbow")), sub(at("wrist"), at("elbow")));
}

/** Thigh lifted above its resting position while sitting, seen from the front. */
function kneeRaise(frame: BodyFrame, side: Side, rest: RestPose | null): number | null {
  const base = rest?.[side];
  if (!base || !sees(frame, side, ["hip", "knee"])) return null;
  const kneeBelowHip = flat(frame, JOINTS[side].knee).y - flat(frame, JOINTS[side].hip).y;
  // The thigh points at the camera, so its length is taken from the shin (nearly equal in adults).
  return Math.asin(clamp((base.kneeBelowHip - kneeBelowHip) / base.shin, 0, 1)) * DEG;
}

/** Knee straightened from sitting: 0° foot under the knee, 90° shin level with it. */
function legExtend(frame: BodyFrame, side: Side, rest: RestPose | null): number | null {
  const base = rest?.[side];
  if (!base || !sees(frame, side, ["knee", "ankle"])) return null;
  const ankleBelowKnee = flat(frame, JOINTS[side].ankle).y - flat(frame, JOINTS[side].knee).y;
  return Math.acos(clamp(ankleBelowKnee / base.shin, -1, 1)) * DEG;
}

// MediaPipe hand landmark indices.
const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const PALM = 9;
const FINGERS = [[5, 8], [9, 12], [13, 16], [17, 20]] as const;

/** Share of a full opening: 0 % fist, 100 % fingers straight. */
function handOpen(hand: Point[] | null): number | null {
  if (!hand) return null;
  // A straight finger's tip is ~1.8 times as far from the wrist as its knuckle; in a fist it is as near.
  const open = FINGERS.map(([knuckle, tip]) => {
    const ratio = dist(hand[tip], hand[WRIST]) / Math.max(1e-6, dist(hand[knuckle], hand[WRIST]));
    return clamp((ratio - 1.05) / (1.75 - 1.05), 0, 1);
  });
  return (open.reduce((a, b) => a + b, 0) / open.length) * 100;
}

/** Thumb to index finger: 100 % touching, 0 % apart by about a palm. */
function pinch(hand: Point[] | null): number | null {
  if (!hand) return null;
  const gap = dist(hand[THUMB_TIP], hand[INDEX_TIP]) / Math.max(1e-6, dist(hand[WRIST], hand[PALM]));
  return clamp((0.85 - gap) / (0.85 - 0.22), 0, 1) * 100;
}

/** Range of both sides in this frame, in the exercise's unit; null for a side the camera cannot see. */
export function readBody(measure: BodyMeasure, frame: BodyFrame, rest: RestPose | null): Reading {
  const side = (s: Side) => {
    if (measure === "handOpen") return handOpen(frame.hands[s]?.world ?? null);
    if (measure === "pinch") return pinch(frame.hands[s]?.world ?? null);
    if (measure === "shoulderRaise") return shoulderRaise(frame, s);
    if (measure === "elbowBend") return elbowBend(frame, s);
    if (measure === "kneeRaise") return kneeRaise(frame, s, rest);
    return legExtend(frame, s, rest);
  };
  return { left: side("left"), right: side("right") };
}

/** Whether the part being trained is in the picture: at least one side, so a hidden arm does not block the other. */
export function partVisible(part: BodyPart, frame: BodyFrame): boolean {
  if (part === "hand") return SIDES.some((s) => frame.hands[s]);
  const joints: Joint[] = part === "arm" ? ["shoulder", "elbow", "wrist"] : ["hip", "knee", "ankle"];
  return SIDES.some((s) => sees(frame, s, joints));
}

/** Average sitting position over the frames of the "get ready" phase. */
export function restPose(frames: BodyFrame[]): RestPose {
  const side = (s: Side) => {
    const seen = frames.filter((f) => sees(f, s, ["hip", "knee", "ankle"]));
    if (!seen.length) return null;
    const mean = (f: (frame: BodyFrame) => number) => seen.reduce((sum, x) => sum + f(x), 0) / seen.length;
    return {
      kneeBelowHip: mean((f) => flat(f, JOINTS[s].knee).y - flat(f, JOINTS[s].hip).y),
      shin: Math.max(0.05, mean((f) => flat(f, JOINTS[s].ankle).y - flat(f, JOINTS[s].knee).y)),
    };
  };
  return { left: side("left"), right: side("right") };
}
