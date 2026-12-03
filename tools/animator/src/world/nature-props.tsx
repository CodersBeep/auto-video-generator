import React from "react";
import {type Palette, mix} from "./palette";
import type {PropShape} from "./props";

const shade = (p: Palette, c: string, amount = 0.3) => mix(c, p.shadow, amount);

export const NATURE_PROPS: Record<string, PropShape> = {
  "mountain-ridge": {
    height: 285,
    width: 1230,
    description: "broad, low mountain ridge with a grassy crest and a targetable underside",
    parts: {underside: {x: 0, y: 29}},
    Draw: ({p}) => {
      const rock = mix(p.stone, p.shadow, 0.21);
      const grass = mix(p.jade, p.deep, 0.3);
      return <g>
        <path fill={rock} d="M-615 -12 Q-565 -59 -528 -76 L-461 -134 -401 -139 -336 -192
          -246 -217 -162 -202 -82 -243 25 -261 112 -235 174 -266 236 -241 312 -220
          389 -164 445 -143 511 -94 Q573 -70 615 -12 L569 5 473 -3 380 13
          287 7 199 23 108 14 0 31 -111 20 -217 15 -315 4 -412 8 -505 -6 Z" />
        <path fill={shade(p, rock, 0.33)} d="M-615 -12 Q-430 -40 -299 -33 Q-146 -49 7 -30
          Q194 -42 333 -31 Q491 -43 615 -12 L569 5 473 -3 380 13 287 7 199 23 108 14
          0 31 -111 20 -217 15 -315 4 -412 8 -505 -6 Z" />
        <path fill={grass} d="M-584 -33 L-528 -76 -461 -134 -401 -139 -336 -192 -246 -217
          -162 -202 -82 -243 25 -261 112 -235 174 -266 236 -241 312 -220 389 -164
          445 -143 511 -94 567 -60 485 -78 420 -108 350 -101 283 -148 207 -151
          159 -167 94 -155 12 -189 -51 -170 -156 -170 -231 -154 -297 -165
          -361 -124 -414 -112 -477 -76 -539 -65 Z" />
        <path d="M-511 -34 L-436 -67 -366 -53 -305 -96 -231 -85 -163 -113
          M-133 -31 L-63 -57 17 -50 91 -79 169 -63 242 -95
          M269 -42 L327 -63 392 -57 450 -84 512 -55"
          fill="none" stroke={shade(p, rock, 0.2)} strokeWidth={8} strokeLinecap="round" />
        <path d="M-350 -150 L-287 -177 -244 -174 M-60 -206 L4 -225 56 -211 M194 -217 L248 -192 293 -186"
          fill="none" stroke={mix(grass, p.honey, 0.35)} strokeWidth={7} strokeLinecap="round" />
      </g>;
    },
  },

  seal: {
    height: 58,
    width: 170,
    description: "gray seal with a tapered body and flippers, swimming or resting by the shore",
    parts: {},
    Draw: ({p, t}) => {
      const coat = mix(p.stone, p.mist, 0.42);
      const belly = mix(coat, p.bone, 0.45);
      const flipper = shade(p, coat, 0.25);
      return <g transform={`translate(0 ${Math.sin(t * 2.7) * 2})`}>
        <g transform={`rotate(${Math.sin(t * 5.4) * 11} -49 -16)`}>
          <path d="M-46 -20 Q-60 -29 -77 -30 Q-89 -29 -81 -21 L-68 -15
            Q-85 -16 -89 -10 Q-86 -4 -70 -7 L-46 -12 Z" fill={flipper} />
        </g>
        <path d="M-64 -15 Q-36 -30 -12 -37 Q6 -44 25 -39 Q34 -55 48 -55
          Q63 -54 66 -43 L75 -39 Q81 -34 72 -29 L60 -26
          Q53 -13 31 -9 Q-11 2 -46 -9 Z" fill={coat} />
        <path d="M-53 -13 Q-21 -15 3 -24 Q27 -34 53 -32 L65 -28
          Q54 -13 31 -9 Q-11 2 -46 -9 Z" fill={belly} />
        <path d="M-36 -24 q6 -3 10 0 m4 -7 q7 -4 12 -1 m6 -5 q7 -4 13 0 m5 5 q6 -4 11 -1"
          stroke={flipper} strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.7} />
        <g transform={`rotate(${Math.sin(t * 5.4 + 1.3) * 12} 28 -20)`}>
          <path d="M15 -21 Q28 -27 34 -21 Q25 -7 7 -3 Q-1 -3 4 -10 Z" fill={flipper} />
        </g>
        <circle cx={55} cy={-44} r={2.8} fill={p.ink} />
        <ellipse cx={74} cy={-36} rx={3.4} ry={2.6} fill={p.ink} />
        <path d="M65 -33 l-9 2 m10 0 -7 4" stroke={p.bone} strokeWidth={1.2} strokeLinecap="round" />
      </g>;
    },
  },

  cow: {
    height: 100,
    width: 172,
    description: "a spotted domestic cow with short horns, a swinging tail and a broad muzzle",
    parts: {head: {x: 53, y: -79}},
    Draw: ({p, t}) => {
      const coat = mix(p.bone, p.cloth.white, 0.45);
      const patch = mix(p.cloth.brown, p.ink, 0.4);
      const farLeg = shade(p, coat, 0.37);
      const muzzle = mix(p.clay, coat, 0.62);
      return <g>
        <path d="M-43 -57 L-47 -22 -44 -3 M35 -59 L33 -21 37 -3"
          fill="none" stroke={farLeg} strokeWidth={11} strokeLinecap="round" />
        <g transform={`rotate(${Math.sin(t * 2.1) * 16} -53 -69)`}>
          <path d="M-53 -69 Q-70 -58 -65 -34" fill="none" stroke={patch} strokeWidth={4} />
          <path d="M-65 -37 q-6 5 0 11 q5 -4 0 -11Z" fill={patch} />
        </g>
        <path d="M-56 -68 Q-46 -86 -18 -83 L28 -82 Q45 -87 51 -76 L49 -47
          Q34 -35 -8 -39 L-41 -43 Q-58 -49 -56 -68 Z" fill={coat} />
        <path d="M-52 -74 Q-34 -86 -27 -79 Q-22 -67 -35 -65 Q-33 -54 -53 -51
          Q-60 -58 -52 -74 M-5 -81 Q11 -84 26 -81 Q33 -70 20 -66 Q19 -53 5 -52
          Q-6 -57 -5 -81" fill={patch} />
        <path d="M-34 -48 L-35 -22 -38 -4 M28 -46 L30 -21 27 -4"
          fill="none" stroke={coat} strokeWidth={12} strokeLinecap="round" />
        <path d="M-44 -8 h12 l1 8 h-15Z M21 -8 h12 l1 8 h-15Z" fill={patch} />
        <path d="M47 -84 q-8 -3 -8 -12 m18 11 q9 -3 10 -10"
          fill="none" stroke={p.honey} strokeWidth={4} strokeLinecap="round" />
        <path d="M44 -82 q-15 -6 -16 2 q3 6 13 6 M57 -82 q14 -7 17 -1 q-3 6 -12 8" fill={patch} />
        <path d="M41 -80 Q49 -94 59 -85 Q70 -80 72 -66 Q71 -54 57 -55
          Q45 -56 39 -68 Z" fill={coat} />
        <ellipse cx={65} cy={-63} rx={11} ry={7} fill={muzzle} />
        <circle cx={57} cy={-76} r={2.5} fill={p.ink} />
        <circle cx={70} cy={-64} r={1.5} fill={patch} />
      </g>;
    },
  },

  driftwood: {
    height: 55,
    width: 182,
    description: "a weathered forked log washed ashore, with exposed wood grain",
    parts: {},
    Draw: ({p}) => {
      const bark = mix(p.cloth.brown, p.stone, 0.48);
      return <g>
        <path d="M-88 -12 Q-56 -23 -28 -25 L-1 -48 Q12 -57 17 -52 Q8 -43 0 -26
          L53 -27 L80 -31 L90 -23 72 -15 58 -10 Q14 1 -66 -2 L-86 -6 Z" fill={bark} />
        <path d="M-76 -10 Q-30 -16 -5 -15 Q35 -14 68 -23 M-56 -7 Q-12 -10 23 -8
          M-23 -23 L-2 -41" fill="none" stroke={shade(p, bark)} strokeWidth={3} strokeLinecap="round" />
        <ellipse cx={-83} cy={-9} rx={5} ry={5} fill={mix(bark, p.bone, 0.45)} />
      </g>;
    },
  },

  "reed-bed": {
    height: 115,
    width: 142,
    description: "a cluster of tall reeds and cattails swaying along shallow water",
    parts: {},
    Draw: ({p, t}) => {
      const green = mix(p.jade, p.deep, 0.36);
      const stems = [[-47, 68, -11], [-24, 100, 8], [1, 109, -7], [22, 89, 13], [44, 72, 12]];
      return <g>
        {stems.map(([x, height, lean], index) => {
          const tip = lean + Math.sin(t * 2 + index * 0.7) * 6;
          return <g key={x} transform={`translate(${x} 0)`}>
            <path d={`M0 0 Q-3 ${-height * 0.55} ${tip} ${-height}`}
              fill="none" stroke={green} strokeWidth={3} strokeLinecap="round" />
            <path d="M0 -10 Q-27 -23 -29 -50 Q-11 -32 0 -10 M-1 -20 Q17 -47 29 -48 Q20 -26 -1 -20"
              fill={green} />
            {index > 0 && index < 4 && <rect x={tip - 3} y={-height - 7} width={6} height={15}
              rx={3} fill={shade(p, p.cloth.brown)} />}
          </g>;
        })}
      </g>;
    },
  },
};

export const NATURE_FLOATS = ["mountain-ridge", "seal", "driftwood", "reed-bed"];
