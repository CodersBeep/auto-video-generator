/**
 * Life in the picture between the planned moves:
 *
 * - Camera drift: a slow, never-repeating float of the frame (a few pixels and a fraction of a percent of zoom),
 *   like a camera on a gentle hand or a slow crane. Held shots stop looking like still paintings, and because the
 *   set's depth layers follow the camera at different rates the float also gives a little parallax. It runs on the
 *   sequence clock, so a held sequence floats continuously across its lines.
 * - Motion blur: anything that moves far between two frames (a throw, a leap, a flight, a whip of the camera) is
 *   smeared along its path, which is what the eye expects from fast motion at 24 fps.
 *
 * Both are applied only where the frame is drawn (Scene.tsx). The camera planner (camera.ts) and the checker stay
 * exact, so framing tests and the planner's samples are unchanged.
 */
import {actorSeed} from "./life";
import {STAGE} from "./layout";
import type {Camera} from "./camera";

/** Screen pixels (on the 1280-wide stage) the drift travels at most, by how close the shot is. */
const DRIFT_WIDE = 5;
const DRIFT_CLOSE = 9;
/** Zoom breathing, as a share of the zoom. */
const BREATH = 0.007;
/** Room the drift needs inside the stage at zoom 1: a full-stage shot is pushed in this far so it can float. */
const DRIFT_ROOM = 1.016;

const TAU = 2 * Math.PI;

/** Smooth, non-repeating wobble in [-1, 1] from three incommensurate slow sines. */
function wobble(clock: number, seed: number, base: number): number {
  const a = Math.sin(TAU * base * clock + TAU * seed);
  const b = Math.sin(TAU * base * 1.93 * clock + TAU * actorSeed(`b${seed}`));
  const c = Math.sin(TAU * base * 0.61 * clock + TAU * actorSeed(`c${seed}`));
  return (a + 0.55 * b + 0.4 * c) / 1.95;
}

/**
 * The drawn camera: the planned camera plus the drift. `strength` scales it (0 turns it off). The result never
 * shows past the stage edge when the plan did not.
 */
export function driftCamera(cam: Camera, clock: number, key: string, strength = 1): Camera {
  if (strength <= 0 || cam.blur) return cam;
  const seed = actorSeed(`drift:${key}`);
  // Closer shots drift a little more in screen space, as a longer lens on a hand would.
  const closeness = Math.min(1, Math.max(0, (cam.zoom - 1) / 1.6));
  const amplitude = strength * (DRIFT_WIDE + (DRIFT_CLOSE - DRIFT_WIDE) * closeness);
  const breath = 1 + strength * BREATH * wobble(clock, actorSeed(`z${seed}`), 0.047);
  // A wider-than-stage view (extreme wide) has no room to move sideways; it only breathes.
  if (cam.zoom < 1) return {...cam, zoom: cam.zoom * breath};
  const zoom = Math.max(cam.zoom, 1 + (DRIFT_ROOM - 1) * Math.min(1, strength)) * breath;
  const dx = amplitude * wobble(clock, seed, 0.063) / zoom;
  const dy = 0.6 * amplitude * wobble(clock, actorSeed(`y${seed}`), 0.051) / zoom;
  const halfW = STAGE.width / zoom / 2, halfH = STAGE.height / zoom / 2;
  const within = (value: number, half: number, size: number, planned: number) => {
    // Only hold inside the stage if the planned frame was inside it too.
    if (planned - half < -0.5 || planned + half > size + 0.5) return value;
    return Math.min(size - half, Math.max(half, value));
  };
  return {
    ...cam,
    zoom,
    cx: within(cam.cx + dx, halfW, STAGE.width, cam.cx),
    cy: within(cam.cy + dy, halfH, STAGE.height, cam.cy),
  };
}

/** Motion over one frame, in stage pixels on screen, below which nothing is smeared (walks, gestures, drift). */
const BLUR_START = 9;
/** Share of the per-frame travel the smear covers: a film shutter is open for about half of each frame. */
const SHUTTER = 0.38;
/** Longest smear, in stage pixels on screen. */
const BLUR_MAX = 16;

/** A smear: the trail behind a moving thing, as a vector pointing back along its path (in its own user space). */
export type Smear = {x: number; y: number};
type Point = {x: number; y: number};

const onScreen = (point: Point, cam: Camera): Point => ({x: (point.x - cam.cx) * cam.zoom, y: (point.y - cam.cy) * cam.zoom});

/** The trail for a travel of (dx, dy) screen pixels in one frame, or undefined while it should stay sharp. */
function trail(dx: number, dy: number, start: number): Point | undefined {
  const travel = Math.hypot(dx, dy);
  if (!(travel > start) || travel > 400) return undefined; // a jump this large is a cut or a teleport
  const length = Math.min(BLUR_MAX, (travel - start * 0.5) * SHUTTER);
  return {x: -dx / travel * length, y: -dy / travel * length};
}

/**
 * The smear for something that moved from `before` to `after` (world points) in one frame, measured on screen, so
 * a figure the camera follows stays sharp while the set behind it streaks. In the thing's (world) user space.
 */
export function smearOf(before: Point | undefined, after: Point, camBefore: Camera, camAfter: Camera): Smear | undefined {
  if (!before) return undefined;
  const a = onScreen(before, camBefore), b = onScreen(after, camAfter);
  const back = trail(b.x - a.x, b.y - a.y, BLUR_START);
  return back && {x: round(back.x / camAfter.zoom), y: round(back.y / camAfter.zoom)};
}

/** The set's smear while the camera pans quickly, in stage pixels (the set is drawn in screen space). */
export function cameraSmear(before: Camera | undefined, after: Camera): Smear | undefined {
  if (!before || after.blur || before.blur) return undefined;
  // The set moves on screen opposite to the camera.
  const back = trail(-(after.cx - before.cx) * after.zoom, -(after.cy - before.cy) * after.zoom, BLUR_START * 1.3);
  return back && {x: round(back.x), y: round(back.y)};
}

/** Offsets for the smear's taps, from the thing itself back along its trail. */
export const SMEAR_TAPS = [0, 1 / 3, 2 / 3, 1];

const round = (value: number) => Math.round(value * 100) / 100;
