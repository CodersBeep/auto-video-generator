/**
 * The character skeleton: body types, poses as joint angles, blending, procedural cycles and
 * forward/inverse kinematics. Pure maths, so the timeline (where is the hand holding the jar?) and
 * the drawing share one source of truth.
 *
 * Local coordinates: feet on (0, 0), facing +x, y down. Limb angles are degrees measured from straight down,
 * positive toward the front. Knees bend backward (positive = shin swings back). Lean and head are clockwise
 * degrees, so positive tips the body or head forward.
 */

export type Body = {
  thigh: number; shin: number; torso: number; neck: number;
  headRx: number; headRy: number;
  /** Half-thickness of the chest and hips seen from the side. */
  chest: number; hips: number; belly: number;
  upperArm: number; foreArm: number;
  limb: number; arm: number;
  stoop: number;
};

const hoofed: Body = {thigh: 25, shin: 22, torso: 24, neck: 9, headRx: 13, headRy: 15,
  chest: 25, hips: 19, belly: 0, upperArm: 19, foreArm: 17, limb: 7, arm: 5, stoop: 0};

export const BODIES: Record<string, Body> = {
  cyclops: {thigh: 58, shin: 52, torso: 86, neck: 8, headRx: 35, headRy: 43, chest: 41, hips: 30, belly: 8,
    upperArm: 61, foreArm: 58, limb: 18, arm: 16, stoop: 8},
  "stone-golem": {thigh: 61, shin: 52, torso: 83, neck: 5, headRx: 31, headRy: 36, chest: 47, hips: 31, belly: 0,
    upperArm: 63, foreArm: 55, limb: 22, arm: 20, stoop: 4},
  "giant-spider": {thigh: 22, shin: 25, torso: 31, neck: 6, headRx: 23, headRy: 24, chest: 33, hips: 24, belly: 0,
    upperArm: 25, foreArm: 30, limb: 8, arm: 7, stoop: 0},
  griffin: {thigh: 26, shin: 26, torso: 40, neck: 17, headRx: 22, headRy: 27, chest: 32, hips: 26, belly: 0,
    upperArm: 29, foreArm: 23, limb: 10, arm: 9, stoop: 0},
  tortoise: {thigh: 12, shin: 12, torso: 70, neck: 14, headRx: 22, headRy: 20, chest: 60, hips: 50, belly: 0,
    upperArm: 20, foreArm: 18, limb: 12, arm: 10, stoop: 0},
  goat: hoofed, ram: hoofed, sheep: hoofed, ox: hoofed, horse: hoofed, deer: hoofed, boar: hoofed,
  wolf: {thigh: 27, shin: 24, torso: 34, neck: 14, headRx: 18, headRy: 23, chest: 28, hips: 20, belly: 0,
    upperArm: 23, foreArm: 22, limb: 8, arm: 6, stoop: 0},
  dog: {thigh: 20, shin: 18, torso: 26, neck: 12, headRx: 15, headRy: 17, chest: 20, hips: 15, belly: 0,
    upperArm: 17, foreArm: 16, limb: 6, arm: 5, stoop: 0},
  wyvern: {thigh: 14, shin: 15, torso: 39, neck: 22, headRx: 19, headRy: 17, chest: 24, hips: 19, belly: 0,
    upperArm: 22, foreArm: 18, limb: 8, arm: 6, stoop: 0},
  raven: {thigh: 8, shin: 12, torso: 27, neck: 6, headRx: 15, headRy: 16, chest: 18, hips: 11, belly: 0,
    upperArm: 16, foreArm: 12, limb: 4, arm: 4, stoop: 0},
  man: {thigh: 66, shin: 64, torso: 86, neck: 13, headRx: 25, headRy: 28, chest: 26, hips: 19, belly: 0,
    upperArm: 58, foreArm: 55, limb: 12, arm: 9.5, stoop: 0},
  woman: {thigh: 63, shin: 61, torso: 80, neck: 13, headRx: 24, headRy: 27, chest: 21, hips: 22, belly: 0,
    upperArm: 54, foreArm: 52, limb: 11, arm: 8.5, stoop: 0},
  child: {thigh: 36, shin: 34, torso: 54, neck: 7, headRx: 25, headRy: 27, chest: 18, hips: 17, belly: 2,
    upperArm: 34, foreArm: 33, limb: 11, arm: 9, stoop: 0},
  elder: {thigh: 62, shin: 61, torso: 82, neck: 12, headRx: 25, headRy: 28, chest: 25, hips: 21, belly: 3,
    upperArm: 55, foreArm: 53, limb: 11.5, arm: 9, stoop: 7},
  large: {thigh: 66, shin: 64, torso: 92, neck: 12, headRx: 27, headRy: 29, chest: 33, hips: 27, belly: 8,
    upperArm: 60, foreArm: 57, limb: 15, arm: 12.5, stoop: 0},
  slim: {thigh: 69, shin: 67, torso: 88, neck: 14, headRx: 23, headRy: 27, chest: 20, hips: 17, belly: 0,
    upperArm: 61, foreArm: 58, limb: 11, arm: 8.5, stoop: 0},
};

/**
 * Heads are drawn smaller than the base rigs, for tall, elegant, about six-heads-high figures like the reference
 * channel's (2026-12-08); close-ups carry the faces. Scaling the body's head size (rather than only drawing a
 * smaller head) keeps the neck, hands, camera framing and stature all consistent. The monsters and animals keep
 * their own proportions.
 */
export const HEAD_SCALE = 0.82;
for (const key of ["man", "woman", "child", "elder", "large", "slim"]) {
  BODIES[key].headRx *= HEAD_SCALE;
  BODIES[key].headRy *= HEAD_SCALE;
}

const staged = new Map<string, Body>();

/** A body taller or shorter by `stature` (gods are drawn larger than life); the same object every time. */
export function stature(key: string, factor: number): Body {
  const base = BODIES[key];
  if (!base || Math.abs(factor - 1) < 1e-6) return base;
  const id = `${key}@${factor}`;
  let body = staged.get(id);
  if (!body) {
    body = Object.fromEntries(Object.entries(base).map(([name, value]) => [name, value * factor])) as Body;
    staged.set(id, body);
  }
  return body;
}

export type Pose = {
  lean: number; head: number;
  armB: [number, number]; armF: [number, number];
  legB: [number, number]; legF: [number, number];
  /** 0 standing, 1 lying on the back along the ground. */
  lie: number;
  /** Extra height off the ground (jumps). */
  lift: number;
  /** 0 for ordinary legs, 1 for legs folded cross-legged in front view (the lap is drawn instead of legs). */
  fold?: number;
};

const P = (p: Partial<Pose>): Pose => ({
  lean: 0, head: 0, armB: [-8, 10], armF: [8, 12], legB: [-4, 3], legF: [4, 3], lie: 0, lift: 0, ...p,
});

/** Key poses the planner can name. Arms and legs not mentioned rest naturally. */
export const POSES: Record<string, Pose> = {
  idle: P({}),
  point: P({armF: [100, 0], head: -3}),
  cheer: P({armB: [165, 10], armF: [170, 5], head: -10}),
  think: P({armF: [32, 140], armB: [28, 96], head: 6}),
  shrug: P({armF: [18, 84], armB: [10, 88], head: 9}),
  surprised: P({armF: [30, 125], armB: [24, 130], lean: -6, head: -6}),
  sit: P({legF: [86, 88], legB: [80, 86], armF: [36, 44], armB: [30, 48], lean: 4}),
  kneel: P({legF: [34, 123], legB: [14, 112], armF: [14, 38], armB: [-8, 18]}),
  cower: P({legF: [44, 84], legB: [36, 88], lean: 26, head: 16, armF: [150, 118], armB: [140, 124]}),
  bow: P({lean: 30, head: 14, armF: [12, 70], armB: [-6, 10]}),
  pray: P({armF: [58, 84], armB: [52, 90], head: 12}),
  "arms-crossed": P({armF: [22, 112], armB: [16, 118], head: -2}),
  carry: P({armF: [62, 46], armB: [56, 52], lean: -4}),
  hold: P({armF: [34, 76]}),
  push: P({lean: 20, armF: [84, 8], armB: [78, 12], legF: [26, 6], legB: [-26, 12]}),
  // Strike: arm raised far back over the head, then swung through the target with the body behind it.
  // The raised arm is written as 195, not -165: same pose, but blending from the idle arm then lifts it over the
  // head and the swing comes down over the top instead of sweeping past the legs.
  "strike-back": P({armF: [200, -30], armB: [-84, 30], lean: -28, head: -12, legF: [34, 8], legB: [-34, 16]}),
  "strike-hit": P({armF: [108, 6], armB: [44, 44], lean: 26, head: 6, legF: [40, 30], legB: [-38, 10]}),
  // The swing carries past the target before it settles back into strike-hit.
  "strike-over": P({armF: [128, 4], armB: [58, 50], lean: 33, head: 10, legF: [44, 34], legB: [-40, 8]}),
  stagger: P({lean: -18, head: -10, armF: [60, 70], armB: [40, 80], legF: [18, 4], legB: [-30, 16]}),
  embrace: P({armF: [78, 78], armB: [70, 86], lean: 14, head: 6}),
  eat: P({armF: [40, 150], head: 4}),
  "throw-back": P({armF: [-158, -34], armB: [40, 30], lean: -20, head: -8, legF: [28, 6], legB: [-28, 12]}),
  "throw-release": P({armF: [118, 0], lean: 14, legF: [28, 6], legB: [-26, 8]}),
  "throw-over": P({armF: [140, -4], armB: [-30, 20], lean: 24, head: 6, legF: [34, 14], legB: [-30, 6]}),
  listen: P({head: 7, armF: [6, 20], armB: [-6, 16]}),
  determined: P({lean: 6, armF: [14, 60], armB: [6, 62], head: -2}),
  lie: P({lie: 1, armF: [20, 20], armB: [-20, 12], legF: [6, 4], legB: [-2, 6], head: -6}),
  "sit-ground": P({legF: [66, 158], legB: [-70, -158], armF: [10, 26], armB: [-10, -26], fold: 1}),
  // Lotus: cross-legged on the ground or a lotus seat, back straight, hands resting in the lap, head level.
  // Drawn from the front as a folded lap; in profile the thighs lie forward as in sit-ground.
  lotus: P({legF: [66, 158], legB: [-70, -158], armF: [-4, -64], armB: [4, 64], fold: 1}),
  // Action poses (profile). They hold the key frame of the motion; the planner's move, spin and effect cues carry it.
  // Leap: launched off the ground, body stretched forward, both arms thrown ahead, one leg reaching and one trailing.
  leap: P({lean: 20, head: -10, armF: [124, 4], armB: [108, 8], legF: [62, 10], legB: [-54, 26], lift: 64}),
  // Fall: limbs flung up and out, legs bent and kicking, head tipped back. The tumble is the actor's tilt or spin.
  fall: P({lean: -16, head: -14, armF: [158, 30], armB: [-148, 36], legF: [44, 72], legB: [-26, 64], lift: 30}),
  // Hurl: the throwing arm high and forward at the moment of release, the other arm braced, a wide stance.
  hurl: P({lean: 22, head: 4, armF: [148, 2], armB: [-34, 22], legF: [38, 10], legB: [-36, 16]}),
  // Reach up: one arm stretched straight overhead toward something high, the face turned up to it.
  "reach-up": P({lean: -4, head: -24, armF: [152, 0], armB: [24, 22], legF: [6, 3], legB: [-6, 3]}),
  // Grow: chest out, arms spread and a little down, standing taller than anyone around; the scale cue does the rest.
  grow: P({lean: -8, head: -8, armF: [52, 0], armB: [-52, 0], legF: [14, 3], legB: [-16, 3]}),
};


const mixN = (a: number, b: number, p: number) => a + (b - a) * p;
const mix2 = (a: [number, number], b: [number, number], p: number): [number, number] => [mixN(a[0], b[0], p), mixN(a[1], b[1], p)];

export function blend(a: Pose, b: Pose, p: number): Pose {
  if (p <= 0) return a;
  if (p >= 1) return b;
  return {lean: mixN(a.lean, b.lean, p), head: mixN(a.head, b.head, p), armB: mix2(a.armB, b.armB, p),
    armF: mix2(a.armF, b.armF, p), legB: mix2(a.legB, b.legB, p), legF: mix2(a.legF, b.legF, p),
    lie: mixN(a.lie, b.lie, p), lift: mixN(a.lift, b.lift, p), fold: mixN(a.fold ?? 0, b.fold ?? 0, p)};
}

/** Adds a gait on top of a pose. `amount` fades it in and out; `phase` comes from distance travelled. */
export function gait(pose: Pose, kind: "walk" | "run" | "climb", phase: number, amount: number): Pose {
  if (amount <= 0) return pose;
  const s = Math.sin(phase), c = Math.cos(phase);
  const add = (base: [number, number], d: [number, number]): [number, number] =>
    [base[0] + d[0] * amount, base[1] + d[1] * amount];
  if (kind === "walk") {
    return {...pose,
      legF: add(pose.legF, [24 * s, 22 * Math.max(0, -c)]),
      legB: add(pose.legB, [-24 * s, 22 * Math.max(0, c)]),
      armF: add(pose.armF, [-20 * s, 8]),
      armB: add(pose.armB, [20 * s, 8]),
      lift: pose.lift + amount * 4 * Math.abs(c)};
  }
  if (kind === "run") {
    return {...pose, lean: pose.lean + 22 * amount, head: pose.head - 8 * amount,
      legF: add(pose.legF, [54 * s, 34 + 50 * Math.max(0, -c)]),
      legB: add(pose.legB, [-54 * s, 34 + 50 * Math.max(0, c)]),
      armF: add(pose.armF, [-58 * s, 86]),
      armB: add(pose.armB, [58 * s, 86]),
      lift: pose.lift + amount * 15 * Math.abs(c)};
  }
  return {...pose,
    armF: add(pose.armF, [150 + 25 * s, 20]),
    armB: add(pose.armB, [150 - 25 * s, 20]),
    legF: add(pose.legF, [40 + 30 * s, 50 + 30 * s]),
    legB: add(pose.legB, [40 - 30 * s, 50 - 30 * s])};
}

export type Point = {x: number; y: number};
export type Joints = {
  hip: Point; shoulder: Point; neck: Point; head: Point; lean: number; headTilt: number;
  elbowF: Point; handF: Point; elbowB: Point; handB: Point;
  kneeF: Point; ankleF: Point; kneeB: Point; ankleB: Point;
};

const dir = (deg: number, length: number): Point => {
  const r = (deg * Math.PI) / 180;
  return {x: Math.sin(r) * length, y: Math.cos(r) * length};
};
const rot = (p: Point, deg: number): Point => {
  const r = (deg * Math.PI) / 180;
  return {x: p.x * Math.cos(r) - p.y * Math.sin(r), y: p.x * Math.sin(r) + p.y * Math.cos(r)};
};
const add = (a: Point, b: Point): Point => ({x: a.x + b.x, y: a.y + b.y});

/**
 * Joint positions for a pose. The hips are lifted so the lowest foot or knee touches the ground,
 * which makes sitting and kneeling land correctly without per-pose offsets. Lying is applied by the
 * drawing as a rotation, so the joints here are always for the upright body.
 */
export function joints(body: Body, pose: Pose): Joints {
  const lean = pose.lean + body.stoop;
  const leg = (angles: [number, number]) => {
    const knee = dir(angles[0], body.thigh);
    const ankle = add(knee, dir(angles[0] - angles[1], body.shin));
    return {knee, ankle};
  };
  const f = leg(pose.legF), b = leg(pose.legB);
  const lowest = Math.max(f.knee.y, f.ankle.y, b.knee.y, b.ankle.y);
  const hip = {x: 0, y: -lowest - pose.lift};
  const up = (v: Point) => add(hip, rot(v, lean));
  const shoulder = up({x: 2, y: -body.torso});
  const neck = up({x: 3, y: -body.torso - body.neck});
  const head = add(neck, rot({x: 4, y: -body.headRy}, lean + pose.head));
  const arm = (angles: [number, number], offset: number) => {
    const s = add(shoulder, rot({x: offset, y: 4}, lean));
    const elbow = add(s, rot(dir(angles[0], body.upperArm), lean));
    const hand = add(elbow, rot(dir(angles[0] + angles[1], body.foreArm), lean));
    return {elbow, hand};
  };
  const af = arm(pose.armF, 4), ab = arm(pose.armB, -6);
  return {
    hip, shoulder, neck, head, lean, headTilt: lean + pose.head,
    elbowF: af.elbow, handF: af.hand, elbowB: ab.elbow, handB: ab.hand,
    kneeF: add(hip, f.knee), ankleF: add(hip, f.ankle), kneeB: add(hip, b.knee), ankleB: add(hip, b.ankle),
  };
}

export function armShoulder(joint: Joints, front: boolean): Point {
  return add(joint.shoulder, rot({x: front ? 4 : -6, y: 4}, joint.lean));
}

/** Arms swinging toward or away from the camera read shorter across the image in the front view. */
export const FRONT_ARM_DEPTH = 0.6;

/** The arm root of the front-view figure: out at the edge of the chest rather than on the profile's shoulder. */
export function frontArmShoulder(joint: Joints, body: Body, near: boolean): Point {
  return add(joint.shoulder, {x: (near ? 1 : -1) * body.chest * 1.05, y: 4});
}

/** The arm root in either view. */
export function viewArmShoulder(joint: Joints, body: Body, front: boolean, near: boolean): Point {
  return front ? frontArmShoulder(joint, body, near) : armShoulder(joint, near);
}

/**
 * The same animated skeleton seen from the front: the spine centres on the feet, the shoulders and hips open
 * across the image, and arm and leg swing is kept but foreshortened. The profile view returns `joints` as is.
 */
export function viewJoints(body: Body, pose: Pose, front: boolean): Joints {
  const side = joints(body, pose);
  if (!front) return side;
  const centred = (point: Point): Point => ({x: 0, y: point.y});
  const spine = {...side, shoulder: centred(side.shoulder), neck: centred(side.neck),
    head: centred(side.head), headTilt: side.headTilt * 0.4};
  const arm = (point: Point, near: boolean) => {
    const from = armShoulder(side, near);
    const to = frontArmShoulder(spine, body, near);
    return {x: to.x + (point.x - from.x) * FRONT_ARM_DEPTH, y: to.y + point.y - from.y};
  };
  const leg = (point: Point, direction: number) => ({x: point.x * 0.5 + direction * body.hips * 0.72, y: point.y});
  return {...spine, elbowF: arm(side.elbowF, true), handF: arm(side.handF, true),
    elbowB: arm(side.elbowB, false), handB: arm(side.handB, false),
    kneeF: leg(side.kneeF, 1), ankleF: leg(side.ankleF, 1), kneeB: leg(side.kneeB, -1), ankleB: leg(side.ankleB, -1)};
}

/** Fan the extra limbs from the moving shoulders while retaining the main elbow and wrist motion. */
export function extraArm(j: Joints, index: number) {
  const front = index % 2 === 0;
  const row = Math.floor(index / 2);
  const root = armShoulder(j, front);
  const shoulder = add(root, rot({x: front ? 4 : -4, y: 8 + row * 7}, j.lean));
  const sourceElbow = front ? j.elbowF : j.elbowB;
  const sourceHand = front ? j.handF : j.handB;
  const upper = {x: sourceElbow.x - root.x, y: sourceElbow.y - root.y};
  const fore = {x: sourceHand.x - sourceElbow.x, y: sourceHand.y - sourceElbow.y};
  const angle = (v: Point) => Math.atan2(v.x, v.y) * 180 / Math.PI;
  // Carry the animated swing and flex into each arm's own resting angle.
  const delta = (v: Point, rest: number) => {
    const degrees = ((angle(v) - rest + j.lean + 540) % 360) - 180;
    return 34 * Math.sin(degrees * Math.PI / 180);
  };
  const side = front ? 1 : -1;
  const elbow = add(shoulder, rot(dir(side * (117 - row * 34) + delta(upper, front ? 24 : -8),
    Math.hypot(upper.x, upper.y) * 0.94), j.lean));
  const hand = add(elbow, rot(dir(side * (159 - row * 44) + delta(fore, front ? 83 : 2),
    Math.hypot(fore.x, fore.y) * 0.94), j.lean));
  return {shoulder, elbow, hand};
}

/**
 * The extra arms of a many-armed figure seen from the front: raised out to each side of the head like the
 * iconography of Vishnu, the first on the near side and the second on the far side, a further pair above them.
 * The main arms keep their own animation (they carry the held props and gestures); these follow the swing a little.
 */
export function frontExtraArm(j: Joints, body: Body, index: number, count = 2) {
  const near = index % 2 === 0;
  const row = Math.floor(index / 2);
  const side = near ? 1 : -1;
  const [upperAt, foreAt] = fanRow(row, Math.max(1, Math.ceil(count / 2)));
  const shoulder = add(frontArmShoulder(j, body, near), {x: side * 1.5, y: -2 - row * 3});
  const sway = ((near ? j.handF : j.handB).x - shoulder.x) * 0.06;
  const upper = dir(side * upperAt, body.upperArm * 0.98);
  const elbow = add(shoulder, {x: upper.x * 1.05 + sway, y: upper.y});
  const fore = dir(side * foreAt, body.foreArm * 0.92);
  const hand = add(elbow, {x: fore.x * 1.05, y: fore.y});
  return {shoulder, elbow, hand};
}

/**
 * Upper-arm and forearm angles (degrees from straight down, outward) for row `row` of `pairs` pairs of extra arms.
 * The rows fan out like the spokes of a wheel from the lowest, held at the hip, to the highest, raised beside the
 * head; a single pair is raised to head height. Elbows stay bent so no arm reads as a straight pole.
 */
export function fanRow(row: number, pairs: number): [number, number] {
  const rows: Record<number, [number, number][]> = {
    1: [[100, 146]],
    2: [[78, 124], [112, 158]],
    3: [[66, 112], [92, 142], [122, 164]],
  };
  const table = rows[Math.min(pairs, 3)];
  return table[Math.min(row, table.length - 1)];
}

/**
 * Arm angles that put the hand on `target` (local coordinates), keeping the elbow below the line from
 * shoulder to hand as a real arm would. Unreachable targets get a straight arm pointing at them.
 */
export function reachAngles(body: Body, pose: Pose, target: Point, near = true, frontView = false): [number, number] {
  const lean = pose.lean + body.stoop;
  const shoulder = viewArmShoulder(viewJoints(body, pose, frontView), body, frontView, near);
  const depth = frontView ? FRONT_ARM_DEPTH : 1;
  const d = rot({x: (target.x - shoulder.x) / depth, y: target.y - shoulder.y}, -lean);
  const U = body.upperArm, L = body.foreArm;
  const dist = Math.max(Math.abs(U - L) + 1, Math.min(Math.hypot(d.x, d.y), U + L - 0.5));
  const aim = (Math.atan2(d.x, d.y) * 180) / Math.PI;
  const alpha = (Math.acos((U * U + dist * dist - L * L) / (2 * U * dist)) * 180) / Math.PI;
  const beta = (Math.acos((L * L + dist * dist - U * U) / (2 * L * dist)) * 180) / Math.PI;
  return [aim - alpha, alpha + beta];
}

/** Where a hand ends up in world coordinates, for props held in it. */
export function handWorld(body: Body, pose: Pose, at: {x: number; y: number; facing: 1 | -1; scale: number},
                          front = true): Point {
  const j = joints(body, pose);
  const hand = front ? j.handF : j.handB;
  return {x: at.x + hand.x * at.facing * at.scale, y: at.y + hand.y * at.scale};
}
