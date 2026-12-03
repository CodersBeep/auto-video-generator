import React from "react";
import type {PropShape} from "./props";

export const CelestialChariot: PropShape = {
  height: 250,
  width: 264,
  carriesRiders: true,
  coversRiders: true,
  description: "Golden flying chariot (vimana or ratha) with a domed canopy, a spoked wheel and a deck for riders. Add aura for luminous rings.",
  parts: {top: {x: 52, y: -64}, deck: {x: 52, y: -64}, seat: {x: -42, y: -94}, rail: {x: 98, y: -77}},
  DrawBack: () => (
    <g>
      <path d="M-83 -65 V-211 M84 -65 V-211" stroke="#a66335" strokeWidth={8} />
      <path d="M-80 -76 V-207 M87 -76 V-207" stroke="#f3c86f" strokeWidth={3} />
      <path d="M5 -250 L-3 -230 H13 Z" fill="#ffe2a0" />
      <path d="M-116 -210 Q-77 -248 5 -238 Q81 -237 112 -210 Z" fill="#d89a42" />
      <path d="M-116 -210 H112 Q108 -201 96 -201 H-100 Q-112 -201 -116 -210Z" fill="#ffe2a0" />
      <path d="M-61 -211 Q-36 -232 5 -238 Q-17 -225 -24 -211Z" fill="#edb960" />
      <path d="M-58 -65 V-94 H-26 V-65" fill="#ac6837" />
      <path d="M-58 -94 H-26" stroke="#ffe2a0" strokeWidth={5} strokeLinecap="round" />
    </g>
  ),
  Draw: ({t}) => (
    <g>
      <path d="M-124 -58 H-82 L-58 -36 H81 Q113 -37 129 -82 Q106 -60 81 -64 H-124Z" fill="#b7773f" />
      <path d="M-124 -64 H81 Q112 -64 129 -82 Q123 -62 104 -54 H-114Z" fill="#edb960" />
      <path d="M-122 -64 H81 Q109 -64 125 -78" fill="none" stroke="#ffe2a0" strokeWidth={4} strokeLinecap="round" />
      <path d="M-73 -48 h31 m99 0 h30" stroke="#ffe2a0" strokeWidth={3} strokeLinecap="round" />
      <g transform={`translate(25 -43) rotate(${t * 12})`}>
        <circle r={43} fill="#9a5a34" />
        <circle r={35} fill="#b67c45" stroke="#ffe2a0" strokeWidth={5} />
        {[0, 45, 90, 135].map(angle => (
          <path key={angle} transform={`rotate(${angle})`} d="M-34 0 H34" stroke="#f3c86f" strokeWidth={4} />
        ))}
        <circle r={9} fill="#ffe2a0" />
      </g>
    </g>
  ),
};
