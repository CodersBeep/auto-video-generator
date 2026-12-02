/**
 * "in", "out" and "inOut" are the plain cubics. The rest are named by what the motion is doing, as motion designers
 * choose them: "entrance" (fast in, soft landing), "settle" (deep ease-out, no bounce), "travel" (a balanced S-curve for
 * camera and objects moving state to state), "walk" (a quick ramp and a long soft stop), "exit" (slow start, fast end),
 * and "cut" (a step: the camera jumps at the key instead of drifting).
 */
export type Ease = "linear" | "in" | "out" | "inOut" | "entrance" | "settle" | "travel" | "walk" | "exit" | "cut";

/** CSS-style cubic-bezier(x1, y1, x2, y2), solved for y at a given x by bisection. */
function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const at = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid, x1, x2) < x) lo = mid; else hi = mid;
    }
    return at((lo + hi) / 2, y1, y2);
  };
}

const CURVES: Partial<Record<Ease, (x: number) => number>> = {
  entrance: bezier(0.2, 0.75, 0.34, 0.94),
  settle: bezier(0.0, 0.65, 0.51, 0.99),
  travel: bezier(0.65, 0.0, 0.35, 1.0),
  walk: bezier(0.3, 0.0, 0.15, 1.0),
  exit: bezier(0.6, 0.0, 0.9, 0.5),
};

export function ease(kind: Ease, p: number): number {
  const x = Math.min(1, Math.max(0, p));
  const curve = CURVES[kind];
  if (curve) return curve(x);
  switch (kind) {
    case "cut": return x >= 1 ? 1 : 0;
    case "linear": return x;
    case "in": return x * x * x;
    case "out": return 1 - (1 - x) ** 3;
    case "inOut": return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
    default: return x;
  }
}

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
