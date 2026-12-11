import React from "react";
import {STAGE} from "../engine/layout";

/**
 * The inset layer: a circle or an ornamental pointed arch cut into the picture, with a second picture inside it.
 * The reference shows a treasury through a round window and a portrait medallion over a star diagram. The inside is
 * either a second set (drawn by the caller, scaled to fit the opening) or a character's head and shoulders (the
 * caller's own drawing of that actor, moved so the head sits in the middle). The ring is gold, with beads.
 */

export type InsetSpec = {
  shape: "circle" | "arch";
  at: {x: number; y: number};
  /** Radius, as a share of the frame height. */
  size: number;
  ring?: string;
  /** How much closer than head and shoulders an actor portrait is drawn. */
  zoom?: number;
};

export const INSET_GOLD = "#e8b84a";

/** Opening geometry in stage pixels: the centre, the radius and the clip path of the shape. */
export function insetGeometry(spec: InsetSpec) {
  const cx = spec.at.x * STAGE.width, cy = spec.at.y * STAGE.height, r = spec.size * STAGE.height;
  if (spec.shape === "circle") {
    return {cx, cy, r, path: (grow = 0) => `M${cx - r - grow} ${cy} a${r + grow} ${r + grow} 0 1 0 ${2 * (r + grow)} 0 a${r + grow} ${r + grow} 0 1 0 ${-2 * (r + grow)} 0 Z`};
  }
  // A pointed arch: straight sides up to the spring line, then two arcs meeting at the apex.
  const w = r * 0.8, top = cy - r * 1.05, bottom = cy + r, spring = cy - r * 0.15;
  return {cx, cy, r, path: (grow = 0) => {
    const ww = w + grow, a = top - grow, b = bottom + grow;
    const rad = (ww * ww + (spring - a) ** 2) / (2 * ww);
    return `M${cx - ww} ${b} L${cx - ww} ${spring} A${rad} ${rad} 0 0 1 ${cx} ${a} A${rad} ${rad} 0 0 1 ${cx + ww} ${spring} L${cx + ww} ${b} Z`;
  }};
}

/** A frame, the window and its ring, with the content clipped inside. `reveal` runs 0..1 as the window opens. */
export function Inset({spec, uid, reveal, children}: {spec: InsetSpec; uid: string; reveal: number; children: React.ReactNode}) {
  const g = insetGeometry(spec), gold = spec.ring ?? INSET_GOLD;
  const open = Math.max(0, Math.min(1, reveal)), s = 0.88 + 0.12 * open;
  const beads = Array.from({length: spec.shape === "circle" ? 24 : 0}, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return {x: g.cx + Math.cos(a) * (g.r + 9), y: g.cy + Math.sin(a) * (g.r + 9)};
  });
  return <g opacity={open} pointerEvents="none" transform={`translate(${g.cx} ${g.cy}) scale(${s}) translate(${-g.cx} ${-g.cy})`}>
    <defs>
      <clipPath id={`${uid}-clip`}><path d={g.path()} /></clipPath>
      <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" /></filter>
    </defs>
    <path d={g.path(8)} fill="#000000" opacity={0.45} filter={`url(#${uid}-soft)`} />
    <g clipPath={`url(#${uid}-clip)`}>
      <rect x={g.cx - g.r * 1.2} y={g.cy - g.r * 1.3} width={g.r * 2.4} height={g.r * 2.6} fill="#0a0716" />
      {children}
      <path d={g.path()} fill="none" stroke="#000000" strokeWidth={26} opacity={0.35} />
    </g>
    <path d={g.path(0)} fill="none" stroke={gold} strokeWidth={7} strokeLinejoin="round" />
    <path d={g.path(9)} fill="none" stroke={gold} strokeWidth={2} opacity={0.85} />
    <path d={g.path(-8)} fill="none" stroke="#7a5018" strokeWidth={2} opacity={0.9} />
    {beads.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={2.6} fill={gold} opacity={0.9} />)}
    {spec.shape === "arch" && <path d={`M${g.cx - 11} ${g.cy - g.r * 1.05 - 10} L${g.cx} ${g.cy - g.r * 1.05 - 34} L${g.cx + 11} ${g.cy - g.r * 1.05 - 10} Z`} fill={gold} />}
  </g>;
}

/** Content transform that scales a full-frame picture so it fills the opening, centred on the middle of the frame. */
export function setTransform(spec: InsetSpec): string {
  const g = insetGeometry(spec);
  const k = Math.max(0.42, Math.min(1.5, (g.r * 2) / 560));
  return `translate(${g.cx} ${g.cy}) scale(${k}) translate(${-STAGE.width / 2} ${-STAGE.height / 2})`;
}

/** Content transform that puts a head with the given bounds in the middle of the opening, at a bust-portrait scale. */
export function portraitTransform(spec: InsetSpec, head: {left: number; right: number; top: number; bottom: number}): string {
  const g = insetGeometry(spec);
  const zoom = spec.zoom ?? 1;
  const k = (g.r * 2 * 0.62 * zoom) / Math.max(1, head.bottom - head.top);
  const hx = (head.left + head.right) / 2, hy = (head.top + head.bottom) / 2;
  return `translate(${g.cx} ${g.cy + g.r * 0.05 * zoom}) scale(${k}) translate(${-hx} ${-hy})`;
}
