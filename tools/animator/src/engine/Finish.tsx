import React from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import type {Palette} from "../world/palette";

/**
 * The finishing layer over a scene's picture: a soft colour grade that ties the palette together, a vignette that
 * pulls the eye to the middle, and a faint moving grain that takes the digital flatness off. Drawn under the captions.
 */
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E")`;

export function Finish({p, time}: {p: Palette; time: string}) {
  const frame = useCurrentFrame();
  const night = time === "night";
  const warm = time === "dusk" || time === "dawn";
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      {/* Grade: warm light at the edges of the day, cool deep tone at night. */}
      <AbsoluteFill style={{backgroundColor: night ? p.deep : p.honey, mixBlendMode: "soft-light",
        opacity: night ? 0.16 : warm ? 0.12 : 0.07}} />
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
