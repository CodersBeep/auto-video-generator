import React from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import type {SceneSpec} from "../spec/schema";

/**
 * The finishing layer over a scene's picture: a soft colour grade that ties the palette together, a vignette that
 * pulls the eye to the middle, and a faint moving grain that takes the digital flatness off. Drawn under the captions.
 */
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E")`;

type SceneTime = SceneSpec["setting"]["time"];

const GOLDEN = {tint: "linear-gradient(155deg, #ffc38e, #d695b5)", strength: 0.24};
const GRADES: Record<SceneTime, {tint: string; strength: number; desaturation?: number; shadowLift?: number}> = {
  day: {tint: "#ffe2bc", strength: 0.08},
  dawn: GOLDEN,
  dusk: GOLDEN,
  night: {tint: "#92b6eb", strength: 0.23, desaturation: 0.24, shadowLift: 0.09},
};

export function gradeForTime(time: SceneTime) {
  return GRADES[time];
}

export function Finish({time}: {time: SceneTime}) {
  const frame = useCurrentFrame();
  const grade = gradeForTime(time);
  const night = time === "night";
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      {grade.desaturation && <AbsoluteFill style={{backgroundColor: "#808080", mixBlendMode: "saturation",
        opacity: grade.desaturation}} />}
      <AbsoluteFill style={{background: grade.tint, mixBlendMode: "soft-light", opacity: grade.strength}} />
      {grade.shadowLift && <AbsoluteFill style={{backgroundColor: "#536c91", opacity: grade.shadowLift}} />}
      <AbsoluteFill style={{background: "linear-gradient(180deg, rgba(0,0,0,0.03), transparent 24%, transparent 78%, rgba(0,0,0,0.06))"}} />
      {/* Vignette. */}
      <AbsoluteFill style={{background: "radial-gradient(ellipse at center, transparent 62%, rgba(0,0,0,0.13) 100%)"}} />
      {/* Grain, drifting a few pixels a frame so it reads as film, not a pattern. */}
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundSize: "220px",
        backgroundPosition: `${(frame * 7) % 220}px ${(frame * 13) % 220}px`, opacity: night ? 0.05 : 0.03,
        mixBlendMode: night ? "overlay" : "multiply"}} />
    </AbsoluteFill>
  );
}
