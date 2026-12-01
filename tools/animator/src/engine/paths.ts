import type {Point} from "./layout";
import {STAGE} from "./layout";

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

function catmullRom(points: Point[], p: number): Point {
  const segments = points.length - 1;
  const f = Math.min(segments - 1e-9, Math.max(0, p * segments));
  const i = Math.floor(f);
  const u = f - i;
  const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(segments, i + 2)];
  const c = (a: number, b: number, cc: number, d: number) =>
    0.5 * (2 * b + (-a + cc) * u + (2 * a - 5 * b + 4 * cc - d) * u * u + (-a + 3 * b - 3 * cc + d) * u * u * u);
  return {x: c(p0.x, p1.x, p2.x, p3.x), y: c(p0.y, p1.y, p2.y, p3.y)};
}

/**
 * Position along a path at progress p (0..1). `eased` is p after the action's easing; falls and bounces
 * use raw time so gravity looks right.
 */
export function pathPoint(kind: string, from: Point, to: Point, p: number, eased: number, height: number,
                          via: Point[]): Point {
  const lift = height * STAGE.height;
  switch (kind) {
    case "arc":
      return {x: lerp(from.x, to.x, eased), y: lerp(from.y, to.y, eased) - lift * Math.sin(Math.PI * eased)};
    case "fall":
      return {x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p * p)};
    case "drift": {
      const dx = to.x - from.x, dy = to.y - from.y;
      const length = Math.hypot(dx, dy) || 1;
      const wobble = Math.sin(eased * Math.PI * 3) * lift * 0.3 * Math.sin(Math.PI * eased);
      return {x: lerp(from.x, to.x, eased) - (dy / length) * wobble, y: lerp(from.y, to.y, eased) + (dx / length) * wobble};
    }
    case "bounce": {
      const drop = to.y - from.y;
      const bounce = Math.abs(Math.cos(p * Math.PI * 2.5)) * (1 - p) ** 1.5;
      return {x: lerp(from.x, to.x, p), y: to.y - drop * bounce};
    }
    case "curve":
      return catmullRom([from, ...via, to], eased);
    default:
      return {x: lerp(from.x, to.x, eased), y: lerp(from.y, to.y, eased)};
  }
}
