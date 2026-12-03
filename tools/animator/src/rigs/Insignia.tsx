import React from "react";
import type {LookSpec} from "../spec/schema";
import type {Palette} from "../world/palette";
import {outline} from "./finish";

export function Insignia({marks, p, back}: {marks: LookSpec["insignia"]; p: Palette; back?: boolean}) {
  const gold = p.cloth.gold, hide = p.cloth.orange, dark = p.cloth.brown;
  if (back) return <g>
    {marks.includes("quiver") && <g data-detail="quiver" transform="translate(-23 8) rotate(-24)">
      <path d="M-7 -22 V-56 M0 -21 V-64 M7 -24 V-51" stroke={dark} strokeWidth={2.5} />
      <path d="M-11 -50 l4 4 4 -4 v-8 l-4 4 -4 -4Z M-4 -59 l4 4 4 -4 v-8 l-4 4 -4 -4Z M4 -48 l3 4 4 -4 v-7 l-4 4 -3 -4Z" fill={p.cloth.red} />
      <path d="M-12 -27 H12 L9 45 Q0 50 -8 45Z" fill={dark} {...outline(dark)} />
      <path d="M-12 -26 H12 M-10 9 H10" stroke={gold} strokeWidth={4} />
    </g>}
    {marks.includes("lion-skin") && <g data-detail="lion-skin">
      <path d="M3 -11 Q-32 -23 -44 1 L-59 74 -47 66 -45 96 -32 79 -21 92 -16 54 7 12Z" fill={hide} {...outline(hide)} />
      <path d="M-38 -13 Q-6 -20 2 2 L-3 23 -18 26 -31 16Z" fill={dark} {...outline(dark)} />
      <path d="M-25 -6 Q-7 -11 -2 0 L3 10 -9 19 -24 12Z" fill={p.cloth.honey} />
      <circle cx={-11} cy={1} r={2} fill={p.ink} />
    </g>}
  </g>;
  return <g>
    {marks.includes("tiger-skin") && <g data-detail="tiger-skin" transform="translate(0 60)">
      <path d="M-23 -5 Q-4 4 23 -4 L16 23 6 39 -4 26 -15 33Z" fill={hide} {...outline(hide)} />
      <path d="M-20 4 L-4 9 -18 12Z M20 2 L5 12 17 10Z M-14 20 L2 20 -10 25Z M13 27 L1 29 8 34Z" fill={p.night} />
    </g>}
    {marks.includes("megingjord") && <g data-detail="megingjord" transform="translate(0 60)">
      <path d="M-25 0 Q0 7 24 0" fill="none" stroke={dark} strokeWidth={13} />
      <rect x={7} y={-4} width={16} height={15} rx={3} fill={gold} {...outline(gold)} />
      <path d="M12 0 L19 7 M19 0 L12 7" stroke={dark} strokeWidth={2} />
    </g>}
    {marks.includes("rudraksha") && <g data-detail="rudraksha">
      {Array.from({length: 9}, (_, i) => <circle key={i} cx={-10 + i * 3.8} cy={9 + Math.sin(i * Math.PI / 8) * 24}
        r={3.3} fill={dark} stroke={p.cloth.bronze} />)}
    </g>}
    {marks.includes("skull-garland") && <g data-detail="skull-garland">
      {Array.from({length: 5}, (_, i) => <g key={i} transform={`translate(${-12 + i * 8} ${11 + Math.sin(i * Math.PI / 4) * 27})`}>
        <path d="M-4 2 A5 5 0 1 1 4 2 L2 6 H-2Z" fill={p.bone} {...outline(p.bone)} />
        <path d="M-3 0h2 m2 0h2" stroke={p.ink} strokeWidth={2} />
      </g>)}
    </g>}
    {marks.includes("brisingamen") && <g data-detail="brisingamen">
      <path d="M-13 5 Q1 35 23 9" fill="none" stroke={gold} strokeWidth={4} />
      <path d="M2 21 L8 17 15 23 10 33Z" fill={gold} {...outline(gold)} />
      <circle cx={9} cy={24} r={3} fill={p.cloth.red} />
    </g>}
    {marks.includes("loki-brooch") && <path data-detail="loki-brooch" d="M8 5 Q26 -4 20 11 Q10 21 11 11 Q12 6 17 8"
      fill="none" stroke={gold} strokeWidth={3} strokeLinecap="round" />}
  </g>;
}
