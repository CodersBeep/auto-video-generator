import React, {useId} from "react";
import {AbsoluteFill, random} from "remotion";
import type {AtmosphereKind} from "../spec/schema";

const wrap = (value: number, size: number) => ((value % size) + size) % size;
const DUST = Array.from({length: 36}, (_, i) => ({
  x: 18 + random(`dust-x-${i}`) * 96,
  y: random(`dust-y-${i}`) * 56,
  size: 0.08 + random(`dust-r-${i}`) * 0.13,
  drift: 0.6 + random(`dust-v-${i}`) * 1.3,
  phase: random(`dust-p-${i}`) * 2 * Math.PI,
}));
const RAIN = Array.from({length: 86}, (_, i) => ({
  x: random(`rain-x-${i}`) * 112,
  y: random(`rain-y-${i}`) * 69,
  fall: 31 + random(`rain-v-${i}`) * 17,
  size: 0.8 + random(`rain-r-${i}`) * 1.9,
}));

function Heat({t}: {t: number}) {
  const id = `documentary-heat-${useId().replace(/[^\w-]/g, "")}`;
  return <AbsoluteFill data-atmosphere="heat" aria-hidden style={{pointerEvents: "none"}}>
    <svg width="0" height="0" style={{position: "absolute"}}><defs>
      <filter id={id} colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".014 .052" numOctaves={2} seed={17} />
        <feOffset dx={8 * Math.sin(t * 1.7)} dy={5 * Math.cos(t * 2)} result="drift" />
        <feDisplacementMap in="SourceGraphic" in2="drift" scale={6} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs></svg>
    <AbsoluteFill style={{inset: "56% 0 0", height: "44%", backdropFilter: `url(#${id})`,
      maskImage: "linear-gradient(transparent 5%, black 64%, transparent 100%)", opacity: 0.45}} />
  </AbsoluteFill>;
}

/** Procedural layers are composited with the picture before its titles and credit. */
export function AtmosphereLayer({kind, t}: {kind: AtmosphereKind; t: number}) {
  if (kind === "heat") return <Heat t={t} />;
  return <AbsoluteFill data-atmosphere={kind} aria-hidden style={{pointerEvents: "none", overflow: "hidden"}}>
    {kind === "haze" && <AbsoluteFill style={{
      background: "radial-gradient(ellipse at 48% 61%, #f2dcc9 1%, #e7cfb880 34%, transparent 67%)",
      transform: `translate(${12 * Math.sin(t * 0.20)}%, ${2 * Math.cos(t * 0.33)}%) scale(1.3, .62)`, opacity: 0.15,
    }} />}
    {kind === "clouds" && <AbsoluteFill style={{
      background: "radial-gradient(ellipse at 29% 67%, #241e22 4%, transparent 34%), radial-gradient(ellipse at 75% 82%, #241e22 4%, transparent 38%)",
      transform: `translateX(${21 * Math.sin(t * 0.24 - 0.6)}%) scaleX(1.22)`, mixBlendMode: "multiply", opacity: 0.19,
    }} />}
    {kind === "dust" && <svg width="100%" height="100%" viewBox="0 0 100 56.25" preserveAspectRatio="none"
      style={{maskImage: "radial-gradient(ellipse at 34% 35%, black 1%, #0009 36%, transparent 78%)"}}>
      {DUST.map(({x, y, size, drift, phase}, i) =>
        <circle key={i} cx={wrap(x + t * drift, 108) - 4}
          cy={wrap(y - t * drift * 0.55 + 0.35 * Math.sin(t + phase), 60) - 2} r={size}
          fill="#ffe1a1" opacity={0.12 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.4 + phase))} />)}
    </svg>}
    {kind === "rain" && <svg width="100%" height="100%" viewBox="0 0 100 56.25" preserveAspectRatio="none">
      {RAIN.map(({x, y, fall, size}, i) => {
        const left = wrap(x - t * fall * 0.19, 112) - 6;
        const top = wrap(y + t * fall, 69) - 6;
        return <path key={i} d={`M${left} ${top}l${-size * 0.19} ${size}`}
          stroke="#c9d9ed" strokeWidth={0.055} opacity={0.10 + (fall - 31) / 170} />;
      })}
    </svg>}
  </AbsoluteFill>;
}
