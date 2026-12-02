import React from "react";
import {mix} from "./palette";
import type {PropShape} from "./props";
import {tentacleTip} from "../engine/grapple";

const kraken: PropShape = {
  height: 268, parts: {tentacles: {x: 0, y: -135}, beak: {x: 0, y: -70}},
  description: "Kraken: giant floating octopus monster with tentacles that rise when you open tentacles. Place at the waterline using a frame point.",
  Draw: ({p, t, open, grip}) => {
    const rise = open("tentacles");
    const hide = mix(p.cloth.purple, p.deep, 0.25);
    const bright = mix(hide, p.cloth.rose, 0.57);
    return <g>
      <ellipse cy={-3} rx={225} ry={28} fill={p.deep} opacity={0.64} />
      {[-3, -2, -1, 1, 2, 3].map((a, i) => {
        const x = a * 67;
        const tip = -45 - rise * (105 + Math.abs(a) * 16) + Math.sin(t * 2.8 + i) * 18;
        const grasping = grip && a === (grip.point.x < 0 ? -3 : 3);
        const end = grasping ? tentacleTip({x: x + a * 12, y: tip}, grip) : {x: x + a * 12, y: tip};
        const curl = grasping ? grip.amount : 0;
        const d = `M${a * 13} -24 Q${x * 0.75} 26 ${x * (1 - curl * 0.35)} -40
          Q${end.x + x * 0.14 - a * 12 + curl * a * 13} ${end.y - 32 - curl * 26} ${end.x} ${end.y}`;
        return <path key={a} d={d} stroke={i % 2 ? bright : hide} strokeWidth={26 - Math.abs(a) * 3}
          fill="none" strokeLinecap="round" />;
      })}
      <path d="M-67 -27 Q-94 -82 -65 -153 Q-47 -205 -1 -200 Q59 -195 71 -137 Q95 -74 62 -27 Z"
        fill={hide} stroke={p.night} strokeWidth={4} />
      <path d="M-56 -115 Q-44 -180 15 -174" fill="none" stroke={bright} strokeWidth={9} opacity={0.8} />
      {[-28, 31].map(x => <g key={x}>
        <ellipse cx={x} cy={-101} rx={21} ry={14} fill={p.honey} />
        <ellipse cx={x + 2} cy={-101} rx={5} ry={10} fill={p.night} />
      </g>)}
      <path d={`M-19 -70 Q0 ${-81 + open("beak") * 9} 19 -70 Q0 ${-66 + open("beak") * 31} -19 -70 Z`} fill={p.night} />
      <path d="M-208 -8 Q-120 -24 -53 -12 M65 -10 Q139 5 218 -13" stroke={p.bone} strokeWidth={4}
        opacity={0.41} fill="none" strokeLinecap="round" />
    </g>;
  },
};

const hydra: PropShape = {
  height: 267, parts: {jaw: {x: 60, y: -213}, middle: {x: 19, y: -257}},
  description: "Three-headed hydra with swaying serpent necks. Open jaw to make all three heads snap open; place on dry ground or in shallow water.",
  Draw: ({p, t, open}) => {
    const hide = mix(p.jade, p.deep, 0.44);
    const jaw = open("jaw");
    return <g>
      <path d="M-47 -33 Q-139 -63 -197 -24 Q-225 -6 -266 -17 Q-226 19 -143 -2 L-19 -2 Z" fill={hide} />
      <ellipse cx={-12} cy={-43} rx={81} ry={47} fill={hide} />
      {[-1, 0, 1].map((side, i) => {
        const x = 15 + side * 92 + Math.sin(t * 2.3 + i * 2) * 10;
        const y = -251 + Math.abs(side) * 41;
        const colour = i === 1 ? hide : mix(hide, i ? p.clay : p.mist, 0.23);
        return <g key={side}>
          <path d={`M${side * 36} -59 C${x - 83} -107 ${x + 37} -145 ${x} ${y}`}
            stroke={colour} strokeWidth={34} fill="none" strokeLinecap="round" />
          <g transform={`translate(${x} ${y})`}>
            <path d="M-18 0 Q-22 -24 -8 -31 L-13 -45 9 -35 22 -42 26 -26 47 -14 49 -3 19 4 Z"
              fill={colour} stroke={p.deep} strokeWidth={2} />
            <path d={`M6 1 Q26 ${2 + jaw * 20} 49 ${4 + jaw * 20} L46 ${10 + jaw * 20} Q18 ${15 + jaw * 13} 6 5 Z`}
              fill={colour} stroke={p.deep} strokeWidth={2} />
            <path d="M32 -1 l2 7 5 -8" fill={p.bone} />
            <circle cx={21} cy={-15} r={4} fill={p.honey} />
          </g>
        </g>;
      })}
      <path d="M-61 -35 Q-11 -4 53 -20" stroke={p.jade} strokeWidth={8} opacity={0.7} fill="none" />
    </g>;
  },
};

export const MONSTER_PROPS: Record<string, PropShape> = {kraken, hydra};
