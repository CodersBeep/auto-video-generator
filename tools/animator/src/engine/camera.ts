import {Look, type EpisodeSpec, type SceneSpec} from "../spec/schema";
import {ease, lerp} from "./ease";
import {type PlacedProp, type Point, STAGE, propPoint, topOf} from "./layout";
import {type ActorState, type SceneState, actorCentre, carryAtEnd, evaluate, faceOf, facesFront, hoverBody, impactShake,
  type Options} from "./timeline";
import {BODIES, viewJoints} from "../rigs/body";
import {FLYER_SCALE} from "../rigs/Flyer";
import {propShape} from "../world/props";
import {CAPTION_ZONE} from "./Captions";
import {SIGN_KINDS} from "../world/signs";

/**
 * How much of the stage's width each shot size shows. An establishing shot of an empty place shows the whole stage;
 * with people in it, it frames them at this width so they are not specks at its edge.
 */
const VIEW_WIDTH: Record<string, number> = {establishing: 1100, wide: 960, medium: 740, close: 380, insert: 300};

/** How wide a close shot opens to keep a figure lying across its foreground whole. */
const FOREGROUND_WIDTH = 820;

/** The extreme-wide view: wider than the painted stage, for armies and vast places. */
const EXTREME_WIDE_ZOOM = 0.8;

/** On-screen height (stage px) from which a prop counts as part of a wide shot's picture. */
const BIG_PROP = 150;

export type Camera = {cx: number; cy: number; zoom: number; blur?: number};
type Bounds = {left: number; right: number; top: number; bottom: number};
const FRAME_MARGIN = 20;

/** Top of a standing actor's head (with room for a crown or helmet). */
function headTop(actor: ActorState): number {
  return faceOf(actor).y - (facesFront(actor) ? actor.body.headRy * 2.2 : 48) * actor.scale;
}

/** Feet of a standing actor (with a margin for the shadow). */
const feet = (actor: ActorState) => actor.y + 14 * actor.scale;

/**
 * Frames people head to feet with the feet above the caption zone (when the scene has captions), so a caption
 * never covers anyone's feet or the action on the floor.
 */
function fitBody(top: number, bottom: number, zoom: number, safe: number): {zoom: number; cy: number} {
  const usable = 1 - safe;
  if (bottom - top > (STAGE.height / zoom) * usable) zoom = Math.max(1, (STAGE.height * usable) / (bottom - top));
  const viewH = STAGE.height / zoom;
  return {zoom, cy: top - (viewH * usable - (bottom - top)) / 2 + viewH / 2};
}

function around({x, y}: Point, w: number, h = w): Bounds {
  return {left: x - w, right: x + w, top: y - h, bottom: y + h};
}

function merge(bounds: Bounds[]): Bounds {
  return {left: Math.min(...bounds.map(b => b.left)), right: Math.max(...bounds.map(b => b.right)),
    top: Math.min(...bounds.map(b => b.top)), bottom: Math.max(...bounds.map(b => b.bottom))};
}

function rotate({x, y}: Point, angle: number): Point {
  const sin = Math.sin(angle * Math.PI / 180);
  const cos = Math.cos(angle * Math.PI / 180);
  return {x: x * cos - y * sin, y: x * sin + y * cos};
}

function bodyPoint(a: ActorState, point: Point): Point {
  // Match the character rig's lying, squash, facing and tilt transforms.
  const lying = rotate(point, -90 * a.pose.lie);
  const squash = clamp(a.squash, -0.5, 0.6);
  const world = rotate({x: (lying.x - 40 * a.pose.lie) * a.facing * a.scale * (1 + 0.22 * squash),
    y: (lying.y - a.body.hips * a.pose.lie) * a.scale * (1 - 0.24 * squash)}, a.tilt);
  return {x: a.x + world.x, y: a.y + world.y};
}

function bodyBounds(actor: ActorState, left: number, top: number, right: number, bottom: number,
                    origin: Point, tilt = 0): Bounds {
  return merge([left, right].flatMap(x => [top, bottom].map(y => {
    const offset = rotate({x, y}, tilt);
    return around(bodyPoint(actor, {x: origin.x + offset.x, y: origin.y + offset.y}), 9 * actor.shake);
  })));
}

function flyerBounds(actor: ActorState, faceOnly: boolean): Bounds {
  const size = FLYER_SCALE * actor.scale * (actor.body === BODIES.child ? 0.75 : 1);
  // The flying rig has its own local dimensions, with the head forward of the actor's origin.
  return merge((faceOnly ? [-10, 45] : [-57, 45]).flatMap(x => [-74, faceOnly ? 10 : 50].map(y => {
    const point = rotate({x: x * actor.facing * size, y: y * size}, actor.tilt);
    return around({x: actor.x + point.x, y: actor.y + point.y}, 9 * actor.shake);
  })));
}

export function headBounds(actor: ActorState): Bounds {
  if (actor.mode === "fly" && actor.flight === "fast") return flyerBounds(actor, true);
  actor = hoverBody(actor);
  const front = facesFront(actor);
  const j = viewJoints(actor.body, actor.pose, front);
  const {headRx: rx, headRy: ry} = actor.body;
  // The timeline exposes the head dimensions but not the look. Allow for the tallest headwear
  // (including the peacock feather and its lift on an animal head) and the longest muzzle.
  // A front face has no muzzle and sits centred, so its box is narrower.
  if (front) return bodyBounds(actor, -1.42 * rx, -(actor.headroom ?? 2.2) * ry, 1.42 * rx, 2.25 * ry, j.head, j.headTilt);
  return bodyBounds(actor, -2.1 * rx, -2.8 * ry, 2.1 * rx, 2.5 * ry, j.head, j.headTilt);
}

type Portrait = "face" | "close" | "medium";

function personBounds(actor: ActorState, portrait?: Portrait): Bounds {
  if (actor.mode === "fly" && actor.flight === "fast") return flyerBounds(actor, portrait === "face");
  const head = headBounds(actor);
  if (actor.pose.lie > 0.5) portrait = undefined;
  if (portrait === "face") return head;
  actor = hoverBody(actor);
  const front = facesFront(actor);
  const j = viewJoints(actor.body, actor.pose, front);
  const joint = (point: Point, radius: number) => bodyBounds(actor, -radius, -radius, radius, radius, point);
  const {arm, chest, limb, hips} = actor.body;
  // Seen from the front, the shoulders and hips span the full width of the body.
  const shoulders = joint(j.shoulder, chest * (front ? 1.45 : 1) + 5);
  const arms = [j.elbowF, j.elbowB, j.handF, j.handB].map(point => joint(point, arm));
  const upper = [head, shoulders, ...arms];
  if (portrait === "close") {
    // Leave room for reaching arms while allowing lowered arms to continue below the portrait.
    const extended = arms.filter(bounds => bounds.bottom <= shoulders.bottom + 0.25 * actor.body.upperArm * actor.scale
      && (bounds.left < shoulders.left || bounds.right > shoulders.right));
    const bounds = merge(upper);
    const upperBody = front ? bodyBounds(actor, 0, 0, 0, actor.body.torso * 0.48, j.shoulder) : shoulders;
    return {...bounds, bottom: merge([head, shoulders, upperBody, ...extended]).bottom};
  }
  if (portrait === "medium") {
    // Head to knees. The crown allowance may rise above the painted stage, which no camera can show: clamp it there.
    const bounds = merge([...upper, joint(j.hip, hips * (front ? 1.65 : 1)), ...[j.kneeF, j.kneeB].map(point => joint(point, limb))]);
    return {...bounds, top: Math.max(bounds.top, 0)};
  }
  return merge([...upper, joint(j.hip, hips * (front ? 1.65 : 1)), ...[j.kneeF, j.kneeB].map(point => joint(point, limb)),
    ...[j.ankleF, j.ankleB].map(point => bodyBounds(actor, 7 - limb, 2 - limb / 2, 7 + limb, 2 + limb / 2, point))]);
}

function propBounds(prop: PlacedProp, part?: string): Bounds {
  const shape = propShape(prop.spec.kind);
  if (part) {
    const anchor = propPoint(prop, part);
    const offset = rotate({x: anchor.x - prop.x, y: anchor.y - prop.base}, prop.tilt);
    return around({x: prop.x + offset.x, y: prop.base + offset.y}, Math.min(20, 12 * prop.scale));
  }
  const half = (shape.width ?? shape.height * 1.2) * prop.scale / 2;
  return merge([-half, half].flatMap(x => [0, -shape.height * prop.scale].map(y => {
    const point = rotate({x, y}, prop.tilt);
    return around({x: prop.x + point.x, y: prop.base + point.y}, 0);
  })));
}

/** A followed medium shot frames head to knees (the hero framing); other follows and wides keep the whole body. */
const followPortrait = (key?: {shot: string; follow?: boolean; frame?: string[]}): Portrait | undefined =>
  key?.follow && key.shot === "medium" ? "medium" : undefined;

function groupBounds(state: SceneState, refs: string[], portrait?: Portrait, fullBody = false): Bounds | undefined {
  const bounds: Bounds[] = [];
  for (const ref of refs) {
    const [id, part] = ref.split(".");
    const actor = state.actors.find(a => a.id === id);
    const prop = state.props.get(id);
    if (actor && actor.opacity > 0) {
      bounds.push(personBounds(actor, !fullBody && part === "face" ? "face" : portrait));
      const held = !part && actor.holding ? state.props.get(actor.holding) : undefined;
      if (held && held.opacity > 0) bounds.push(propBounds(held));
    } else if (prop && prop.opacity > 0) {
      bounds.push(propBounds(prop, part));
    }
  }
  return bounds.length ? merge(bounds) : undefined;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function fitGroup(bounds: Bounds, preferred: Camera, safe: number, allowOverscan = false): Camera {
  const stage = allowOverscan ? {left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity}
    : {left: 0, top: 0, right: STAGE.width, bottom: STAGE.height};
  const left = Math.max(bounds.left - FRAME_MARGIN, stage.left);
  const right = Math.min(bounds.right + FRAME_MARGIN, stage.right);
  const top = Math.max(bounds.top - FRAME_MARGIN, stage.top);
  const bottom = Math.min(bounds.bottom + FRAME_MARGIN, stage.bottom);
  const zoom = Math.max(allowOverscan ? 0 : 1, Math.min(preferred.zoom, STAGE.width / (right - left),
    STAGE.height * (1 - safe) / (bottom - top)));
  const halfW = STAGE.width / zoom / 2;
  const halfH = STAGE.height / zoom / 2;
  const maxY = Math.min(top + halfH, stage.bottom - halfH);
  // When feet are near the painted edge, preserve the whole subject before reserving caption space.
  const safeY = Math.min(maxY, bottom - halfH + 2 * halfH * safe);
  return {...preferred, zoom, cx: clamp(preferred.cx, Math.max(stage.left + halfW, right - halfW), Math.min(left + halfW, stage.right - halfW)),
    cy: clamp(preferred.cy, Math.max(stage.top + halfH, bottom - halfH, safeY), maxY)};
}

/** Keep neighboring heads clear of a portrait's edges. Prefer moving the frame off a
 * bystander if the subject still fits, otherwise widen to include their head and shoulders. */
type Neighbor = {head: Bounds; upper: Bounds};

function portraitNeighbors(state: SceneState, refs: string[], neighbors = new Map<string, Neighbor>()) {
  const subjects = new Set(refs.map(ref => ref.split(".")[0]));
  for (const actor of state.actors) {
    if (actor.opacity <= 0 || subjects.has(actor.id)) continue;
    const prior = neighbors.get(actor.id);
    const head = headBounds(actor), upper = personBounds(actor, "close");
    neighbors.set(actor.id, prior ? {head: merge([prior.head, head]), upper: merge([prior.upper, upper])} : {head, upper});
  }
  return neighbors;
}

function protectPortrait(neighbors: Iterable<Neighbor>, subject: Bounds, camera: Camera,
                         safe: number, overscan: boolean): Camera {
  let bounds = subject;
  for (const {head, upper} of neighbors) {
    const halfW = STAGE.width / camera.zoom / 2;
    const halfH = STAGE.height / camera.zoom / 2;
    const left = camera.cx - halfW, right = camera.cx + halfW;
    if (head.right <= left || head.left >= right || head.bottom <= camera.cy - halfH
        || head.top >= camera.cy + halfH) continue;
    if (head.left >= left + FRAME_MARGIN && head.right <= right - FRAME_MARGIN
        && head.top >= camera.cy - halfH + FRAME_MARGIN && head.bottom <= camera.cy + halfH - FRAME_MARGIN) continue;
    const moveAway = (head.left + head.right) / 2 < camera.cx ? head.right + halfW + FRAME_MARGIN : head.left - halfW - FRAME_MARGIN;
    const moved = fitGroup(bounds, {...camera, cx: moveAway}, safe, overscan);
    const movedHalf = STAGE.width / moved.zoom / 2;
    if (Math.abs(moved.cx - camera.cx) < halfW * 0.55 &&
        (head.right <= moved.cx - movedHalf || head.left >= moved.cx + movedHalf)) {
      camera = moved;
    } else {
      bounds = merge([bounds, upper]);
      camera = fitGroup(bounds, camera, safe, true);
    }
  }
  return camera;
}

/** Widen if a prone figure would dominate or be clipped across the foreground. */
function protectForeground(state: SceneState, camera: Camera, safe: number, subject?: Bounds): Camera {
  if (camera.zoom <= STAGE.width / FOREGROUND_WIDTH) return camera;
  const halfW = STAGE.width / camera.zoom / 2, halfH = STAGE.height / camera.zoom / 2;
  const bodies = state.actors.filter(actor => actor.opacity > 0 && actor.pose.lie > 0.5)
    // A body lying just past the frame's side counts too: with slim, small-headed figures a close-up can miss the
    // fallen figure beside the speaker entirely.
    .map(actor => personBounds(actor)).filter(body =>
      body.left < camera.cx + halfW * 1.25 && body.right > camera.cx - halfW * 1.25
      && body.top < camera.cy + halfH && body.bottom > camera.cy
      && (body.right - body.left > halfW * 0.9 || body.left < camera.cx - halfW || body.right > camera.cx + halfW));
  if (!bodies.length) return camera;
  const wide = {...camera, zoom: STAGE.width / FOREGROUND_WIDTH};
  return fitGroup(merge(subject ? [subject, ...bodies] : bodies), wide, safe, true);
}

function keepTogether(state: SceneState, refs: string[], zoom: number, safe: number, portrait?: Portrait): Camera | undefined {
  const bounds = groupBounds(state, refs, portrait);
  if (!bounds) return undefined;
  const {left, right, top, bottom} = bounds;
  return fitGroup(bounds, {cx: (left + right) / 2, cy: (top + bottom) / 2 + STAGE.height / zoom * safe / 2, zoom}, safe);
}

const SUBJECT_SHOTS = new Set(["object", "detail"]);
const isSubjectShot = (shot: string) => SUBJECT_SHOTS.has(shot);
/** Frame height an object or detail shot fills unless the key says otherwise. */
const DEFAULT_FILL: Record<string, number> = {object: 0.5, detail: 0.8};

/** The part of an actor a detail shot frames: a box around it, in stage pixels. */
function actorPartBounds(actor: ActorState, part: string): Bounds {
  const s = actor.scale, {headRx: rx, headRy: ry} = actor.body;
  const face = faceOf(actor);
  const j = viewJoints(actor.body, actor.pose, facesFront(actor));
  switch (part) {
    case "throat": {
      // Jaw to collar: the neck with the chin above it, centred just under the face.
      const c = {x: face.x, y: face.y + 1.0 * ry * s};
      return around(c, 1.25 * rx * s, 1.5 * ry * s);
    }
    case "eyes": return around({x: face.x, y: face.y - 0.12 * ry * s}, 1.0 * rx * s, 0.5 * ry * s);
    case "chest": return around(bodyPoint(actor, {x: (j.shoulder.x * 2 + j.hip.x) / 3, y: (j.shoulder.y * 2 + j.hip.y) / 3}), 40 * s);
    case "hand": case "hands": {
      // The hands with their forearms, never a bare hand: at the cut-out's hand size the frame would be a coloured ball.
      const box = merge([j.elbowF, j.handF, j.elbowB, j.handB].map(p => around(bodyPoint(actor, p), 24 * s)));
      const c = {x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2};
      return around(c, Math.max((box.right - box.left) / 2, 120 * s), Math.max((box.bottom - box.top) / 2, 85 * s));
    }
    case "feet": case "foot": return merge([j.ankleF, j.ankleB].map(p => around(bodyPoint(actor, {x: p.x + 6, y: p.y}), 30 * s)));
    default: return around(face, 1.2 * rx * s, 1.3 * ry * s);
  }
}

/**
 * An object or detail shot: frames only the named target, large and centred, whatever stands beside it. A prop is
 * framed whole (or at its named part, such as an elephant's foot); an actor part is "face", "eyes", "chest", "throat", "hand" or
 * "feet". The target fills `fill` of the frame height (width permitting). Neighbours are ignored on purpose, so
 * the picture crops other figures rather than widening to keep them.
 */
function subjectCamera(state: SceneState, on: string | undefined, shot: string, fill?: number, safe = 0): Camera {
  const [id, part = ""] = (on ?? "").split(".");
  const actor = state.actors.find(a => a.id === id && a.opacity > 0);
  const prop = state.props.get(id);
  let bounds: Bounds | undefined;
  if (actor) bounds = actorPartBounds(actor, part);
  else if (prop?.opacity) {
    bounds = propBounds(prop);
    if (part && propShape(prop.spec.kind).parts[part]) {
      const at = propPoint(prop, part);
      // A named part (a foot, a mouth) is a small region round its anchor, a third of the prop at most.
      const reach = Math.min(0.45 * (bounds.right - bounds.left), 0.45 * (bounds.bottom - bounds.top), 110);
      bounds = around(at, reach);
    }
  }
  if (!bounds) return frameOn(state, undefined, "establishing", undefined, safe);
  const share = fill ?? DEFAULT_FILL[shot];
  const h = Math.max(bounds.bottom - bounds.top, 1), w = Math.max(bounds.right - bounds.left, 1);
  const zoom = clamp(Math.min(STAGE.height * share / h, STAGE.width * 0.9 / w), 1, 9);
  // An object sits above the caption strip; a detail fills the frame and lets the captions overlay it.
  const lift = shot === "object" ? STAGE.height / zoom * safe / 2 : 0;
  const centred = {cx: (bounds.left + bounds.right) / 2, cy: (bounds.top + bounds.bottom) / 2 + lift, zoom};
  // A detail may sit on the edge of the painted stage (a foot on the ground): keep it centred rather than slide it.
  return shot === "detail" ? centred : insideStage(centred);
}

function frameOn(state: SceneState, on: string | undefined, shot: string, angle?: string, safe = 0,
                 group?: string[], at?: {x: number; y: number}, fill?: number, portrait?: Portrait): Camera {
  if (shot === "extreme-wide") return {cx: STAGE.width / 2, cy: 345, zoom: EXTREME_WIDE_ZOOM};
  if (isSubjectShot(shot)) return subjectCamera(state, on, shot, fill, safe);
  let zoom = STAGE.width / VIEW_WIDTH[shot];
  // A sign is read, not glanced at: its whole board stays in frame (above the caption zone) whatever the shot size.
  const sign = on && shot !== "establishing" && !group?.length ? state.props.get(on.split(".")[0]) : undefined;
  if (sign && SIGN_KINDS.includes(sign.spec.kind as never) && sign.opacity > 0) group = [sign.spec.id];
  const insert = shot === "insert" && (!group?.length || group.length === 1) ? group?.[0] ?? on : undefined;
  const [insertId, part] = insert?.split(".") ?? [];
  const focusProp = state.props.get(insertId);
  if (focusProp?.opacity) {
    const bounds = propBounds(focusProp, part);
    const focus = {cx: (bounds.left + bounds.right) / 2,
      cy: (bounds.top + bounds.bottom) / 2 + STAGE.height / zoom * safe / 2, zoom};
    return {...fitGroup(bounds, focus, safe), blur: 6};
  }
  const grouped = group?.length ? keepTogether(state, group, zoom, safe, portrait) : undefined;
  if (grouped) return grouped;
  let cx = STAGE.width / 2;
  let cy = STAGE.height / 2;
  const standing = state.actors.filter((a) => a.mode === "stand" && a.opacity > 0);
  // An establishing shot of an empty place shows the whole painted stage.
  if (shot === "establishing" && !standing.length) zoom = 1;
  if (at && !on) {
    // A place, not a subject: the view is centred on this frame point (a stretch of sky, a far hillside).
    cx = at.x * STAGE.width;
    cy = at.y * STAGE.height;
  } else if ((!on || shot === "establishing") && standing.length) {
    // No subject named: frame everyone standing, head to feet, as tight as the shot size allows.
    // Someone lying down (knocked back, fallen) spreads out sideways, so they need more room.
    const reach = (a: ActorState) => (90 + 130 * a.pose.lie) * a.scale;
    // A wide shot shows the scene, not just its people: a big thing in it (the serpent rising beside Hanuman, a
    // kraken, a chariot) is part of the picture. Small props are left to the closer shots.
    const big = shot === "wide" || shot === "establishing" ? [...state.props.values()].filter((p) => p.opacity > 0 && p.base - topOf(p) >= BIG_PROP) : [];
    const half = (p: PlacedProp) => (p.base - topOf(p)) * 0.6;
    const left = Math.min(...standing.map((a) => a.x - reach(a)), ...big.map((p) => p.x - half(p)));
    const right = Math.max(...standing.map((a) => a.x + reach(a)), ...big.map((p) => p.x + half(p)));
    const top = Math.min(...standing.map(headTop), ...big.map(topOf)) - 24;
    const bottom = Math.max(...standing.map(feet), ...big.map((p) => Math.min(p.base, STAGE.height))) + 24;
    zoom = Math.max(1, Math.min(zoom, STAGE.width / (right - left), STAGE.height / (bottom - top)));
    cx = (left + right) / 2;
    ({zoom, cy} = fitBody(top, bottom, zoom, safe));
  }
  if (on && shot !== "establishing") {
    const [name, part] = on.split(".");
    const actor = state.actors.find((a) => a.id === name);
    const prop = state.props.get(name);
    const viewH = () => STAGE.height / zoom;
    if (actor) {
      const centre = shot === "close" || shot === "insert" ? faceOf(actor) : actorCentre(actor);
      cx = centre.x;
      cy = centre.y;
      if (angle === "low" && actor.mode === "stand" && (shot === "close" || shot === "medium")) {
        zoom *= 1.1;
        cy = faceOf(actor).y + viewH() * 0.2;
      }
    } else if (prop) {
      const point = propPoint(prop, part);
      cx = point.x;
      cy = point.y;
      // A close shot of an object never cuts off the head of someone standing at it: widen to include them.
      const halfW = STAGE.width / zoom / 2;
      const near = state.actors.filter((a) => a.mode === "stand" && a.opacity > 0 && Math.abs(a.x - cx) < halfW * 1.1);
      if (near.length) {
        const top = Math.min(...near.map(headTop)) - 20;
        const bottom = Math.max(prop.base, ...near.map((a) => a.y)) + 20;
        const needed = bottom - top;
        if (needed > viewH()) zoom = Math.max(STAGE.width / VIEW_WIDTH.wide, STAGE.height / needed);
        cx = (Math.min(cx, ...near.map((a) => a.x)) + Math.max(cx, ...near.map((a) => a.x))) / 2;
        cy = Math.min((top + bottom) / 2, top + viewH() / 2);
      }
    }
  }
  return insideStage({cx, cy, zoom});
}

function insideStage({cx, cy, zoom}: Camera): Camera {
  if (zoom < 1) return {cx, cy, zoom};
  const halfW = STAGE.width / zoom / 2;
  const halfH = STAGE.height / zoom / 2;
  return {cx: clamp(cx, halfW, STAGE.width - halfW), cy: clamp(cy, halfH, STAGE.height - halfH), zoom};
}

type CameraKey = SceneSpec["camera"][number];
type ShotPlan = {camera: Camera; bounds: Bounds; portrait?: Portrait; fullBody: boolean; end: number};
const shotPlans = new WeakMap<SceneSpec, {ground: number; rigs: string; plans: Map<number, ShotPlan | undefined>}>();
const rigNames = new Map(Object.entries(BODIES).map(([name, body]) => [body, name]));

function references(key: CameraKey): string[] {
  return key.frame?.length ? key.frame : key.on ? [key.on] : [];
}

function planShot(scene: SceneSpec, state: SceneState, keys: CameraKey[], i: number, safe: number): ShotPlan | undefined {
  const key = keys[i];
  if (key.shot === "extreme-wide" || isSubjectShot(key.shot)) return;
  const refs = references(key);
  if (!refs.some(ref => state.actors.some(actor => actor.id === ref.split(".")[0]))) return;
  // Replay with the same bodies the caller evaluated. Rig is the only cast field the timeline reads.
  const rigs = state.actors.map(actor => rigNames.get(actor.body) ?? "man");
  const signature = rigs.join(",");
  let cache = shotPlans.get(scene);
  if (!cache || cache.ground !== state.ground || cache.rigs !== signature) {
    cache = {ground: state.ground, rigs: signature, plans: new Map()};
    shotPlans.set(scene, cache);
  }
  if (cache.plans.has(i)) return cache.plans.get(i);

  const cast = Object.fromEntries(state.actors.map((actor, index) => [actor.id, Look.parse({rig: rigs[index]})]));
  const start = i === 0 ? 0 : key.t;
  const end = Math.max(start, Math.min(scene.duration, keys[i + 1] ? keys[i + 1].t - 1e-7 : scene.duration));
  const samples = new Set([start, end]);
  // Sample at the highest supported render rate, with extra samples for brief authored actions.
  for (let frame = Math.ceil(start * 60); frame / 60 < end; frame++) samples.add(frame / 60);
  for (const action of scene.timeline) {
    const duration = action.duration ?? 0;
    for (let step = 0; step <= 8; step++) {
      const time = action.t + duration * step / 8;
      if (time >= start && time <= end) samples.add(time);
    }
  }
  const options = {cast, effects: false, velocity: false};
  const initial = evaluate(scene, state.ground, start, options);
  const portraits: Partial<Record<CameraKey["shot"], Portrait>> = {close: "close", insert: key.frame?.length ? undefined : "face"};
  const fallbacks: Partial<Record<CameraKey["shot"], CameraKey["shot"]>> = {insert: "close", close: "medium", medium: "wide"};
  const envelopes = new Map<CameraKey["shot"], Bounds>();
  const sizes: CameraKey["shot"][] = [];
  for (let shot: CameraKey["shot"] | undefined = key.shot; shot; shot = fallbacks[shot]) sizes.push(shot);
  const full = (shot: CameraKey["shot"]) => shot !== "insert" && shot !== "close";
  const neighbors = new Map<string, Neighbor>();
  for (const time of samples) {
    const sample = time === start ? initial : evaluate(scene, state.ground, time, options);
    if (key.shot === "close" || key.shot === "medium") portraitNeighbors(sample, refs, neighbors);
    for (const shot of sizes) {
      let bounds = groupBounds(sample, refs, portraits[shot], full(shot));
      // Retain the vertical framing of nearby people already in a single-subject medium or wide.
      if (bounds && !key.frame?.length && (key.shot === "medium" || key.shot === "wide")) {
        const subject = sample.actors.find(actor => actor.id === refs[0].split(".")[0]);
        if (subject) {
          for (const actor of sample.actors) {
            if (actor !== subject && actor.mode === "stand" && actor.opacity > 0
                && Math.abs(actor.x - subject.x) < VIEW_WIDTH[key.shot] / 2 + 50 * actor.scale) {
              bounds.top = Math.min(bounds.top, headBounds(actor).top);
              bounds.bottom = Math.max(bounds.bottom, feet(actor));
            }
          }
        }
      }
      const previous = envelopes.get(shot);
      if (bounds) envelopes.set(shot, previous ? merge([previous, bounds]) : bounds);
    }
  }

  let plan: ShotPlan | undefined;
  for (const shot of sizes) {
    const bounds = envelopes.get(shot);
    if (!bounds) continue;
    const preferred = frameOn(initial, key.on, shot, key.angle, safe, shot === "insert" ? key.frame : undefined, key.at);
    const subject = initial.actors.find(actor => actor.id === key.on);
    if (key.portrait && subject && shot === "close") {
      // A front face is narrower than a profile with its nose and hair, so the portrait sits tighter.
      const push = key.portrait === "push";
      preferred.zoom = facesFront(subject) ? (push ? 4.5 : 4) : (push ? 3.8 : 3.2);
      const face = faceOf(subject);
      const height = STAGE.height / preferred.zoom;
      preferred.cx = face.x;
      preferred.cy = face.y + height * (key.angle === "low" ? 0.31 : 0.22);
      const listener = initial.actors.find(actor => actor.id === key.over && actor.opacity > 0);
      if (listener) {
        const direction = Math.sign(listener.x - face.x);
        const halfWidth = STAGE.width / (2 * preferred.zoom);
        // Put the listener at the near edge where the blocking permits it. The
        // speaker's pose bounds still take priority when people stand far apart.
        preferred.cx += direction * clamp(Math.abs(listener.x - face.x) - halfWidth,
          -halfWidth * 0.55, halfWidth * 0.85);
      }
    }
    if (key.frame?.length || !portraits[shot]) {
      preferred.cx = (bounds.left + bounds.right) / 2;
      if (key.angle !== "low") preferred.cy = (bounds.top + bounds.bottom) / 2 + STAGE.height / preferred.zoom * safe / 2;
    }
    const fitted = fitGroup(bounds, preferred, safe, !!key.portrait);
    const camera = protectPortrait(neighbors.values(), bounds, fitted, safe, !!key.portrait);
    plan = {camera, bounds, portrait: portraits[shot], fullBody: full(shot), end};
    // A subject too big for the size asked (a god drawn larger than life) keeps a looser frame of that size as long
    // as it is still tighter than the next size down, rather than dropping straight to it.
    const next = fallbacks[shot];
    if (key.portrait || camera.zoom >= STAGE.width / VIEW_WIDTH[shot] - 1e-7
        || (next && camera.zoom >= STAGE.width / VIEW_WIDTH[next] * 1.15)) break;
  }
  cache.plans.set(i, plan);
  return plan;
}

function activeKey(keys: CameraKey[], t: number): number {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
  return i;
}

export type ShotContext = {
  options: Options;
  previousCamera?: Camera;
  master?: {start: Camera; end: Camera; duration: number};
  cutaway?: {start: number; end: number; camera: Camera; key: CameraKey};
};

const shotContexts = new WeakMap<EpisodeSpec, ShotContext[]>();

/** Evaluate outgoing states once, in episode order, then plan one move for each contiguous master shot. */
export function episodeShots(episode: EpisodeSpec, sceneGround: (scene: SceneSpec) => number): ShotContext[] {
  const cached = shotContexts.get(episode);
  if (cached) return cached;
  const contexts: ShotContext[] = [];
  const groups: {indices: number[]; duration: number; bounds?: Bounds}[] = [];
  const {scenes, cast} = episode;
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i], previous = scenes[i - 1];
    const continued = scene.transition_in === "continue" && previous && !previous.card && !previous.graphic && !previous.replay;
    const before = contexts[i - 1];
    const sequenceTime = continued ? (before.options.sequenceTime ?? 0) + previous.duration : 0;
    const options: Options = {cast, sequenceTime};
    const next = scenes[i + 1];
    if (next && next.transition_in !== "continue"
        && (next.setting.id !== scene.setting.id || next.setting.room !== scene.setting.room)) {
      options.exitOnAscent = true;
    }
    if (continued) options.carry = carryAtEnd(previous, sceneGround(previous), before.options);
    contexts.push({options});
    if (!scene.sequence || scene.card || scene.graphic || scene.replay) continue;
    if (!continued || previous.sequence?.id !== scene.sequence.id) groups.push({indices: [], duration: 0});
    const group = groups[groups.length - 1];
    group.indices.push(i);
    group.duration += scene.duration;
  }

  // Combine the blocking of an anchor and its returns, so the same opening composition works for each visit.
  const anchors = new Map<string, Bounds>();
  for (const group of groups) {
    for (const i of group.indices) {
      const scene = scenes[i];
      const context = contexts[i];
      context.options.sequenceDuration = group.duration;
      const times = new Set([0, scene.duration]);
      for (let t = 0; t < scene.duration; t += 0.1) times.add(t);
      for (const action of scene.timeline) {
        if (action.do !== "effect" && action.do !== "flash") {
          times.add(Math.min(scene.duration, action.t));
          times.add(Math.min(scene.duration, action.t + (action.duration ?? 0.6)));
        }
      }
      const framed = new Set(scene.camera.flatMap(key => key.frame ?? []));
      for (const t of times) {
        const state = evaluate(scene, sceneGround(scene), t, {...context.options, effects: false, velocity: false});
        // Ignore the offstage portion of an entrance when finding the master framing.
        const refs = [...state.actors.filter(actor => framed.has(actor.id) || (actor.x > 55 && actor.x < STAGE.width - 55)).map(actor => actor.id),
          ...[...state.props.values()].map(prop => prop.spec.id)];
        const bounds = groupBounds(state, refs, undefined, true);
        if (bounds) group.bounds = group.bounds ? merge([group.bounds, bounds]) : bounds;
      }
    }
    const anchor = scenes[group.indices[0]].sequence?.anchor;
    if (anchor && group.bounds) {
      const previous = anchors.get(anchor);
      anchors.set(anchor, previous ? merge([previous, group.bounds]) : group.bounds);
    }
  }
  for (const group of groups) {
    const procession = group.indices.some(i => scenes[i].timeline.some(cue =>
      cue.do === "fall-down" || (cue.do === "move" && cue.stride !== undefined)));
    const anchor = scenes[group.indices[0]].sequence?.anchor;
    const bounds = (anchor && anchors.get(anchor)) || group.bounds;
    const fullStage = {cx: STAGE.width / 2, cy: STAGE.height / 2, zoom: 1};
    const fixedBlocking = group.indices.some(i => scenes[i].planned_blocking);
    // Carried positions and falling silhouettes can reach past the painted stage edges.
    // Fit both ends of the master to the full motion envelope so the opening cannot clip either.
    const fitMotion = procession || fixedBlocking;
    const start = fitMotion && bounds ? fitGroup(bounds, fullStage, CAPTION_ZONE, true) : fullStage;
    const end = bounds
      ? fitGroup(bounds, {cx: (bounds.left + bounds.right) / 2, cy: (bounds.top + bounds.bottom) / 2, zoom: 1.12},
        CAPTION_ZONE, fitMotion)
      : start;
    const master = {start, end, duration: group.duration};
    let used = false;
    for (const i of group.indices) {
      const scene = scenes[i], context = contexts[i];
      context.master = master;
      const activeProcession = scene.timeline.some(cue => cue.do === "fall-down"
        || (cue.do === "move" && cue.stride !== undefined));
      const key = scene.camera.find(key => key.t >= 0.8 && key.ease === "cut" && references(key).length
        && (key.shot === "close" || key.shot === "insert")
        && (!procession || (!activeProcession && key.shot === "close" && scene.timeline.some(cue =>
          cue.do === "think" && cue.who === key.on))));
      if (!used && key && key.t + 1.7 <= scene.duration) {
        const ground = sceneGround(scene);
        const options = {...context.options, effects: false, velocity: false};
        const state = evaluate(scene, ground, key.t, options);
        const refs = references(key);
        const portrait = key.shot === "close" ? "close" : key.frame ? undefined : "face";
        let target = groupBounds(state, refs, portrait);
        if (target) {
          const end = key.t + 1.7;
          const neighbors = new Map<string, Neighbor>();
          for (let time = key.t; time < end; time += 1 / 60) {
            const sample = time === key.t ? state : evaluate(scene, ground, time, options);
            const bounds = groupBounds(sample, refs, portrait);
            if (bounds) target = merge([target, bounds]);
            if (key.shot === "close") portraitNeighbors(sample, refs, neighbors);
          }
          const preferred = frameOn(state, key.on, key.shot, key.angle, CAPTION_ZONE, key.frame);
          const fitted = fitGroup(target, preferred, CAPTION_ZONE, true);
          // A fallen figure beside the speaker is widened into the frame, not cut off at its edge.
          const camera = protectForeground(state, protectPortrait(neighbors.values(), target, fitted, CAPTION_ZONE, true),
            CAPTION_ZONE, target);
          context.cutaway = {start: key.t, end, camera, key};
          used = true;
        }
      }
    }
  }
  // A hand-authored continue without sequence metadata still inherits the outgoing camera.
  for (let i = 1; i < scenes.length; i++) {
    if (!contexts[i].options.carry || contexts[i].master) continue;
    const scene = scenes[i - 1], context = contexts[i - 1];
    const state = evaluate(scene, sceneGround(scene), scene.duration, {...context.options, effects: false});
    contexts[i].previousCamera = cameraAt(scene, state, scene.duration, context);
  }
  shotContexts.set(episode, contexts);
  return contexts;
}

function interpolateCamera(from: Camera, to: Camera, progress: number): Camera {
  return {cx: lerp(from.cx, to.cx, progress), cy: lerp(from.cy, to.cy, progress),
    zoom: lerp(from.zoom, to.zoom, progress),
    ...(from.blur || to.blur ? {blur: lerp(from.blur ?? 0, to.blur ?? 0, progress)} : {})};
}

/** Camera at time t, with the active key's slow push (`push`) applied over its span. */
export function cameraAt(scene: SceneSpec, state: SceneState, t: number, context?: ShotContext): Camera {
  const cam = withPush(scene, state, t, baseCameraAt(scene, state, t, context));
  const keys = [...scene.camera].sort((a, b) => a.t - b.t);
  const key = keys[activeKey(keys, t)];
  // Safety net: a character shot that shows no head and no prop is a blank frame. Show the establishing frame instead.
  if (key && !key.at && ["close", "medium", "wide", "insert"].includes(key.shot) && emptyFrame(state, cam)) {
    if (!warnedBlank.has(scene.id)) {
      warnedBlank.add(scene.id);
      console.warn(`quality warning: scene ${scene.id} framed no actor head or prop at ${t.toFixed(2)}s; using the establishing frame`);
    }
    return frameOn(state, undefined, "establishing", undefined, scene.captions.length ? CAPTION_ZONE : 0);
  }
  return cam;
}

const warnedBlank = new Set<string>();

/** True when actors or props are on stage but none of their heads or bodies falls inside the frame. */
export function emptyFrame(state: SceneState, cam: Camera): boolean {
  const halfW = STAGE.width / cam.zoom / 2;
  const halfH = STAGE.height / cam.zoom / 2;
  const inside = (b: Bounds) => b.right > cam.cx - halfW && b.left < cam.cx + halfW && b.bottom > cam.cy - halfH && b.top < cam.cy + halfH;
  const actors = state.actors.filter(actor => actor.opacity > 0);
  const props = [...state.props.values()].filter(prop => prop.opacity > 0);
  if (!actors.length && !props.length) return false;
  return !actors.some(actor => inside(headBounds(actor))) && !props.some(prop => inside(propBounds(prop)));
}

function withPush(scene: SceneSpec, state: SceneState, t: number, cam: Camera): Camera {
  const keys = [...scene.camera].sort((a, b) => a.t - b.t);
  const i = activeKey(keys, t);
  const push = keys[i].push;
  if (!push) return cam;
  const end = keys[i + 1]?.t ?? scene.duration;
  const progress = ease("inOut", clamp((t - keys[i].t) / Math.max(0.01, end - keys[i].t), 0, 1));
  const pushed = moved(cam, push, progress, keys[i].move ?? "in");
  if (!keys[i].follow) return pushed;
  // A followed subject must stay inside the frame as the push closes in on it.
  const bounds = groupBounds(state, references(keys[i]), followPortrait(keys[i]), !followPortrait(keys[i]));
  return bounds ? fitGroup(bounds, pushed, scene.captions.length ? CAPTION_ZONE : 0, !followPortrait(keys[i])) : pushed;
}

/**
 * The key's slow move at `progress` (0..1): in closes in by `amount`; out starts that much closer and pulls back to the
 * planned frame; left and right travel sideways by `amount` of the view's width, centred on the planned frame. A
 * sideways move on a frame that already shows the whole stage first closes in just enough to have room to travel,
 * and never shows past the stage's edge.
 */
export function moved(cam: Camera, amount: number, progress: number, move: "in" | "out" | "left" | "right"): Camera {
  if (move === "in") return {...cam, zoom: cam.zoom * (1 + amount * progress)};
  if (move === "out") return {...cam, zoom: cam.zoom * (1 + amount * (1 - progress))};
  // A view wider than the painted stage (extreme wide) has no edge to travel to: it closes in instead.
  if (cam.zoom < 1) return {...cam, zoom: cam.zoom * (1 + amount * progress)};
  const zoom = Math.max(cam.zoom, 1 / (1 - amount));
  const viewW = STAGE.width / zoom;
  const sign = move === "right" ? 1 : -1;
  const cx = clamp(cam.cx + sign * (progress - 0.5) * amount * viewW, viewW / 2, STAGE.width - viewW / 2);
  return {...cam, zoom, cx};
}

/** Camera at time t, retaining the current shot's subjects until the next key takes over. */
function baseCameraAt(scene: SceneSpec, state: SceneState, t: number, context?: ShotContext): Camera {
  {
    // An object or detail shot frames its target alone, even inside a held sequence that otherwise keeps one master view.
    const keys = [...scene.camera].sort((a, b) => a.t - b.t);
    const key = keys[activeKey(keys, t)];
    if (isSubjectShot(key.shot)) return subjectCamera(state, key.on, key.shot, key.fill, scene.captions.length ? CAPTION_ZONE : 0);
  }
  if (context?.master && !scene.camera[0]?.follow) {
    const {start, end, duration} = context.master;
    const progress = clamp(((context.options.sequenceTime ?? 0) + t) / duration, 0, 1);
    const travel = ease("inOut", progress);
    // Interpolate the visible rectangle linearly so it contains the envelope throughout the move.
    const master = {...interpolateCamera(start, end, travel), zoom: 1 / lerp(1 / start.zoom, 1 / end.zoom, travel)};
    const cut = context.cutaway;
    if (!cut || t < cut.start || t >= cut.end) return master;
    const camera = interpolateCamera(cut.camera, master, ease("inOut", clamp((t - cut.end + 0.55) / 0.55, 0, 1)));
    const refs = references(cut.key);
    const target = groupBounds(state, refs, cut.key.shot === "close" ? "close" : cut.key.frame ? undefined : "face");
    if (!target) return master;
    const fitted = fitGroup(target, camera, CAPTION_ZONE, true);
    const framed = cut.key.shot === "close" ? protectPortrait(portraitNeighbors(state, refs).values(),
      target, fitted, CAPTION_ZONE, true) : fitted;
    return protectForeground(state, framed, CAPTION_ZONE, target);
  }
  if (state.departing?.size) {
    const launch = scene.timeline.find(action => action.do === "ascend" && state.departing?.has(action.who) && action.t < t);
    if (launch) {
      const before = Math.max(0, launch.t - 1e-7);
      const starting = evaluate(scene, state.ground, before, {...context?.options, effects: false, velocity: false});
      return cameraAt(scene, {...starting, departing: undefined}, before, context);
    }
  }
  const keys = [...scene.camera].sort((a, b) => a.t - b.t);
  const i = activeKey(keys, t);
  const safe = scene.captions.length ? CAPTION_ZONE : 0;
  const key = keys[i];
  const plan = key.follow ? undefined : planShot(scene, state, keys, i, safe);
  const current = plan?.camera ?? frameOn(state, key.on, key.shot, key.angle, safe, key.frame, key.at, undefined, followPortrait(key));
  let cam = context?.previousCamera
    ? interpolateCamera(context.previousCamera, current, ease("inOut", clamp(t / scene.duration, 0, 1))) : current;
  if (key.portrait === "push" && plan) {
    const progress = clamp((t - key.t) / Math.max(0.01, plan.end - key.t), 0, 1);
    cam = {...current, zoom: current.zoom * lerp(0.78, 1, ease("inOut", progress))};
  }
  let shake = key.shake;
  const next = keys[i + 1];
  // A cut jumps at the key's own time instead of drifting toward it.
  if (next && next.ease !== "cut") {
    const span = Math.min(next.t - key.t, 2.5);
    const start = next.t - span;
    if (t > start) {
      const target = planShot(scene, state, keys, i + 1, safe)?.camera
        ?? frameOn(state, next.on, next.shot, next.angle, safe, next.frame, next.at, next.fill, followPortrait(next));
      const p = ease(next.ease, (t - start) / span);
      cam = interpolateCamera(current, target, p);
      shake = lerp(shake, next.shake, p);
    }
  }
  const kick = Math.min(1, shake + impactShake(scene, t)) * 14;
  const sign = key.on && key.shot !== "establishing" ? state.props.get(key.on.split(".")[0]) : undefined;
  const refs = key.shot === "extreme-wide" ? [] : plan || key.follow || key.frame?.length ? references(key)
    : sign && SIGN_KINDS.includes(sign.spec.kind as never) ? [sign.spec.id] : [];
  const fixed = refs.length > 0 || key.shot === "establishing";
  const moved = {
    ...cam,
    cx: cam.cx + kick * Math.sin(t * 37) * Math.sin(t * 11) + (fixed ? 0 : 4 * Math.sin(t * 0.7)),
    cy: cam.cy + kick * Math.sin(t * 29 + 1) + (fixed ? 0 : 3 * Math.sin(t * 0.53 + 1.3)),
    zoom: cam.zoom * (fixed ? 1 : 1 + 0.035 * Math.min(1, t / Math.max(scene.duration, 1))),
  };
  const live = refs.length ? groupBounds(state, refs, plan?.portrait ?? followPortrait(key), (key.follow && !followPortrait(key)) || plan?.fullBody) : undefined;
  // Check the actual pose too, covering off-grid frames and velocity-dependent tilt.
  const bounds = plan && live ? merge([plan.bounds, live]) : plan?.bounds ?? live;
  // If a cue points to someone who has not entered or has already disappeared,
  // keep the visible cast (or props) in view in the meantime.
  if ((refs.length && !live) || (key.on && !state.actors.some(actor => actor.id === key.on?.split(".")[0] && actor.opacity > 0)
      && !state.props.get(key.on.split(".")[0])?.opacity && !live)) {
    return frameOn(state, undefined, "establishing", undefined, safe);
  }
  const fitted = bounds ? fitGroup(bounds, moved, safe, !!key.portrait) : insideStage(moved);
  const framed = bounds && (key.shot === "close" || key.shot === "medium")
    ? protectPortrait(portraitNeighbors(state, refs).values(), bounds, fitted, safe, !!key.portrait) : fitted;
  return key.shot === "close" || key.shot === "insert" ? protectForeground(state, framed, safe, bounds) : framed;
}

/** Checks declared action subjects at a sampled point before rendering. */
export function clipsFrame(scene: SceneSpec, state: SceneState, group: string[], t: number, context?: ShotContext): boolean {
  const mastered = !!context?.master && !scene.camera[0]?.follow;
  const keys = [...scene.camera].sort((a, b) => a.t - b.t);
  const i = activeKey(keys, t);
  const plan = mastered || keys[i].follow ? undefined : planShot(scene, state, keys, i, scene.captions.length ? CAPTION_ZONE : 0);
  const followed = followPortrait(keys[i]);
  const bounds = groupBounds(state, group, plan?.portrait ?? followed, mastered ? true : plan?.fullBody);
  if (!bounds) return false;
  const {cx, cy, zoom} = cameraAt(scene, state, t, context);
  const halfW = STAGE.width / zoom / 2;
  const halfH = STAGE.height / zoom / 2;
  return bounds.left < cx - halfW - 1 || bounds.right > cx + halfW + 1
    || bounds.top < cy - halfH - 1 || bounds.bottom > cy + halfH + 1;
}

function coverage(subject: Bounds, blocker: Bounds): number {
  const width = Math.max(0, Math.min(subject.right, blocker.right) - Math.max(subject.left, blocker.left));
  const height = Math.max(0, Math.min(subject.bottom, blocker.bottom) - Math.max(subject.top, blocker.top));
  return width * height / ((subject.right - subject.left) * (subject.bottom - subject.top));
}

type Depth = {z: number; air: boolean; y: number};

function inFront(blocker: Depth, subject: Depth): boolean {
  return (blocker.z - subject.z || Number(blocker.air) - Number(subject.air) || blocker.y - subject.y) > 0;
}

/**
 * An occlusion check for explicitly framed subjects and foreground props with known dimensions. The frame can
 * include a person's face or a prop's anchor to permit intended contact, such as reaching into a well.
 */
export function frameBlocker(scene: SceneSpec, state: SceneState, group: string[]) {
  const foreground = [...state.props.values()]
    .filter(prop => prop.opacity >= 0.9 && propShape(prop.spec.kind).width);
  if (!foreground.length) return;
  const propDepth = (prop: PlacedProp): Depth => {
    const holder = state.actors.find(actor => actor.holding === prop.spec.id);
    return {z: prop.spec.z, air: holder?.mode === "fly", y: holder ? holder.y + 2 : prop.base - 0.5};
  };
  for (const ref of group) {
    const [id, part] = ref.split(".");
    const actor = state.actors.find(a => a.id === id);
    const prop = state.props.get(id);
    if (actor?.opacity) {
      const seat = actor.seat ? state.props.get(actor.seat)?.base : undefined;
      const depth = {z: scene.actors.find(a => a.id === id)!.z, air: actor.mode === "fly",
        y: Math.max(actor.y, seat ?? -Infinity) + 1};
      const blocker = foreground.find(item => inFront(propDepth(item), depth) && item.spec.id !== actor.holding
        && item.spec.id !== actor.seat && coverage(headBounds(actor), propBounds(item)) >= 0.75);
      if (blocker) return {id: ref, by: blocker.spec.id};
    } else if (prop?.opacity) {
      const bounds = propBounds(prop, part);
      const depth = propDepth(prop);
      const blocker = foreground.find(item => inFront(propDepth(item), depth) && item.spec.id !== id
        && prop.spec.on !== item.spec.id && coverage(bounds, propBounds(item)) >= 0.8);
      if (blocker) return {id: ref, by: blocker.spec.id};
    }
  }
}

/** SVG transform for a layer at a given depth: 0 is the far sky, 1 moves with the actors. */
export function layerCamera(cam: Camera, depth: number): Camera {
  const zoom = 1 + (cam.zoom - 1) * (0.25 + 0.75 * depth);
  const cx = STAGE.width / 2 + (cam.cx - STAGE.width / 2) * (0.2 + 0.8 * depth);
  const cy = STAGE.height / 2 + (cam.cy - STAGE.height / 2) * (0.2 + 0.8 * depth);
  return {cx, cy, zoom};
}

export function layerTransform(cam: Camera, depth: number): string {
  const {cx, cy, zoom} = layerCamera(cam, depth);
  return `translate(${STAGE.width / 2} ${STAGE.height / 2}) scale(${zoom}) translate(${-cx} ${-cy})`;
}
