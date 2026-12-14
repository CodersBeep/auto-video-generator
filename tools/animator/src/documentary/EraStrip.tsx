import React from "react";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";

/** Seconds the lit marker takes to slide from the last chapter's year to this one's. */
export const ERA_SLIDE = 0.6;

/** Where each year sits along the strip, as fractions 0..1: by value when every year is a number, evenly otherwise. */
export function eraStops(years: readonly string[]): number[] {
  const values = years.map(year => Number.parseInt(year, 10));
  const numeric = values.every(Number.isFinite) && values.every((value, i) => i === 0 || value > values[i - 1]);
  if (!numeric) return years.map((_, i) => i / (years.length - 1));
  const [first, last] = [values[0], values[values.length - 1]];
  // Keep years at least 9% apart so close ones (1999, 2001) stay readable.
  const raw = values.map(value => (value - first) / (last - first));
  const out = [...raw];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + 0.09);
  const over = out[out.length - 1] - 1;
  return over > 0 ? out.map(x => x / (1 + over)) : out;
}

/**
 * The timeline strip along the foot of a chapter card (wave 3 D6): every year of a multi-war story on one rule, the
 * years already told filled in, the chapter's year lit in gold, and the marker sliding to it from the last chapter's.
 */
export function EraStrip({years, current, from, t, theme, width, height}: {years: readonly string[]; current: number;
  from?: number; t: number; theme: Theme; width: number; height: number}) {
  const px = scaled(height);
  const stops = eraStops(years);
  const enter = ease("out", t / 0.35);
  const slide = ease("inOut", (t - 0.15) / ERA_SLIDE);
  const start = stops[from ?? current];
  const at = start + (stops[current] - start) * slide;
  const left = width * 0.14, span = width * 0.72, y = height * 0.86;
  const gold = theme.palette.accent;
  return <div data-era-strip style={{position: "absolute", left: 0, top: 0, width, height, opacity: enter,
    pointerEvents: "none"}}>
    <div style={{position: "absolute", left, top: y, width: span, height: px(3), background: "#ffffff40",
      borderRadius: px(2)}} />
    <div style={{position: "absolute", left, top: y, width: span * at, height: px(3), background: gold,
      boxShadow: `0 0 ${px(12)}px ${gold}`, borderRadius: px(2)}} />
    {years.map((year, i) => {
      const x = left + span * stops[i];
      const lit = i === current ? ease("out", (t - 0.15 - ERA_SLIDE * 0.7) / 0.3) : 0;
      const told = stops[i] <= at + 1e-6;
      const dot = px(told ? 16 : 13) + px(10) * lit;
      return <React.Fragment key={year + i}>
        <div style={{position: "absolute", left: x - dot / 2, top: y + px(1.5) - dot / 2, width: dot, height: dot,
          borderRadius: "50%", background: told ? gold : "#16110d", border: `${px(2.5)}px solid ${told ? gold : "#ffffff80"}`,
          boxShadow: lit ? `0 0 ${px(22) * lit}px ${gold}` : undefined}} />
        <div data-era-year={i === current ? "current" : undefined} style={{position: "absolute", left: x - px(120),
          width: px(240), top: y + px(26), textAlign: "center", fontFamily: fontStack(theme, "figures"), fontWeight: 700,
          fontSize: px(36) + px(14) * lit, letterSpacing: "0.04em", color: i === current && lit > 0 ? gold : told ? "#ffffffd0" : "#ffffff70",
          textShadow: "0 2px 10px #000000cc"}}>{year}</div>
      </React.Fragment>;
    })}
  </div>;
}
