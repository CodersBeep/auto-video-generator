import React from "react";
import {light, outline, shade as contour} from "./finish";
import {blinkAt, breathAt} from "../engine/life";
import type {ActorState} from "../engine/timeline";
import {cloth, mix, type Palette} from "../world/palette";
import type {LookSpec} from "../spec/schema";

/**
 * Where a prop standing on a tortoise rests, in the rig's own units (feet at 0, facing right): the crown of the shell,
 * sunk a few units so the base is tucked into the dome. Kurma carries Mount Mandara here.
 */
export const TORTOISE_BACK = {x: 0, y: -116};

/** A giant divine tortoise: Kurma, Vishnu's second avatar, or any tortoise or turtle. Flat cut-out, drawn in profile. */
export function Tortoise({look, state, p, t}: {look: LookSpec; state: ActorState; p: Palette; t: number}) {
  const blink = blinkAt(state.id, t) * (1 - state.eyesClosed);
  const breath = breathAt(state.id, t);
  const stretch = state.mode === "stand" ? 1 + 0.006 * breath : 1;
  const stride = Math.sin(state.gaitPhase) * state.gaitAmount;
  const divine = !!look.aura || look.headwear === "crown" || /vishnu|kurma/i.test(`${look.role ?? ""} ${look.name ?? ""}`);
  return <g transform={`translate(${state.x} ${state.y}) rotate(${state.tilt}) scale(${state.facing * state.scale} ${state.scale * stretch})`}>
    <Shell p={p} t={t} stride={stride} blink={blink} divine={divine} />
  </g>;
}

const hex = (cx: number, cy: number, rx: number, ry: number) => {
  const pts = [[1, 0], [0.5, 0.87], [-0.5, 0.87], [-1, 0], [-0.5, -0.87], [0.5, -0.87]];
  return "M" + pts.map(([x, y]) => `${(cx + x * rx).toFixed(1)} ${(cy + y * ry).toFixed(1)}`).join(" L") + "Z";
};

function Shell({p, t, stride, blink, divine}: {p: Palette; t: number; stride: number; blink: number; divine: boolean}) {
  const skin = mix(p.jade, p.stone, 0.18);
  const olive = mix(p.cloth.olive, p.deep, 0.15);
  const shellMain = mix(olive, p.jade, 0.35);
  const shellDark = mix(shellMain, p.night, 0.38);
  const plate = mix(shellMain, p.bone, 0.2);
  const gold = cloth(p, "gold");
  const rim = mix(p.stone, p.honey, 0.35);
  const bob = Math.sin(t * 0.9) * 3.5;
  const nod = Math.sin(t * 0.9 - 0.6) * 1.8;
  // The slow idle sway of the paddles, plus the walking stroke.
  const flipper = (x: number, phase: number, near: boolean, front: boolean) => {
    const fill = near ? skin : mix(skin, p.night, 0.3);
    const sweep = Math.sin(t * 1.3 + phase) * 4 + stride * 14 * (front ? 1 : -1);
    const tip = x + (front ? 28 : -22) + sweep;
    return <g key={`${x}-${near}`} fill={fill} {...outline(fill)}>
      <path d={`M${x - 15} -34 Q${x - 18} -12 ${tip - 14} ${-6 + Math.abs(sweep) * 0.1}
        Q${tip + 2} 5 ${tip + 20} -4 Q${tip + 22} -14 ${x + 12} -32 Z`} />
      {near && <path d={`M${tip - 6} -5 l5 5 M${tip + 5} -6 l5 5`} stroke={contour(fill)} strokeWidth={2} fill="none" />}
    </g>;
  };
  const headX = 118 + stride * 3;
  const headY = -66 + bob * 0.5;
  const dome = "M-112 -30 C-112 -108 -56 -128 0 -128 C58 -128 112 -104 112 -30 Z";
  const clip = "kurma-shell-clip";
  return <g>
    {divine && <g data-detail="glow" opacity={0.5 + 0.1 * Math.sin(t * 1.4)}>
      <ellipse cx={0} cy={-70} rx={175} ry={120} fill={mix(gold, "#ffffff", 0.2)} opacity={0.2} />
      <ellipse cx={0} cy={-70} rx={140} ry={95} fill={mix(gold, "#ffffff", 0.3)} opacity={0.2} />
    </g>}
    <ellipse cx={0} cy={2} rx={128} ry={9} fill={p.shadow} opacity={0.25} />
    {/* Far flippers and tail. */}
    {flipper(-70, 2.6, false, false)}
    {flipper(66, 3.8, false, true)}
    <path d="M-108 -42 Q-136 -40 -144 -26 Q-124 -28 -106 -30 Z" fill={skin} {...outline(skin)} />
    {/* Neck and head. */}
    <g transform={`rotate(${nod * 0.5} 100 -50)`}>
      <path d={`M96 -62 Q112 ${-78 + bob * 0.4} ${headX + 6} ${headY - 16} L${headX + 32} ${headY - 8}
        Q${headX + 46} ${headY + 3} ${headX + 34} ${headY + 14} L${headX + 4} ${headY + 20} Q112 -28 94 -34 Z`}
        fill={skin} {...outline(skin)} />
      <path d={`M${headX + 15} ${headY + 7} Q${headX + 26} ${headY + 12} ${headX + 37} ${headY + 7}`}
        stroke={contour(skin)} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <path d={`M${headX + 2} ${headY - 8} Q${headX + 14} ${headY - 16} ${headX + 27} ${headY - 9}`}
        stroke={light(skin)} strokeWidth={3} fill="none" strokeLinecap="round" />
      {/* A calm, half-lidded eye. */}
      <ellipse cx={headX + 18} cy={headY - 3} rx={5.2} ry={Math.max(0.5, 4.8 * blink)} fill="#fff5dd" />
      <ellipse cx={headX + 19.2} cy={headY - 2.4} rx={2.7} ry={Math.max(0.4, 2.7 * blink)} fill="#30232f" />
      <path d={`M${headX + 11} ${headY - 7.5} Q${headX + 18} ${headY - 10.5} ${headX + 26} ${headY - 6}`}
        stroke={contour(skin)} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <ellipse cx={headX + 36} cy={headY - 1} rx={1.3} ry={1.7} fill="#30232f" opacity={0.7} />
      {divine && <>
        <path d={`M${headX + 3} ${headY - 13} l4 -15 5 8 5 -12 4 11 5 -8 3 16 Z`} fill={gold} {...outline(gold)} />
        <circle cx={headX + 14} cy={headY - 23} r={1.8} fill={p.cloth.red} />
        <path d={`M${headX + 24} ${headY - 8} v7`} stroke={gold} strokeWidth={2.4} strokeLinecap="round" />
      </>}
    </g>
    {/* Shell: dome, underside rim, plates. */}
    <path d="M-108 -30 Q0 -14 108 -30 L104 -16 Q0 -2 -104 -16 Z" fill={rim} {...outline(rim)} />
    <path d={dome} fill={shellMain} {...outline(shellMain, 3)} />
    <clipPath id={clip}><path d={dome} /></clipPath>
    <g clipPath={`url(#${clip})`}>
      <path d="M-112 -30 C-112 -108 -56 -128 0 -128 C58 -128 112 -104 112 -30 L112 -60 C60 -100 -60 -100 -112 -60Z" fill={light(shellMain)} opacity={0.18} />
      <path d="M-112 -30 L112 -30 L112 -52 Q0 -42 -112 -52 Z" fill={shellDark} opacity={0.55} />
      {[[0, -104, 30, 20], [-42, -92, 28, 22], [42, -92, 28, 22], [-76, -66, 24, 22], [76, -66, 24, 22],
        [-26, -64, 30, 24], [30, -64, 30, 24], [0, -42, 30, 18], [-58, -42, 24, 16], [58, -42, 24, 16]].map(([x, y, rx, ry], i) =>
        <path key={i} d={hex(x, y, rx, ry)} fill={i % 3 === 0 ? plate : mix(shellMain, plate, 0.45)}
          stroke={shellDark} strokeWidth={3.2} strokeLinejoin="round" />)}
      {divine && [[0, -104], [-26, -64], [30, -64], [0, -42]].map(([x, y], i) =>
        <circle key={i} cx={x} cy={y} r={4.2} fill={gold} opacity={0.9} />)}
    </g>
    {divine && <path d="M-108 -30 Q0 -14 108 -30" stroke={gold} strokeWidth={3} fill="none" />}
    <path d={dome} fill="none" stroke={contour(shellDark)} strokeWidth={3} strokeLinejoin="round" />
    {/* Near flippers. */}
    {flipper(-44, 0.4, true, false)}
    {flipper(86, 1.6, true, true)}
  </g>;
}
