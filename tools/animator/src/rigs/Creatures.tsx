import React from "react";
import type {ActorState} from "../engine/timeline";
import {mix, type Palette} from "../world/palette";

export function Creatures({kind, state, p, t}: {
  kind: "wolf" | "wyvern" | "dog"; state: ActorState; p: Palette; t: number;
}) {
  return <g transform={`translate(${state.x} ${state.y}) rotate(${state.tilt}) scale(${state.facing * state.scale} ${state.scale})`}>
    {kind === "dog" ? <g transform="scale(0.8)"><Dog p={p} t={t} stride={Math.sin(state.gaitPhase) * state.gaitAmount} /></g>
      : kind === "wolf" ? <Wolf p={p} stride={Math.sin(state.gaitPhase) * state.gaitAmount} />
      : <Wyvern p={p} t={t} flying={state.mode === "fly"} />}
  </g>;
}

/** A slim stray dog in flat colours: tall ears, long snout, one dark patch, a tail that wags. */
function Dog({p, t, stride}: {p: Palette; t: number; stride: number}) {
  const fur = mix(p.clay, p.honey, 0.4);
  const shade = mix(fur, p.night, 0.3);
  const muzzle = mix(fur, "#ffffff", 0.22);
  const wag = Math.sin(t * 7) * (stride === 0 ? 6 : 3);
  return <>
    <path d={`M-58 -64 Q-80 ${-70 + wag * 0.3} ${-86 + wag} -96`} stroke={fur} strokeWidth={8} strokeLinecap="round" fill="none" />
    {[-2, 2, -1, 1].map((phase, i) => {
      const x = i % 2 ? 36 : -44;
      const foot = x + stride * phase * 15;
      const footY = -Math.max(0, stride * phase * 7);
      return <path key={phase} d={`M${x} -52 L${x + (i % 2 ? 2 : -6) + stride * phase * 6} -22 L${foot} ${footY} h6`}
        stroke={i < 2 ? shade : fur} strokeWidth={i < 2 ? 8 : 9} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
    })}
    <path d="M-62 -60 Q-60 -80 -26 -78 L32 -78 Q54 -80 60 -64 L56 -50 Q22 -44 -22 -46 Q-60 -46 -62 -60 Z" fill={fur} />
    <ellipse cx={-26} cy={-66} rx={11} ry={7} fill={shade} />
    <path d="M38 -74 L54 -100 Q62 -112 78 -108 L108 -99 Q114 -95 108 -90 L84 -86 Q70 -80 62 -60 Z" fill={fur} />
    <path d="M84 -88 L108 -90 Q113 -95 108 -99 L90 -103 Z" fill={muzzle} />
    <path d="M58 -103 L63 -134 L76 -108 Z" fill={fur} />
    <path d="M62 -106 L64 -124 L71 -108 Z" fill={shade} />
    <circle cx={80} cy={-100} r={3.4} fill={p.night} />
    <circle cx={110} cy={-95} r={3.6} fill={p.night} />
  </>;
}

function Wolf({p, stride}: {p: Palette; stride: number}) {
  const fur = mix(p.stone, p.deep, 0.63);
  const shade = mix(fur, p.night, 0.5);
  return <>
    <path d="M-77 -68 Q-126 -66 -139 -19 L-124 -25 Q-104 -38 -73 -40 Z" fill={shade} />
    {[-2, 2, -1, 1].map((phase, i) => {
      const x = i % 2 ? 45 : -51;
      const foot = x + stride * phase * 19;
      const footY = -Math.max(0, stride * phase * 9);
      return <path key={phase} d={`M${x} -54 L${x + (i % 2 ? 4 : -13) + stride * phase * 8} -24
        L${foot} ${footY} h8`} stroke={i < 2 ? shade : fur} strokeWidth={i < 2 ? 12 : 15}
        strokeLinecap="round" fill="none" />;
    })}
    <path d="M-91 -68 Q-66 -101 21 -89 L48 -103 65 -124 69 -151 82 -125 98 -122 114 -101
      133 -93 130 -78 101 -75 82 -63 53 -59 Q27 -39 -4 -48 L-79 -44 Z" fill={fur} />
    <path d="M56 -103 L71 -97 71 -77 91 -76 105 -86 133 -93 130 -78 101 -75 82 -63 50 -58 Z" fill={shade} />
    <path d="M70 -144 L77 -127 72 -128 Z" fill={p.clay} />
    <circle cx={95} cy={-105} r={3.7} fill={p.honey} />
    <path d="M123 -98 L133 -93 132 -88 125 -88 Z" fill={p.night} />
  </>;
}

function Wyvern({p, t, flying}: {p: Palette; t: number; flying: boolean}) {
  const hide = mix(p.jade, p.deep, 0.4);
  const membrane = mix(p.cloth.red, p.shadow, 0.35);
  const flap = flying ? Math.sin(t * 10) : 0;
  const wing = (colour: string) => <g>
    <path d="M12 8 Q-87 -26 -160 -139 L-147 -82 Q-190 -77 -207 -34
      Q-181 -49 -145 -23 Q-128 -32 -95 -10 Q-65 -14 -22 14 Z" fill={colour} stroke={p.night} strokeWidth={5} />
    <path d="M-160 -139 Q-124 -70 -145 -23 M-160 -139 Q-74 -68 -95 -10"
      stroke={hide} strokeWidth={4} fill="none" />
  </g>;
  return <g transform={flying ? undefined : "translate(0 -44)"}>
    {flying && <g transform={`rotate(${-24 - flap * 29}) scale(0.86 0.69)`}>{wing(mix(membrane, p.night, 0.42))}</g>}
    <path d={`M-43 16 Q-127 50 -169 ${25 + flap * 13} Q-192 ${13 + flap * 15} -221 22
      Q-197 17 -185 39 Q-130 77 -43 35 Z`} fill={hide} />
    <path d="M-77 14 Q-61 -12 -24 -13 L40 -10 Q56 -16 67 -52 Q78 -79 111 -73 L130 -59 151 -53
      155 -44 134 -35 100 -38 Q93 15 55 26 L-57 36 Z" fill={hide} />
    <path d="M80 -63 L74 -91 95 -73 107 -94 114 -72 Z" fill={p.honey} />
    <circle cx={117} cy={-61} r={4} fill={p.honey} />
    <path d={flying ? "M9 18 l17 18 19 -4 M33 21 l17 11 15 -6" : "M9 17 l-8 24 24 3 M40 20 l-1 24 h19"}
      stroke={hide} strokeWidth={9} strokeLinecap="round" fill="none" />
    <g transform={`rotate(${flying ? -6 + flap * 43 : -15}) scale(${flying ? 1 : 0.53} ${flying ? 1 : 0.44})`}>
      {wing(membrane)}
    </g>
  </g>;
}
