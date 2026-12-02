import type {SceneSpec} from "../spec/schema";
import {ease, lerp} from "./ease";
import {STAGE, propPoint} from "./layout";
import {type ActorState, type SceneState, actorCentre, faceOf} from "./timeline";

/** How much of the stage's width each shot size shows. */
const VIEW_WIDTH: Record<string, number> = {establishing: 1280, wide: 1180, medium: 820, close: 540, insert: 400};

export type Camera = {cx: number; cy: number; zoom: number};

/** Top of a standing actor's head (with room for a crown or helmet). */
function headTop(actor: ActorState): number {
  return faceOf(actor).y - 48 * actor.scale;
}

/** Feet of a standing actor (with a margin for the shadow). */
const feet = (actor: ActorState) => actor.y + 14 * actor.scale;

function frameOn(state: SceneState, on: string | undefined, shot: string, angle?: string): Camera {
  let zoom = STAGE.width / VIEW_WIDTH[shot];
  let cx = STAGE.width / 2;
  let cy = STAGE.height / 2;
  const standing = state.actors.filter((a) => a.mode === "stand" && a.opacity > 0);
  if (!on && shot !== "establishing" && standing.length) {
    // No subject named: frame everyone standing, head to feet, as tight as the shot size allows.
    const left = Math.min(...standing.map((a) => a.x - 90 * a.scale)), right = Math.max(...standing.map((a) => a.x + 90 * a.scale));
    const top = Math.min(...standing.map(headTop)) - 24, bottom = Math.max(...standing.map(feet)) + 24;
    zoom = Math.max(1, Math.min(zoom, STAGE.width / (right - left), STAGE.height / (bottom - top)));
    cx = (left + right) / 2;
    cy = (top + bottom) / 2;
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
        // Medium and wide shots show the whole person: widen until head and feet both fit (giants need it).
        const top = headTop(actor) - 24, bottom = feet(actor) + 24;
        if (bottom - top > viewH()) zoom = Math.max(1, STAGE.height / (bottom - top));
        cy = (top + bottom) / 2;
      } else if (actor.mode === "stand") cy = Math.min(cy, headTop(actor) + viewH() * 0.42);
      if (angle === "low" && actor.mode === "stand" && (shot === "close" || shot === "medium")) {
        // Looking up at a god or giant: a little tighter, the face high in the frame, the ground gone.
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
  const current = frameOn(state, keys[i].on, keys[i].shot, keys[i].angle);
  let cam = current;
  let shake = keys[i].shake;
  const next = keys[i + 1];
  // A cut jumps at the key's own time (cut on the action) instead of drifting toward it.
  if (next && next.ease !== "cut") {
    // Move toward the next key over the gap before it, capped so changes in framing feel deliberate.
    const span = Math.min(next.t - keys[i].t, 2.5);
    const start = next.t - span;
    if (t > start) {
      const target = frameOn(state, next.on, next.shot, next.angle);
      const p = ease(next.ease, (t - start) / span);
      cam = {cx: lerp(current.cx, target.cx, p), cy: lerp(current.cy, target.cy, p),
        zoom: lerp(current.zoom, target.zoom, p)};
      shake = lerp(shake, next.shake, p);
    }
  }
  const push = 1 + 0.035 * Math.min(1, t / Math.max(scene.duration, 1));
  const jolt = shake * 14;
  return {
    cx: cam.cx + 4 * Math.sin(t * 0.7) + jolt * Math.sin(t * 37) * Math.sin(t * 11),
    cy: cam.cy + 3 * Math.sin(t * 0.53 + 1.3) + jolt * Math.sin(t * 29 + 1),
    zoom: cam.zoom * push,
  };
}

/** SVG transform for a layer at a given depth: 0 is the far sky, 1 moves with the actors. */
export function layerTransform(cam: Camera, depth: number): string {
  const zoom = 1 + (cam.zoom - 1) * (0.25 + 0.75 * depth);
  const cx = STAGE.width / 2 + (cam.cx - STAGE.width / 2) * (0.2 + 0.8 * depth);
  const cy = STAGE.height / 2 + (cam.cy - STAGE.height / 2) * (0.2 + 0.8 * depth);
  return `translate(${STAGE.width / 2} ${STAGE.height / 2}) scale(${zoom}) translate(${-cx} ${-cy})`;
}
