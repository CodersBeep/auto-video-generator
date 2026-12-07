import React from "react";
import type {PropShape} from "./props";
import {mix} from "./palette";
import {light, outline, shade} from "../rigs/finish";

/**
 * Treasures and heavenly bodies drawn to be the subject of an object shot: the camera frames them large and
 * centred (shot "object"), so they carry enough detail to hold half the frame. Same conventions as library.tsx:
 * (0, 0) is the middle of the base, up is -y.
 */

const prop = (height: number, description: string, Draw: PropShape["Draw"], extra: Partial<PropShape> = {}): PropShape =>
  ({height, description, parts: {}, eras: ["ancient", "medieval"], Draw, ...extra});

export const HERO_PROPS: Record<string, PropShape> = {
  "amrita-pot": prop(142, "the golden pot (kumbha) of amrita, the nectar of immortality, with a glowing mouth and a mango-leaf crown; "
    + "frame it alone with an object shot and aura for its glow", ({p, t}) => {
    const gold = p.cloth.gold, rim = shade(gold), bright = light(gold);
    const pulse = 0.85 + 0.15 * Math.sin(t * 3);
    return <g>
      {/* Light fanning out from the mouth of the pot. */}
      <g transform="translate(0 -88)" opacity={0.55 * pulse}>
        {Array.from({length: 18}, (_, i) => {
          const a = (i / 18) * 360 + t * 6;
          return <path key={i} d="M0 0 L-7 -260 L7 -260 Z" transform={`rotate(${a})`} fill="#fff1b8" opacity={i % 2 ? 0.2 : 0.38} />;
        })}
        <circle r={70} fill="#fff4c4" opacity={0.35} />
      </g>
      <ellipse cx={0} cy={1} rx={40} ry={6} fill={p.shadow} opacity={0.3} />
      {/* A kumbha: round belly, narrow neck, flared rim. */}
      <path d="M-20 0 C-58 -2 -62 -52 -30 -66 C-16 -72 -14 -80 -16 -86 L16 -86 C14 -80 16 -72 30 -66 C62 -52 58 -2 20 0 Z"
        fill={gold} {...outline(gold)} />
      <path d="M14 -2 C48 -8 54 -50 28 -65 C56 -52 60 -4 20 0 Z" fill={rim} opacity={0.55} />
      <path d="M-46 -40 C-16 -30 16 -30 46 -40 M-38 -20 C-14 -12 14 -12 38 -20" fill="none" stroke={bright} strokeWidth={3} opacity={0.85} />
      {[-26, -9, 9, 26].map(x => <circle key={x} cx={x} cy={-33 + Math.abs(x) * 0.14} r={3.4} fill={p.cloth.red} />)}
      <path d="M-26 -96 L26 -96 L22 -84 L-22 -84 Z" fill={rim} {...outline(rim)} />
      <ellipse cx={0} cy={-96} rx={26} ry={6} fill="#fff4c4" opacity={pulse} />
      <ellipse cx={0} cy={-97} rx={15} ry={3.4} fill="#ffffff" />
      {/* A coconut crowned with mango leaves, the pot's traditional lid. */}
      <ellipse cx={0} cy={-106} rx={11} ry={10} fill={p.cloth.brown} {...outline(p.cloth.brown)} />
      {[-52, -26, 0, 26, 52].map(a => <path key={a} d="M0 -100 C-7 -116 -5 -132 0 -142 C7 -132 9 -116 0 -100Z"
        transform={`rotate(${a} 0 -100)`} fill={p.cloth.green} {...outline(p.cloth.green)} />)}
    </g>;
  }, {width: 112, parts: {mouth: {x: 0, y: -96}, top: {x: 0, y: -142}}}),

  moon: prop(120, "a full moon with soft craters and a pale halo; hangs in the sky (place it at a frame point such as "
    + "{x: 0.5, y: 0.3}); frame it with an object shot", ({t}) => {
    const disc = "#f4efdc", dim = mix(disc, "#9aa0b4", 0.45);
    const glow = 0.5 + 0.08 * Math.sin(t * 1.5);
    return <g transform="translate(0 -60)">
      <circle r={118} fill="#fff6d6" opacity={0.10 * (glow + 0.5)} />
      <circle r={92} fill="#fff6d6" opacity={0.16 * (glow + 0.5)} />
      <circle r={62} fill={disc} {...outline(disc)} />
      <path d="M-30 -44 C-60 -10 -40 40 8 56 C-20 30 -26 -10 -30 -44Z" fill={dim} opacity={0.25} />
      {[[-20, -18, 11], [18, -26, 8], [26, 12, 13], [-12, 26, 7], [2, -4, 5]].map(([x, y, r]) =>
        <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={dim} opacity={0.5} />)}
    </g>;
  }, {width: 120, eras: ["ancient", "medieval", "modern", "future"]}),
};
