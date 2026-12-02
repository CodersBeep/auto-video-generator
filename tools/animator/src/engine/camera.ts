import type {SceneSpec} from "../spec/schema";
import {ease, lerp} from "./ease";
import {type PlacedProp, type Point, STAGE, propPoint, topOf} from "./layout";
import {type ActorState, type SceneState, actorCentre, faceOf, impactShake} from "./timeline";
import {joints} from "../rigs/body";
import {propShape} from "../world/props";
import {CAPTION_ZONE} from "./Captions";
import {SIGN_KINDS} from "../world/signs";

/** How much of the stage's width each shot size shows. */
const VIEW_WIDTH: Record<string, number> = {establishing: 1280, wide: 1180, medium: 820, close: 540, insert: 400};

/** On-screen height (stage px) from which a prop counts as part of a wide shot's picture. */
const BIG_PROP = 150;

export type Camera = {cx: number; cy: number; zoom: number};
type Bounds = {left: number; right: number; top: number; bottom: number};
const FRAME_MARGIN = 20;

/** Top of a standing actor's head (with room for a crown or helmet). */
function headTop(actor: ActorState): number {
  return faceOf(actor).y - 48 * actor.scale;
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
  // Match the lying transform within the character's facing, scale and tilt transforms.
  const lying = rotate(point, -90 * a.pose.lie);
  const world = rotate({x: (lying.x - 40 * a.pose.lie) * a.facing * a.scale,
    y: (lying.y - a.body.hips * a.pose.lie) * a.scale}, a.tilt);
  return {x: a.x + world.x, y: a.y + world.y};
}

function headBounds(actor: ActorState): Bounds {
  if (actor.mode === "fly") return around(actorCentre(actor), 38 * actor.scale, 28 * actor.scale);
  const point = bodyPoint(actor, joints(actor.body, actor.pose).head);
  return around(point, (actor.body.headRx + 9) * actor.scale, Math.max(38, actor.body.headRy + 12) * actor.scale);
}

function personBounds(actor: ActorState, part?: string): Bounds {
  if (part === "face") return headBounds(actor);
  if (actor.mode === "fly") return around(actorCentre(actor), 150 * actor.scale, 100 * actor.scale);
  const j = joints(actor.body, actor.pose);
  const points = [j.shoulder, j.hip, j.elbowF, j.elbowB, j.handF, j.handB, j.kneeF, j.kneeB, j.ankleF, j.ankleB];
  return merge([headBounds(actor), ...points.map(point => around(bodyPoint(actor, point), 16 * actor.scale))]);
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

function groupBounds(state: SceneState, refs: string[]): Bounds | undefined {
  const bounds: Bounds[] = [];
  for (const ref of refs) {
    const [id, part] = ref.split(".");
    const actor = state.actors.find(a => a.id === id);
    const prop = state.props.get(id);
    if (actor && actor.opacity > 0) {
      bounds.push(personBounds(actor, part));
      const held = !part && actor.holding ? state.props.get(actor.holding) : undefined;
      if (held && held.opacity > 0) bounds.push(propBounds(held));
    } else if (prop && prop.opacity > 0) {
      bounds.push(propBounds(prop, part));
    }
  }
  return bounds.length ? merge(bounds) : undefined;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function fitGroup(bounds: Bounds, preferred: Camera, safe: number): Camera {
  const left = Math.max(0, bounds.left - FRAME_MARGIN);
  const right = Math.min(STAGE.width, bounds.right + FRAME_MARGIN);
  const top = Math.max(0, bounds.top - FRAME_MARGIN);
  const bottom = Math.min(STAGE.height, bounds.bottom + FRAME_MARGIN);
  const zoom = Math.max(1, Math.min(preferred.zoom, STAGE.width / (right - left),
    STAGE.height * (1 - safe) / (bottom - top)));
  const halfW = STAGE.width / zoom / 2;
  const halfH = STAGE.height / zoom / 2;
  const maxY = Math.min(top + halfH, STAGE.height - halfH);
  // When feet are near the painted edge, preserve the whole subject before reserving caption space.
  const safeY = Math.min(maxY, bottom - halfH + 2 * halfH * safe);
  return {zoom, cx: clamp(preferred.cx, Math.max(halfW, right - halfW), Math.min(left + halfW, STAGE.width - halfW)),
    cy: clamp(preferred.cy, Math.max(halfH, bottom - halfH, safeY), maxY)};
}

function keepTogether(state: SceneState, refs: string[], zoom: number, safe: number): Camera | undefined {
  const bounds = groupBounds(state, refs);
  if (!bounds) return undefined;
  const {left, right, top, bottom} = bounds;
  return fitGroup(bounds, {cx: (left + right) / 2, cy: (top + bottom) / 2 + STAGE.height / zoom * safe / 2, zoom}, safe);
}

function frameOn(state: SceneState, on: string | undefined, shot: string, angle?: string, safe = 0,
                 group?: string[], at?: {x: number; y: number}): Camera {
  let zoom = STAGE.width / VIEW_WIDTH[shot];
  // A sign is read, not glanced at: its whole board stays in frame (above the caption zone) whatever the shot size.
  const sign = on && shot !== "establishing" && !group?.length ? state.props.get(on.split(".")[0]) : undefined;
  if (sign && SIGN_KINDS.includes(sign.spec.kind as never) && sign.opacity > 0) group = [sign.spec.id];
  const grouped = group?.length ? keepTogether(state, group, zoom, safe) : undefined;
  if (grouped) return grouped;
  let cx = STAGE.width / 2;
  let cy = STAGE.height / 2;
  const standing = state.actors.filter((a) => a.mode === "stand" && a.opacity > 0);
  if (at && !on) {
    // A place, not a subject: the view is centred on this frame point (a stretch of sky, a far hillside).
    cx = at.x * STAGE.width;
    cy = at.y * STAGE.height;
  } else if (!on && shot !== "establishing" && standing.length) {
    // No subject named: frame everyone standing, head to feet, as tight as the shot size allows.
    // Someone lying down (knocked back, fallen) spreads out sideways, so they need more room.
    const reach = (a: ActorState) => (90 + 130 * a.pose.lie) * a.scale;
    // A wide shot shows the scene, not just its people: a big thing in it (the serpent rising beside Hanuman, a
    // kraken, a chariot) is part of the picture. Small props are left to the closer shots.
    const big = shot === "wide" ? [...state.props.values()].filter((p) => p.opacity > 0 && p.base - topOf(p) >= BIG_PROP) : [];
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
      // Close shots frame the face; wider ones the body. Either way the whole head stays in the frame.
      const centre = shot === "close" || shot === "insert" ? faceOf(actor) : actorCentre(actor);
      cx = centre.x;
      cy = centre.y;
      if (actor.mode === "stand" && (shot === "medium" || shot === "wide")) {
        // Medium and wide shots show the whole person: widen until head and feet both fit (giants need it). Anyone
        // standing in the shot with them keeps their head too: a medium on Thor beside Thrym shows Thrym's face.
        const halfW = STAGE.width / zoom / 2;
        const inShot = state.actors.filter((a) => a.mode === "stand" && a.opacity > 0 && Math.abs(a.x - cx) < halfW + 50 * a.scale);
        const top = Math.min(headTop(actor), ...inShot.map(headTop)) - 24;
        const bottom = Math.max(feet(actor), ...inShot.map(feet)) + 24;
        ({zoom, cy} = fitBody(top, bottom, zoom, safe));
      } else if (actor.mode === "stand") cy = Math.min(cy, headTop(actor) + viewH() * 0.42);
      if (angle === "low" && actor.mode === "stand" && (shot === "close" || shot === "medium")) {
        // Looking up at a god or giant: a little tighter, the face high in the frame, the ground gone.
        zoom *= 1.1;
        cy = faceOf(actor).y + viewH() * 0.2;
      }
      if (actor.mode === "stand") {
        // Whatever the shot, the subject's head is never cut: a giant's crown is the first thing the viewer reads.
        const crown = headTop(actor) - 16;
        if (cy - viewH() / 2 > crown) cy = crown + viewH() / 2;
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
  // Keep the view inside the painted area of the setting.
  const halfW = STAGE.width / zoom / 2;
  const halfH = STAGE.height / zoom / 2;
  cx = Math.min(STAGE.width - halfW, Math.max(halfW, cx));
  cy = Math.min(STAGE.height - halfH, Math.max(halfH, cy));
  return {cx, cy, zoom};
}

/**
 * Camera at time t: frames each key's subject (following it as it moves) and eases into the next key,
 * with a slow push and handheld drift so no frame is fully still.
 */
export function cameraAt(scene: SceneSpec, state: SceneState, t: number): Camera {
  const keys = [...scene.camera].sort((a, b) => a.t - b.t);
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
  const safe = scene.captions.length ? CAPTION_ZONE : 0;
  const current = frameOn(state, keys[i].on, keys[i].shot, keys[i].angle, safe, keys[i].frame, keys[i].at);
  let cam = current;
  let shake = keys[i].shake;
  let travelling = false;
  const next = keys[i + 1];
  // A cut jumps at the key's own time (cut on the action) instead of drifting toward it.
  if (next && next.ease !== "cut") {
    // Move toward the next key over the gap before it, capped so changes in framing feel deliberate.
    const span = Math.min(next.t - keys[i].t, 2.5);
    const start = next.t - span;
    if (t > start) {
      const target = frameOn(state, next.on, next.shot, next.angle, safe, next.frame, next.at);
      const p = ease(next.ease, (t - start) / span);
      cam = {cx: lerp(current.cx, target.cx, p), cy: lerp(current.cy, target.cy, p),
        zoom: lerp(current.zoom, target.zoom, p)};
      shake = lerp(shake, next.shake, p);
      travelling = true;
    }
  }
  shake = Math.min(1, shake + impactShake(scene, t)); // blows and landings kick the camera, whatever the shot
  const activeGroup = keys[i].frame;
  if (activeGroup?.length) {
    // Travel to the next shot while retaining the active group until that shot starts.
    const bounds = travelling ? groupBounds(state, activeGroup) : undefined;
    const held = bounds ? fitGroup(bounds, cam, safe) : travelling ? cam : current;
    // Keep an impact's shake: a framed shot stays still otherwise, so the group never drifts out of frame.
    const kick = shake * 14;
    return {...held, cx: held.cx + kick * Math.sin(t * 37) * Math.sin(t * 11), cy: held.cy + kick * Math.sin(t * 29 + 1)};
  }
  const push = 1 + 0.035 * Math.min(1, t / Math.max(scene.duration, 1));
  const jolt = shake * 14;
  return {
    cx: cam.cx + 4 * Math.sin(t * 0.7) + jolt * Math.sin(t * 37) * Math.sin(t * 11),
    cy: cam.cy + 3 * Math.sin(t * 0.53 + 1.3) + jolt * Math.sin(t * 29 + 1),
    zoom: cam.zoom * push,
  };
}

/** Checks declared action subjects at a sampled point before rendering. */
export function clipsFrame(scene: SceneSpec, state: SceneState, group: string[], t: number): boolean {
  const bounds = groupBounds(state, group);
  if (!bounds) return false;
  const {cx, cy, zoom} = cameraAt(scene, state, t);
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
export function layerTransform(cam: Camera, depth: number): string {
  const zoom = 1 + (cam.zoom - 1) * (0.25 + 0.75 * depth);
  const cx = STAGE.width / 2 + (cam.cx - STAGE.width / 2) * (0.2 + 0.8 * depth);
  const cy = STAGE.height / 2 + (cam.cy - STAGE.height / 2) * (0.2 + 0.8 * depth);
  return `translate(${STAGE.width / 2} ${STAGE.height / 2}) scale(${zoom}) translate(${-cx} ${-cy})`;
}
