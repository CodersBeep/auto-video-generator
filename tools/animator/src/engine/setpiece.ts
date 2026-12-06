import {STAGE} from "./layout";
import {ease} from "./ease";

export type SetpieceMove = "push-in" | "pan-left" | "pan-right" | "still";

/** Push-in closes from 1.0 to this scale; pans hold a constant overscan so the edges never show. */
export const PUSH_TO = 1.12;
export const PAN_SCALE = 1.08;
/** A pan travels this share of the frame width over the scene. */
export const PAN_SHARE = 0.06;

/**
 * The camera on a set piece at `t` seconds, in stage units: `scale` about the point (`ox`, `oy`) plus a
 * sideways shift `dx`. Eased in and out over the scene so the move starts and ends softly.
 */
export function setpieceMotion(move: SetpieceMove, focus: {x: number; y: number}, t: number, duration: number) {
  const p = ease("inOut", duration > 0 ? t / duration : 0);
  const ox = focus.x * STAGE.width, oy = focus.y * STAGE.height;
  switch (move) {
    case "push-in": return {scale: 1 + (PUSH_TO - 1) * p, ox, oy, dx: 0};
    case "pan-left": return {scale: PAN_SCALE, ox: STAGE.width / 2, oy: STAGE.height / 2, dx: -PAN_SHARE * STAGE.width * (p - 0.5)};
    case "pan-right": return {scale: PAN_SCALE, ox: STAGE.width / 2, oy: STAGE.height / 2, dx: PAN_SHARE * STAGE.width * (p - 0.5)};
    default: return {scale: 1, ox, oy, dx: 0};
  }
}

/** SVG transform for the set piece image. */
export function setpieceTransform(move: SetpieceMove, focus: {x: number; y: number}, t: number, duration: number): string {
  const {scale, ox, oy, dx} = setpieceMotion(move, focus, t, duration);
  return `translate(${dx.toFixed(3)} 0) translate(${ox} ${oy}) scale(${scale.toFixed(5)}) translate(${-ox} ${-oy})`;
}
