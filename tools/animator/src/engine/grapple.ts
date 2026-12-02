import {ease, lerp} from "./ease";
import type {PlacedProp, Point} from "./layout";

export const GRAPPLE_REACH = 0.32;
export const GRAPPLE_SECONDS = 3.2;
const RELEASE = 0.74;

/** A held contact keeps its tip on the hull while the boat rocks. */
export type Grip = {point: Point; amount: number};

function rotate(point: Point, degrees: number): Point {
  const a = degrees * Math.PI / 180;
  return {x: point.x * Math.cos(a) - point.y * Math.sin(a),
    y: point.x * Math.sin(a) + point.y * Math.cos(a)};
}

export function hullContact(boat: PlacedProp, creature: PlacedProp): Point {
  const side = Math.sign(creature.x - boat.x) || 1;
  const offset = rotate({x: side * 111 * boat.scale, y: -36 * boat.scale}, boat.tilt);
  return {x: boat.x + offset.x, y: boat.base + offset.y};
}

export function gripInCreature(creature: PlacedProp, target: Point, amount: number): Grip {
  const delta = rotate({x: target.x - creature.x, y: target.y - creature.base}, -creature.tilt);
  const flip = creature.spec.facing === "left" ? -1 : 1;
  return {point: {x: delta.x * flip / creature.scale, y: delta.y / creature.scale}, amount};
}

export function grappleAt(progress: number, boat: PlacedProp, creature: PlacedProp) {
  const recovery = 1 - ease("inOut", (progress - RELEASE) / (1 - RELEASE));
  const amount = progress < GRAPPLE_REACH ? ease("inOut", progress / GRAPPLE_REACH) : recovery;
  const hold = Math.max(0, (progress - GRAPPLE_REACH) / (1 - GRAPPLE_REACH));
  const strike = Math.min(1, hold * 14);
  const direction = Math.sign(creature.x - boat.x) || 1;
  const tilt = direction * Math.sin(hold * 13) * 14 * strike * recovery;
  return {amount, tilt};
}

export function rockRider(rider: Point, boat: PlacedProp, tilt: number): Point {
  const offset = rotate({x: rider.x - boat.x, y: rider.y - boat.base}, tilt);
  return {x: boat.x + offset.x, y: boat.base + offset.y};
}

export function tentacleTip(rest: Point, grip: Grip): Point {
  return {x: lerp(rest.x, grip.point.x, grip.amount), y: lerp(rest.y, grip.point.y, grip.amount)};
}
