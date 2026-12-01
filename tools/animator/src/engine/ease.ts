export type Ease = "linear" | "in" | "out" | "inOut";

export function ease(kind: Ease, p: number): number {
  const x = Math.min(1, Math.max(0, p));
  switch (kind) {
    case "linear": return x;
    case "in": return x * x * x;
    case "out": return 1 - (1 - x) ** 3;
    case "inOut": return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  }
}

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
