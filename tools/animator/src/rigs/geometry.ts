import type {Point} from "./body";

/** Shared point helpers for the profile and front human rigs. */
export const lerpPoint = (a: Point, b: Point, p: number): Point => ({x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p});
export const segment = (a: Point, b: Point) => `M${a.x} ${a.y} L${b.x} ${b.y}`;
export const polyline = (a: Point, b: Point, c: Point) => `M${a.x} ${a.y} L${b.x} ${b.y} L${c.x} ${c.y}`;
