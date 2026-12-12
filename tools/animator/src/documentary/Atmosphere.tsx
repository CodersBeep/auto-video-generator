import React, {useId} from "react";
import {AbsoluteFill, random} from "remotion";
import type {AtmosphereKind} from "../spec/schema";

const wrap = (value: number, size: number) => ((value % size) + size) % size;
const DEFAULT_DUST_STRENGTH = 0.24;
const DUST = Array.from({length: 44}, (_, i) => ({
  x: 18 + random(`dust-x-${i}`) * 96,
  y: random(`dust-y-${i}`) * 56,
  size: 0.09 + random(`dust-r-${i}`) * 0.16,
  drift: 0.6 + random(`dust-v-${i}`) * 1.3,
  phase: random(`dust-p-${i}`) * 2 * Math.PI,
}));
const RAIN = Array.from({length: 112}, (_, i) => ({
  x: random(`rain-x-${i}`) * 112,
  y: random(`rain-y-${i}`) * 69,
  fall: 31 + random(`rain-v-${i}`) * 17,
  size: 1.1 + random(`rain-r-${i}`) * 1.8,
}));

function Heat({t}: {t: number}) {
  const id = `documentary-heat-${useId().replace(/[^\w-]/g, "")}`;
  return <AbsoluteFill data-atmosphere="heat" aria-hidden style={{pointerEvents: "none"}}>
    <svg width="0" height="0" style={{position: "absolute"}}><defs>
      <filter id={id} colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".009 .027" numOctaves={2} seed={17} />
        <feOffset dx={18 * Math.sin(t * 1.5)} dy={12 * Math.cos(t * 1.8)} result="drift" />
        <feDisplacementMap in="SourceGraphic" in2="drift" scale={23} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs></svg>
    <AbsoluteFill style={{top: "51%", height: "49%", backdropFilter: `url(#${id})`,
      maskImage: "radial-gradient(ellipse at 50% 52%, black 18%, #000d 45%, transparent 75%)"}} />
  </AbsoluteFill>;
}

/** Procedural layers are composited with the picture before its titles and credit. */
export function AtmosphereLayer({kind, t}: {kind?: AtmosphereKind; t: number}) {
  if (kind === "heat") return <Heat t={t} />;
  return <AbsoluteFill data-atmosphere={kind ?? "dust"} aria-hidden style={{pointerEvents: "none", overflow: "hidden"}}>
    {kind === "haze" && <AbsoluteFill style={{
      background: "radial-gradient(ellipse at 48% 56%, #f2dcc9 5%, #e7cfb89e 39%, transparent 68%)",
      transform: `translate(${14 * Math.sin(t * 0.20)}%, ${12 + 2 * Math.cos(t * 0.33)}%) scale(1.45, .56)`, opacity: 0.35,
    }} />}
    {kind === "clouds" && <AbsoluteFill style={{
      background: "radial-gradient(ellipse 29% 23% at 24% 65%, #211c22 12%, #211c2299 49%, transparent 100%), "
        + "radial-gradient(ellipse 28% 30% at 77% 82%, #211c22 13%, #211c2288 52%, transparent 100%)",
      transform: `translateX(${23 * Math.sin(t * 0.24 - 0.6)}%) scaleX(1.22)`, mixBlendMode: "multiply", opacity: 0.43,
    }} />}
    {(kind === "dust" || kind === undefined) && <svg width="100%" height="100%" viewBox="0 0 100 56.25" preserveAspectRatio="none"
      style={{opacity: kind ? 1 : DEFAULT_DUST_STRENGTH,
        maskImage: "radial-gradient(ellipse at 35% 34%, black 18%, #000b 48%, transparent 82%)"}}>
      {DUST.map(({x, y, size, drift, phase}, i) =>
        <circle key={i} cx={wrap(x + t * drift, 108) - 4}
          cy={wrap(y - t * drift * 0.55 + 0.35 * Math.sin(t + phase), 60) - 2} r={size}
          fill="#fff0c6" stroke="#735139" strokeWidth={0.035}
          opacity={0.33 + 0.29 * (0.5 + 0.5 * Math.sin(t * 1.4 + phase))} />)}
    </svg>}
    {kind === "rain" && <svg width="100%" height="100%" viewBox="0 0 100 56.25" preserveAspectRatio="none">
      {RAIN.map(({x, y, fall, size}, i) => {
        const left = wrap(x - t * fall * 0.19, 112) - 6;
        const top = wrap(y + t * fall, 69) - 6;
        return <path key={i} d={`M${left} ${top}l${-size * 0.19} ${size}`}
          stroke="#d5e4f3" strokeWidth={0.085} strokeLinecap="round" opacity={0.19 + (fall - 31) / 100} />;
      })}
    </svg>}
  </AbsoluteFill>;
}
