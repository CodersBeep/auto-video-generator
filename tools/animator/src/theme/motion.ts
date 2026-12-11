/** Shared entrance and exit curves, so every themed component moves the same way. */
import {ease} from "../engine/ease";
import type {Theme} from "./themes";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * How far in (0..1) and how far out (0..1) an element is at `t` seconds of its `duration`, with the opacity that
 * follows. `delay` holds the entrance back (a second line after the first).
 */
export function presence(theme: Theme, t: number, duration: number, delay = 0) {
  const entered = ease("out", clamp01((t - delay) / theme.motion.enter));
  const left = ease("inOut", clamp01((t - (duration - theme.motion.exit)) / theme.motion.exit));
  return {entered, left, opacity: entered * (1 - left)};
}

/** The part of `text` typed by `t` seconds at the theme's rate, starting at `from`. */
export function typed(theme: Theme, text: string, t: number, from = 0): string {
  const shown = Math.floor(Math.max(0, t - from) * theme.motion.type_rate);
  return [...text].slice(0, shown).join("");
}

/** Seconds typing `text` takes at the theme's rate. */
export const typingTime = (theme: Theme, text: string) => [...text].length / theme.motion.type_rate;

/** Count-up progress 0..1 over the theme's count time: fast at first, settling on the final figure. */
export function counted(theme: Theme, t: number, from = 0): number {
  return ease("out", clamp01((t - from) / theme.motion.count));
}
