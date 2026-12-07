import {AIRBORNE_POSES, type PlaceSpec, type PropSpec, type SceneSpec} from "../spec/schema";
import {propShape} from "../world/props";

/** Design space: every scene is drawn in a 1280 x 720 stage, then scaled to the output size. */
export const STAGE = {width: 1280, height: 720};

export const SLOT_X: Record<string, number> = {
  "far-left": 120, left: 300, "center-left": 470, center: 640, "center-right": 810, right: 980, "far-right": 1160,
};

export type Point = {x: number; y: number};

/** A slot sits on the ground; a frame point is exactly where it says. */
export function placePoint(place: PlaceSpec, ground: number): Point {
  if (typeof place === "string") return {x: SLOT_X[place], y: ground};
  return {x: place.x * STAGE.width, y: "y" in place ? place.y * STAGE.height : ground};
}

/** Keep large groups compact, retaining the relative sizes of the rigs. */
export function ensembleScale(scene: SceneSpec): number {
  const count = scene.actors.filter(actor => !actor.hidden && !actor.on && !AIRBORNE_POSES.includes(actor.pose)).length;
  return count >= 5 ? Math.max(0.72, 1 - (count - 3) * 0.06) : 1;
}

export type PlacedProp = {spec: PropSpec; x: number; base: number; scale: number; tilt: number; opacity: number;
  pourFacing?: 1 | -1;
  material?: {gold: number; stone: number};
};

/**
 * Puts props on the ground or on top of the prop they stand on, so nothing floats.
 * A prop given a frame point is placed with its base there (things in the air, cliffs that start off-frame).
 */
export function placeProps(scene: SceneSpec, ground: number): Map<string, PlacedProp> {
  const placed = new Map<string, PlacedProp>();
  const visit = (prop: PropSpec, depth: number): PlacedProp => {
    const done = placed.get(prop.id);
    if (done) return done;
    if (depth > scene.props.length) throw new Error(`props in scene ${scene.id} stand on each other in a loop`);
    let {x, y: base} = placePoint(prop.at, ground);
    if (floats(prop)) base -= ICON_LIFT;
    // A prop can also stand on an actor (the mountain on Kurma's shell); the timeline follows the actor.
    const support = prop.on ? scene.props.find((p) => p.id === prop.on) : undefined;
    if (support) {
      const under = visit(support, depth + 1);
      base = topOf(under);
      if (typeof prop.at === "string" && prop.at === under.spec.at) x = under.x;
    }
    const scale = prop.kind === "icon" ? Math.min(prop.scale, ICON_MAX_SCALE) : prop.scale;
    const result = {spec: prop, x, base, scale, tilt: 0, opacity: prop.hidden ? 0 : 1};
    placed.set(prop.id, result);
    return result;
  };
  scene.props.forEach((p) => visit(p, 0));
  return placed;
}

/** How far a symbol icon (float: true) hangs above the floor: about chest-to-head height. */
export const ICON_LIFT = 170;
/** Largest icon scale: a symbol should not outgrow the people beside it. */
const ICON_MAX_SCALE = 1.5;

/** A symbol icon placed at a stage slot floats; one set on a surface or given an exact point stays put. */
export function floats(prop: PropSpec): boolean {
  return prop.kind === "icon" && prop.float && !prop.on && typeof prop.at === "string";
}

export function topOf(prop: PlacedProp): number {
  return prop.base - propShape(prop.spec.kind).height * prop.scale;
}

/** World position of a prop or one of its parts ("jar" or "jar.lid"). */
export function propPoint(placed: PlacedProp, part?: string): Point {
  const shape = propShape(placed.spec.kind);
  const anchor = (part && shape.parts[part]) || {x: 0, y: -shape.height / 2};
  const flip = placed.spec.facing === "left" ? -1 : 1;
  const x = anchor.x * placed.scale * (part === "mouth" ? placed.pourFacing ?? flip : flip), y = anchor.y * placed.scale;
  // The pouring outlet follows the tilt of the container.
  if (part === "mouth") {
    const angle = placed.tilt * Math.PI / 180;
    return {x: placed.x + x * Math.cos(angle) - y * Math.sin(angle),
      y: placed.base + x * Math.sin(angle) + y * Math.cos(angle)};
  }
  return {x: placed.x + x, y: placed.base + y};
}
