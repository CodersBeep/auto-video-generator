// Draft for tools/animator/src/rigs/Person.tsx: drawn inside Head's transform (head-local, facing +x), in place of
// the human head ellipse, nose and beard. rx/ry are the rig's head radii; the eye, brow, blink and talking come
// from the same face state the human head uses.
import React from "react";
import type {Palette} from "../world/palette";
import {mix} from "../world/palette";

export function ElephantHead({rx, ry, skin, p, t, talk, eye, brow}: {
  rx: number; ry: number; skin: string; p: Palette; t: number; talk: number;
  eye: {open: number; raise: number}; brow: number;
}) {
  // Elephant grey, warmed a little by the character's skin so the palette still ties it in.
  const hide = mix("#9aa1ab", skin, 0.18);
  const shade = mix(hide, p.shadow, 0.35);
  const inner = mix(hide, "#e7a6a0", 0.45);
  // The trunk sways gently, and swings a little more while speaking.
  const sway = Math.sin(t * 1.7) * 4 + talk * 6 * Math.sin(t * 9);
  const R = rx * 1.18, Ry = ry * 1.12;
  const tipX = rx * 1.05 + sway * 0.6, tipY = ry * 2.25;
  return (
    <g>
      {/* Ear: a broad fan behind the head, with a pink inner face and a slow flap. */}
      <g transform={`rotate(${Math.sin(t * 1.3) * 3} ${-rx * 0.25} ${-ry * 0.2})`}>
        <path fill={shade} d={`M${-rx * 0.15} ${-ry * 0.85} C${-rx * 1.55} ${-ry * 1.35} ${-rx * 2.0} ${ry * 0.45}
          ${-rx * 1.1} ${ry * 1.35} C${-rx * 0.65} ${ry * 1.55} ${-rx * 0.2} ${ry * 0.9} ${-rx * 0.15} ${ry * 0.2} Z`} />
        <path fill={inner} opacity={0.75} d={`M${-rx * 0.3} ${-ry * 0.55} C${-rx * 1.3} ${-ry * 0.95} ${-rx * 1.6} ${ry * 0.4}
          ${-rx * 1.0} ${ry * 1.05} C${-rx * 0.7} ${ry * 1.15} ${-rx * 0.35} ${ry * 0.7} ${-rx * 0.3} ${ry * 0.2} Z`} />
      </g>
      {/* Cranium: wider and taller than a human head, with the domed brow elephants have. */}
      <ellipse cx={-rx * 0.05} cy={-ry * 0.05} rx={R} ry={Ry} fill={hide} />
      <ellipse cx={rx * 0.35} cy={-ry * 0.72} rx={rx * 0.55} ry={ry * 0.32} fill={mix(hide, "#ffffff", 0.12)} />
      {/* Trunk: from the face down and forward, tapering to a curled tip; a few wrinkle lines. */}
      <path fill={hide} d={`M${rx * 0.55} ${ry * 0.05} C${rx * 1.25} ${ry * 0.35} ${rx * 1.05 + sway * 0.3} ${ry * 1.3}
        ${tipX} ${tipY} C${tipX + rx * 0.25} ${tipY + ry * 0.15} ${tipX + rx * 0.35} ${tipY - ry * 0.2} ${tipX + rx * 0.12} ${tipY - ry * 0.3}
        C${rx * 0.75 + sway * 0.4} ${ry * 1.35} ${rx * 0.7} ${ry * 0.75} ${rx * 0.12} ${ry * 0.6} Z`} />
      {[0.55, 0.85, 1.15, 1.45].map((k, i) => (
        <path key={i} d={`M${rx * (0.62 + k * 0.12) + sway * k * 0.18} ${ry * (0.2 + k * 0.62)}
          q${rx * 0.18} ${ry * 0.06} ${rx * 0.34} ${-ry * 0.02}`} stroke={shade} strokeWidth={1.6} fill="none" />
      ))}
      {/* One tusk (Ganesha holds the broken one), ivory, curving forward from beside the trunk. */}
      <path fill="#f3ead6" d={`M${rx * 0.5} ${ry * 0.55} C${rx * 0.85} ${ry * 0.95} ${rx * 1.25} ${ry * 0.95} ${rx * 1.35} ${ry * 0.7}
        C${rx * 1.1} ${ry * 0.8} ${rx * 0.85} ${ry * 0.7} ${rx * 0.65} ${ry * 0.42} Z`} />
      {/* Mouth: a small opening under the trunk's root, visible when speaking. */}
      {talk > 0.08 && <ellipse cx={rx * 0.32} cy={ry * 0.72} rx={rx * 0.16} ry={ry * (0.06 + talk * 0.12)} fill={p.night} />}
      {/* Eye and brow, from the shared face state. */}
      {eye.open < 0.15
        ? <path d={`M${rx * 0.28} ${-ry * 0.12} q${rx * 0.12} ${ry * 0.06} ${rx * 0.24} 0`} stroke={p.night} strokeWidth={2} fill="none" />
        : <ellipse cx={rx * 0.4} cy={-ry * 0.12} rx={2.6} ry={3 * eye.open} fill={p.night} />}
      <path d={`M${rx * 0.18} ${-ry * 0.42 - eye.raise} L${rx * 0.62} ${-ry * 0.4 - eye.raise + brow * 0.3}`}
        stroke={shade} strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}
