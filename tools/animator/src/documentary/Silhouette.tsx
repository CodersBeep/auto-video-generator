import React from "react";
import {ease} from "../engine/ease";
import type {Theme} from "../theme/themes";
import type {SilhouettePose} from "./silhouette-poses";

/** The silhouette's warm paper ground, centre to edge, and the deep brown it is drawn in (wave 3 D4). */
export const SILHOUETTE_PAPER = ["#f4e6c8", "#dcc297", "#9b7650"] as const;
export const SILHOUETTE_INK = "#24170f";

/** Seconds a silhouette takes to come up out of the dark. */
export const SILHOUETTE_RISE = 0.7;

// Head-and-shoulders shapes in a 200 × 200 box, the medallion's centre at (100, 100).
const SHOULDERS = "M24 206 C26 158 58 136 100 133 C142 136 174 158 176 206 Z";
const NECK = "M86 100 L114 100 L117 138 L83 138 Z";
const HEAD = "M100 40 C121 40 133 57 133 79 C133 104 118 120 100 120 C82 120 67 104 67 79 C67 57 79 40 100 40 Z";
const PROFILE_HEAD = "M94 40 C118 39 133 55 134 74 C135 80 141 88 143 93 C144 96 140 97 137 97 C138 101 136 104 " +
  "134 105 C135 110 133 114 128 115 C122 118 112 121 104 119 L106 136 L80 136 L82 112 C72 104 66 92 66 78 " +
  "C66 55 76 41 94 40 Z";
const PROFILE_SHOULDERS = "M30 206 C30 160 58 138 98 134 C134 136 166 156 170 206 Z";
/** The loose end of a head wrap, falling behind the shoulder. */
const WRAP_TAIL = "M70 92 C58 104 54 122 58 142 C64 138 70 128 74 112 Z";

/**
 * A person with no picture, drawn as a black head and shoulders lit from behind: a soft glow of the theme's accent
 * round the edge, a lighter haze behind the head, inside a gold ring. It rises out of the dark over SILHOUETTE_RISE
 * seconds from `t` = 0. `masked` covers the face but for an eye slit; `unknown` sets a question mark over the face.
 */
export function Silhouette({pose = "front", unknown = false, size, t, theme, id}: {pose?: SilhouettePose;
  unknown?: boolean; size: number; t: number; theme: Theme; id: string}) {
  const {palette: c} = theme;
  const rise = ease("out", t / SILHOUETTE_RISE);
  if (rise <= 0.001) return null;
  const rim = ease("inOut", (t - SILHOUETTE_RISE * 0.4) / SILHOUETTE_RISE);
  const ask = ease("out", (t - SILHOUETTE_RISE) / 0.4);
  const profile = pose === "profile";
  const head = profile ? PROFILE_HEAD : HEAD;
  const shoulders = profile ? PROFILE_SHOULDERS : SHOULDERS;
  const figure = <>
    <path d={shoulders} />
    {!profile && <path d={NECK} />}
    <path d={head} />
    {pose === "masked" && <path d={WRAP_TAIL} />}
  </>;
  return <svg width={size} height={size} viewBox="0 0 200 200" style={{display: "block", overflow: "visible",
    opacity: rise, transform: `scale(${0.94 + 0.06 * rise})`}} data-silhouette={pose}>
    <defs>
      {/* Wave 3 D4: a lit, warm paper ground instead of the navy dark, so the card reads as designed, not missing. */}
      <radialGradient id={`${id}-haze`} cx="50%" cy="38%" r="66%">
        <stop offset="0%" stopColor={SILHOUETTE_PAPER[0]} />
        <stop offset="55%" stopColor={SILHOUETTE_PAPER[1]} />
        <stop offset="100%" stopColor={SILHOUETTE_PAPER[2]} />
      </radialGradient>
      <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" />
        <feColorMatrix type="matrix" values="0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 0 0.1  0 0 0 0.55 0" />
      </filter>
      <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="3.2" />
      </filter>
      <clipPath id={`${id}-clip`}><circle cx="100" cy="100" r="96" /></clipPath>
    </defs>
    <g clipPath={`url(#${id}-clip)`}>
      <rect x="0" y="0" width="200" height="200" fill={`url(#${id}-haze)`} />
      <rect x="0" y="0" width="200" height="200" filter={`url(#${id}-grain)`} opacity={0.45} data-silhouette-paper />
      <g fill={c.accent} filter={`url(#${id}-glow)`} opacity={0.6 * rim} transform="translate(0 -2.5)">{figure}</g>
      <g fill={SILHOUETTE_INK}>{figure}</g>
      {pose === "masked" && <>
        <rect x="78" y="70" width="44" height="11" rx="5.5" fill="#1c1b1f" />
        <circle cx="90" cy="75.5" r="2.4" fill={c.ink} opacity={0.75} />
        <circle cx="110" cy="75.5" r="2.4" fill={c.ink} opacity={0.75} />
      </>}
      {unknown && <text x={profile ? 98 : 100} y="96" textAnchor="middle" fontSize="54" fontWeight={700}
        fontFamily="Georgia, serif" fill={c.accent} opacity={0.9 * ask}>?</text>}
    </g>
    <circle cx="100" cy="100" r="97" fill="none" stroke={c.accent} strokeWidth="4.5" />
    <circle cx="100" cy="100" r="92.5" fill="none" stroke={c.accent} strokeOpacity={0.45} strokeWidth="1" />
  </svg>;
}
