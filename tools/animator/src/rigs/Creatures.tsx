import React from "react";
import {light, outline} from "./finish";
import {blinkAt, breathAt} from "../engine/life";
import type {ActorState} from "../engine/timeline";
import {mix, type Palette} from "../world/palette";

export function Creatures({kind, state, p, t, fenrir = false}: {
  kind: "wolf" | "wyvern" | "dog"; state: ActorState; p: Palette; t: number; fenrir?: boolean;
}) {
  const blink = blinkAt(state.id, t) * (1 - state.eyesClosed);
  const breath = breathAt(state.id, t);
  const stretch = state.mode === "stand" ? 1 + breath * 0.009 : 1;
  return <g transform={`translate(${state.x} ${state.y}) rotate(${state.tilt}) scale(${state.facing * state.scale} ${state.scale * stretch})`}>
    {kind === "dog" ? <g transform="scale(0.8)"><Dog p={p} t={t} phase={state.gaitPhase} gait={state.gaitAmount} blink={blink} /></g>
      : kind === "wolf" ? <Wolf p={p} blink={blink} fenrir={fenrir} stride={Math.sin(state.gaitPhase) * state.gaitAmount} />
      : <Wyvern p={p} blink={blink} t={t} flying={state.mode === "fly"} />}
  </g>;
}

/** A tan stray with a short muzzle, folded ear tips and a curled tail. */
function Dog({p, t, phase, gait, blink = 1}: {p: Palette; t: number; phase: number; gait: number; blink?: number}) {
  const fur = mix(p.clay, p.honey, 0.4);
  const shade = mix(fur, p.night, 0.25);
  const muzzle = mix(fur, "#ffffff", 0.25);
  const wag = Math.sin(t * 6) * 7;
  const bob = Math.cos(phase * 2) * gait * 2;
  const leg = (front: boolean, near: boolean) => {
    const cycle = phase + (front === near ? 0 : Math.PI);
    const stride = Math.cos(cycle) * gait;
    const lift = Math.max(0, Math.sin(cycle)) * gait;
    const x = front ? 38 : -43;
    const offset = near ? 0 : -7;
    const bend = x + offset + (front ? 4 : 13) + 10 * stride;
    const jointY = (front ? -26 : -23) - lift * 10;
    const foot = x + offset + stride * 22 - (front ? 0 : 6);
    const footY = -5 - lift * 19;
    const fill = near ? fur : shade;
    return <g fill={fill} {...outline(fill)}>
      <path d={`M${x + offset - 10} ${-56 + bob} L${x + offset + 9} ${-57 + bob}
        Q${bend + 9} ${jointY - 7} ${bend + 4} ${jointY + 3} L${bend - 5} ${jointY + 3}Z`} />
      <path d={`M${bend - 5} ${jointY - 2} L${bend + 4} ${jointY - 2}
        L${foot + 4} ${footY} L${foot - 4} ${footY}Z`} />
      <ellipse cx={foot + 3} cy={footY} rx={10} ry={5} />
    </g>;
  };
  return <>
    <path d={`M-59 ${-68 + bob} C-83 -72 -101 ${-89 + wag} -93 ${-105 + wag}
      C-86 ${-119 + wag} -67 ${-111 + wag} -73 ${-98 + wag}`}
      stroke={fur} strokeWidth={11} strokeLinecap="round" fill="none" />
    {leg(false, false)}
    {leg(true, false)}
    <g transform={`translate(0 ${bob})`}>
      <path d="M-64 -64 C-65 -83 -44 -87 -22 -81 C-3 -76 22 -85 37 -86
        C57 -89 68 -69 60 -52 C49 -37 21 -44 0 -43 C-30 -40 -64 -44 -64 -64Z" fill={fur} {...outline(fur)} />
      <path d="M-51 -72 Q-34 -85 -12 -75 Q17 -76 38 -81 Q25 -69 -9 -69 Q-29 -75 -51 -72Z" fill={light(fur)} />
      <path d="M-51 -51 Q-8 -47 38 -57 Q28 -45 1 -45 Q-33 -41 -51 -51Z" fill={shade} />
      <path d="M-41 -77 C-30 -82 -15 -74 -15 -67 C-16 -57 -31 -52 -40 -57 C-50 -63 -49 -73 -41 -77Z"
        fill={shade} />
      <path d="M39 -80 Q48 -90 52 -104 Q55 -119 72 -117 Q91 -116 93 -95 Q83 -75 61 -62Z" fill={fur} {...outline(fur)} />
      <path d="M80 -99 Q91 -100 103 -96 Q109 -90 101 -84 Q90 -79 78 -85Z" fill={muzzle} {...outline(muzzle)} />
      <path d="M55 -105 Q51 -119 61 -125 Q71 -132 77 -124 Q75 -118 70 -111 Q68 -100 62 -99Z" fill={shade} />
      <path d="M61 -125 Q70 -133 77 -124 L70 -117 Q66 -123 61 -125Z" fill={fur} {...outline(fur)} />
      <ellipse cx={81} cy={-103} rx={3.6} ry={Math.max(0.3, 3.6 * blink)} fill={p.night} />
      <circle cx={80} cy={-104} r={blink} fill={p.bone} />
      <ellipse cx={104} cy={-94} rx={4.5} ry={3.7} fill={p.night} />
    </g>
    {leg(false, true)}
    {leg(true, true)}
  </>;
}

function Wolf({p, stride, blink, fenrir = false}: {p: Palette; stride: number; blink: number; fenrir?: boolean}) {
  const fur = fenrir ? mix(p.night, p.stone, 0.22) : mix(p.stone, p.deep, 0.63);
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
      133 -93 130 -78 101 -75 82 -63 53 -59 Q27 -39 -4 -48 L-79 -44 Z" fill={fur} {...outline(fur)} />
    <path d="M-79 -68 Q-45 -96 24 -84 L61 -107 46 -81 26 -74 Q-39 -87 -79 -68Z" fill={light(fur)} />
    <path d="M-78 -48 Q-20 -59 43 -62 Q26 -43 -4 -49Z" fill={shade} />
    <path d="M56 -103 L71 -97 71 -77 91 -76 105 -86 133 -93 130 -78 101 -75 82 -63 50 -58 Z" fill={shade} />
    <path d="M70 -144 L77 -127 72 -128 Z" fill={p.clay} />
    <ellipse cx={95} cy={-105} rx={3.7} ry={Math.max(0.3, 3.7 * blink)} fill={p.honey} />
    <circle cx={94} cy={-106} r={blink} fill={p.bone} />
    <path d="M123 -98 L133 -93 132 -88 125 -88 Z" fill={p.night} />
    {fenrir && <g data-detail="fenrir">
      <path d="M43 -100 Q42 -70 62 -57" fill="none" stroke={p.cloth.steel} strokeWidth={5} />
      <path d="M37 -93 L48 -97 M44 -74 L54 -81 M53 -62 L64 -69" stroke={p.bone} strokeWidth={2} />
      <path d="M106 -77 L111 -66 117 -78Z" fill={p.bone} />
    </g>}
  </>;
}

function Wyvern({p, t, flying, blink}: {p: Palette; t: number; flying: boolean; blink: number}) {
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
    <ellipse cx={117} cy={-61} rx={4} ry={Math.max(0.3, 4 * blink)} fill={p.honey} />
    <path d={flying ? "M9 18 l17 18 19 -4 M33 21 l17 11 15 -6" : "M9 17 l-8 24 24 3 M40 20 l-1 24 h19"}
      stroke={hide} strokeWidth={9} strokeLinecap="round" fill="none" />
    <g transform={`rotate(${flying ? -6 + flap * 43 : -15}) scale(${flying ? 1 : 0.53} ${flying ? 1 : 0.44})`}>
      {wing(membrane)}
    </g>
  </g>;
}

export function Canine({kind, p, t}: {kind: "dog" | "wolf"; p: Palette; t: number}) {
  return kind === "wolf" ? <Wolf p={p} blink={1} stride={Math.sin(t * 7)} /> :
    <g transform="scale(0.8)"><Dog p={p} t={t} phase={t * 7} gait={1} /></g>;
}
