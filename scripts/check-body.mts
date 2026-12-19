/**
 * Checks the body-exercise measurements and the repetition counter on a drawn
 * skeleton whose joint angles are known exactly.
 *   npx tsx scripts/check-body.mts
 */
const { BODY_EXERCISES } = await import("@/lib/body/exercises");
const { JOINTS, readBody, restPose, partVisible } = await import("@/lib/body/measure");
const { BodyCounter, SideCounter, weakerBodySide } = await import("@/lib/body/scoring");
type Frame = Parameters<typeof readBody>[1];
type Point = NonNullable<Frame["pose"]>["image"][number];

let failed = 0;
function check(name: string, got: unknown, ok: boolean) {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${typeof got === "object" ? JSON.stringify(got) : got}`);
}
const near = (a: number | null, b: number, tolerance = 2) => a !== null && Math.abs(a - b) <= tolerance;
const rad = (deg: number) => (deg * Math.PI) / 180;

type Pose = { raise?: [number, number]; bend?: [number, number]; knee?: [number, number]; extend?: [number, number]; lean?: number; hide?: number[] };
/** A sitting person seen from the front in a 4:3 picture; pairs are [left, right] in degrees. */
function sitting({ raise = [10, 10], bend = [5, 5], knee = [0, 0], extend = [0, 0], lean = 0, hide = [] }: Pose): Frame {
  const aspect = 4 / 3;
  const image: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.2, z: 0, visibility: 0.99 }));
  const world: Point[] = image.map((p) => ({ ...p }));
  const put = (i: number, x: number, y: number, z = 0) => {
    // Leaning turns the whole upper body around the hips.
    const c = Math.cos(rad(lean)), s = Math.sin(rad(lean));
    const [dx, dy] = [x, y - 0.6];
    const [rx, ry] = y <= 0.6 ? [dx * c - dy * s, dx * s + dy * c] : [dx, dy];
    image[i] = { x: 0.5 + rx / aspect, y: 0.6 + ry, z, visibility: hide.includes(i) ? 0.1 : 0.99 };
    world[i] = { x: rx * 1.6, y: ry * 1.6, z: z * 1.6, visibility: image[i].visibility };
  };
  (["left", "right"] as const).forEach((side, k) => {
    const j = JOINTS[side];
    // The camera picture is not mirrored: the patient's left is on its right half.
    const out = side === "left" ? 1 : -1;
    const shoulder = [0.12 * out, 0.3], a = rad(raise[k]), f = rad(raise[k] + bend[k]);
    const elbow = [shoulder[0] + out * 0.17 * Math.sin(a), shoulder[1] + 0.17 * Math.cos(a)];
    put(j.shoulder, shoulder[0], shoulder[1]);
    put(j.elbow, elbow[0], elbow[1]);
    put(j.wrist, elbow[0] + out * 0.15 * Math.sin(f), elbow[1] + 0.15 * Math.cos(f));
    put(j.hip, 0.08 * out, 0.6);
    const kneeY = 0.66 - 0.22 * Math.sin(rad(knee[k]));
    put(j.knee, 0.09 * out, kneeY);
    put(j.ankle, 0.09 * out, kneeY + 0.22 * Math.cos(rad(extend[k])));
  });
  return { pose: { image, world }, hands: { left: null, right: null }, aspect };
}

/** A hand with straight (1) to fully curled (0) fingers; gap is thumb to index in palm lengths. */
function hand(open: number, gap = 1): NonNullable<Frame["hands"]["left"]> {
  const world: Point[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  [5, 9, 13, 17].forEach((knuckle, i) => {
    const x = (i - 1.5) * 0.02, reach = 1.02 + 0.8 * open;
    world[knuckle] = { x, y: -0.09, z: 0 };
    world[knuckle + 3] = { x: x * reach, y: -0.09 * reach, z: 0 };
  });
  const tip = world[8], palm = Math.hypot(world[9].x, world[9].y);
  world[4] = { x: tip.x + gap * palm, y: tip.y, z: 0 };
  return { image: world, world };
}

// Angles
let r = readBody("shoulderRaise", sitting({ raise: [40, 85] }), null);
check("arm raised 40° / 85°", r, near(r.left, 40) && near(r.right, 85));
r = readBody("shoulderRaise", sitting({ raise: [10, 10], lean: 20 }), null);
check("leaning 20° sideways is not lifting", r, near(r.left, 10, 3) && near(r.right, 10, 3));
r = readBody("elbowBend", sitting({ bend: [60, 130] }), null);
check("elbow bent 60° / 130°", r, near(r.left, 60) && near(r.right, 130));
const rest = restPose(Array.from({ length: 12 }, () => sitting({})));
r = readBody("kneeRaise", sitting({ knee: [8, 20] }), rest);
check("knee raised 8° / 20°", r, near(r.left, 8) && near(r.right, 20));
r = readBody("legExtend", sitting({ extend: [30, 70] }), rest);
check("leg extended 30° / 70°", r, near(r.left, 30) && near(r.right, 70));
const hands = (l: ReturnType<typeof hand> | null, rr: ReturnType<typeof hand> | null): Frame => ({ pose: null, hands: { left: l, right: rr }, aspect: 4 / 3 });
r = readBody("handOpen", hands(hand(1), hand(0)), null);
check("hand open / fist", r, r.left! >= 95 && r.right! <= 5);
r = readBody("pinch", hands(hand(1, 0.15), hand(1, 0.9)), null);
check("fingertips touching / apart", r, r.left! >= 95 && r.right! <= 5);

// Visibility
r = readBody("shoulderRaise", sitting({ hide: [JOINTS.left.elbow] }), null);
check("hidden left elbow is not measured", r, r.left === null && r.right !== null);
check("one visible side is enough to start", partVisible("arm", sitting({ hide: [JOINTS.left.elbow] })), partVisible("arm", sitting({ hide: [JOINTS.left.elbow] })));

// Counting at 30 frames a second
const FPS = 1000 / 30;
function run(counter: InstanceType<typeof SideCounter>, curve: (ms: number) => number | null, ms: number) {
  for (let t = 0; t <= ms; t += FPS) counter.update(1000 + t, curve(t));
  return counter;
}
/** up for 0.8 s, held, down for 0.8 s, 1 s of rest */
const cycle = (peak: number, hold: number, low = 10) => (ms: number) => {
  const t = ms % (800 + hold + 800 + 1000);
  return t < 800 ? low + (peak - low) * (t / 800) : t < 800 + hold ? peak : t < 1600 + hold ? peak - (peak - low) * ((t - 800 - hold) / 800) : low;
};
const raise = BODY_EXERCISES[0];
const side = () => new SideCounter(raise.target, raise.rest, raise.holdMs, raise.reps);
let c = run(side(), cycle(85, 1900), 3 * 4500);
check("three held repetitions", { reps: c.reps, range: Math.round(c.range) }, c.reps === 3 && near(c.range, 85));
c = run(side(), cycle(85, 500), 5 * 3100);
check("too short a hold does not count", c.reps, c.reps === 0);
c = run(side(), cycle(50, 1900), 3 * 4500);
check("weak arm: no repetition, but its range is kept", { reps: c.reps, range: Math.round(c.range) }, c.reps === 0 && near(c.range, 50));
c = run(side(), (ms) => 85 + 4 * Math.sin(ms / 40), 12_000);
check("held without coming back counts once", c.reps, c.reps === 1);
c = run(side(), (ms) => (Math.round(ms / FPS) % 40 === 0 ? 170 : 12), 6000);
check("single bad frames are ignored", { reps: c.reps, range: Math.round(c.range) }, c.reps === 0 && c.range < 30);
c = run(side(), (ms) => (ms % 1000 < 900 ? 85 : null), 6000);
check("hold broken when the arm leaves the picture", c.reps, c.reps === 0);

const both = new BodyCounter(raise);
const strong = cycle(88, 1900), weak = cycle(52, 1900);
for (let t = 0; t <= 3 * 4500; t += FPS) both.update(1000 + t, { left: weak(t), right: strong(t) });
const result = both.result();
check("weak left side is visible in the result", result, result.right.reps === 3 && result.left.reps === 0 && near(result.symmetry, 59, 3) && weakerBodySide([result]) === "left" && !both.done);
const easy = new BodyCounter(raise, 0.6);
for (let t = 0; t <= 3 * 4500; t += FPS) easy.update(1000 + t, { left: weak(t), right: strong(t) });
check("easy mode counts the same weak arm", easy.result().left.reps, easy.result().left.reps === 3 && easy.done);

const { scoreExercise } = await import("@/lib/body/scoring");
const high = scoreExercise(raise, { reps: 3, range: 109 }, { reps: 3, range: 90 });
check("above shoulder height earns nothing and does not make the other arm look weak", high, high.symmetry === 100 && high.score === 100);
const bent = scoreExercise(BODY_EXERCISES[1], { reps: 3, range: 159 }, { reps: 3, range: 140 });
check("an impossible elbow angle is cut off", bent.left.range, bent.left.range === 150 && bent.symmetry === 100);
check("only the shoulder has a safety limit", BODY_EXERCISES.filter((e) => e.limit).map((e) => e.id), raise.limit === 100 && BODY_EXERCISES.every((e) => e.target < e.full && e.full <= e.most && (!e.limit || e.limit >= e.full)));

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
