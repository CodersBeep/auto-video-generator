import React from "react";
import {light, outline, shade as contour} from "./finish";
import {blinkAt, breathAt} from "../engine/life";
import type {ActorState} from "../engine/timeline";
import {mix, type Palette} from "../world/palette";
import {joints, type Point} from "./body";

export type MonsterRig = "cyclops" | "stone-golem" | "giant-spider" | "griffin";

export function Monster({rig, state, p, t}: {rig: MonsterRig; state: ActorState; p: Palette; t: number}) {
  const blink = blinkAt(state.id, t) * (1 - state.eyesClosed);
  const breath = breathAt(state.id, t);
  const stretch = state.mode === "stand" ? 1 + 0.005 * breath : 1;
  const stride = Math.sin(state.gaitPhase) * state.gaitAmount;
  return <g transform={`translate(${state.x} ${state.y}) rotate(${state.tilt}) scale(${state.facing * state.scale} ${state.scale * stretch})`}>
    {rig === "giant-spider" ? <Spider p={p} stride={stride} blink={blink} />
      : rig === "griffin" ? <Griffin p={p} blink={blink} t={t} flying={state.mode === "fly"} stride={stride} />
      : <Biped p={p} blink={blink} state={state} stone={rig === "stone-golem"} />}
  </g>;
}

function Biped({p, state, stone, blink}: {p: Palette; state: ActorState; stone: boolean; blink: number}) {
  const j = joints(state.body, state.pose);
  const body = stone ? mix(p.stone, p.deep, 0.4) : p.skin.tan;
  const shade = mix(body, p.night, 0.35);
  const edge = mix(body, p.stone, 0.47);
  const limb = (a: Point, b: Point, c: Point, width: number, back = false) => (
    <path d={`M${a.x} ${a.y} L${b.x} ${b.y} ${c.x} ${c.y}`} stroke={back ? shade : body}
      strokeWidth={width} strokeLinecap={stone ? "square" : "round"} strokeLinejoin={stone ? "bevel" : "round"} fill="none" />
  );
  const shoe = (a: Point, fill: string) => <path d={`M${a.x - 14} ${a.y - 12} h26 l16 12 h-42 Z`} fill={fill} />;
  return <>
    <ellipse cy={2} rx={56} ry={8} fill={p.shadow} opacity={0.27} />
    {limb(j.shoulder, j.elbowB, j.handB, stone ? 38 : 30, true)}
    {limb(j.hip, j.kneeB, j.ankleB, stone ? 41 : 32, true)}
    {shoe(j.ankleB, shade)}
    {limb(j.hip, j.kneeF, j.ankleF, stone ? 45 : 36)}
    {shoe(j.ankleF, shade)}
    <g transform={`translate(${j.hip.x} ${j.hip.y}) rotate(${j.lean})`}>
      {stone
        ? <><path d="M-51 -75 L-34 -94 46 -87 57 -57 28 -2 -29 1 -47 -24 Z" fill={body} stroke={shade} strokeWidth={4} />
          <path d="M-51 -75 L-34 -94 46 -87 23 -72 Z" fill={edge} />
          <path d="M-10 -83 L8 -64 -2 -54 19 -43 6 -26" stroke={p.honey} opacity={0.74} strokeWidth={4} fill="none" />
          <path d="M-45 -38 L-22 -28 -31 -11 M42 -54 L25 -49 24 -33" stroke={shade} strokeWidth={4} fill="none" /></>
        : <><path d="M-37 -73 Q-40 -97 -8 -97 H20 Q51 -92 46 -65 L28 -25 H-29 Z" fill={body} {...outline(body)} />
          <path d="M-30 -39 Q5 -27 38 -42 L27 22 10 11 -11 24 -33 14 Z" fill={p.cloth.olive} />
          <path d="M-30 -36 Q5 -22 36 -38" stroke={shade} strokeWidth={8} fill="none" /></>}
    </g>
    {limb(j.shoulder, j.elbowF, j.handF, stone ? 41 : 33)}
    <g transform={`translate(${j.head.x} ${j.head.y}) rotate(${j.headTilt})`}>
      {stone ? <>
        <path d="M-26 -22 L-14 -36 22 -30 31 -12 23 25 -16 27 -29 8 Z" fill={body} stroke={shade} strokeWidth={4} />
        <path d="M-25 -23 L-14 -36 22 -30 30 -13 13 -18 Z" fill={edge} />
        <path d="M-12 -6 h9 M9 -5 h9" stroke={p.honey} strokeWidth={1 + 3 * blink} strokeLinecap="round" />
        <path d="M2 0 l-4 13 8 4" stroke={shade} strokeWidth={3} fill="none" />
      </> : <>
        <ellipse cy={-2} rx={35} ry={43} fill={body} {...outline(body)} />
        <path d="M-35 -13 Q-42 -47 -3 -50 Q25 -52 35 -27 Q16 -36 -5 -25 L-23 -13 Z" fill={shade} />
        <path d="M-26 -15 Q-10 -33 20 -28 Q1 -34 -20 -23Z" fill={light(body)} />
        <path d="M-27 9 q8 9 18 9 m-15 -4 q5 8 15 10" fill="none" stroke={contour(body)} strokeWidth={2.4} strokeLinecap="round" />
        <ellipse cx={8} cy={-9} rx={17} ry={1 + 7 * blink} fill={p.bone} />
        <circle cx={11} cy={-9} r={5} fill={p.night} opacity={blink} />
        <path d="M-9 -20 Q3 -25 24 -19" stroke={shade} strokeWidth={5} fill="none" />
        <path d="M20 0 l9 11 -11 3 M4 24 Q15 18 25 23" stroke={shade} strokeWidth={4} fill="none" />
      </>}
    </g>
  </>;
}

function Spider({p, stride, blink}: {p: Palette; stride: number; blink: number}) {
  const shell = mix(p.cloth.purple, p.night, 0.48);
  const shin = mix(shell, p.stone, 0.19);
  return <>
    {[-1, 1].map(side => <g key={side} opacity={side < 0 ? 0.73 : 1}>
      {[-3, -1, 1, 3].map((index, i) => {
        const x = index * 22;
        const step = stride * (i % 2 ? -1 : 1) * side;
        return <path key={index} d={`M${x * 0.45} -53 L${x * 1.45 + 19 * step} ${-125 + i * 6}
          L${x * 1.9 + step * 24} ${-36 - 14 * Math.max(0, step)} L${x * 2.15 + step * 29} 0`}
          stroke={shin} strokeWidth={side < 0 ? 8 : 11} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
      })}
    </g>)}
    <ellipse cx={-32} cy={-66} rx={61} ry={42} fill={shell} />
    <path d="M-68 -72 Q-47 -101 -12 -92" stroke={shin} strokeWidth={6} opacity={0.73} fill="none" />
    <ellipse cx={28} cy={-52} rx={35} ry={27} fill={mix(shell, p.night, 0.37)} />
    <path d="M47 -39 q20 14 4 25 M57 -43 q17 8 9 17" stroke={p.stone} strokeWidth={4} fill="none" />
    {[33, 43, 53].map((x, i) => <ellipse key={x} cx={x} cy={-50 - (i % 2) * 7} rx={i === 1 ? 4 : 3} ry={0.3 + (i === 1 ? 3.7 : 2.7) * blink} fill={p.honey} />)}
  </>;
}

function Griffin({p, t, flying, stride, blink}: {p: Palette; t: number; flying: boolean; stride: number; blink: number}) {
  const fur = mix(p.honey, p.clay, 0.34);
  const feather = mix(p.stone, p.bone, 0.62);
  const flank = mix(fur, p.shadow, 0.43);
  const flap = Math.sin(t * 11);
  const wing = (fill: string) => <path d="M24 -17 Q-33 -100 -158 -118 L-147 -91 -179 -104 -164 -75
    -185 -82 -163 -58 -172 -62 -147 -44 Q-104 -15 -39 8 Z" fill={fill} stroke={flank} strokeWidth={3} />;
  return <g transform={flying ? undefined : "translate(0 -75)"}>
    {flying && <g transform={`rotate(${-24 - flap * 28}) scale(0.9 0.7)`}>{wing(p.stone)}</g>}
    <path d="M-90 -3 Q-143 15 -161 -28" stroke={flank} strokeWidth={11} fill="none" strokeLinecap="round" />
    <path d="M-169 -39 q23 -4 24 18 q-18 4 -24 -18" fill={flank} />
    {[-2, 2, -1, 1].map((phase, i) => {
      const x = i % 2 ? 48 : -62;
      return <path key={phase} d={flying
        ? `M${x} 10 l${i % 2 ? 28 : -22} 22 -13 6`
        : `M${x} 10 l${stride * phase * 12 + 4} 27 L${x + stride * phase * 18} ${75 - Math.max(0, stride * phase * 9)} h10`}
        stroke={i < 2 ? flank : fur} strokeWidth={12} strokeLinecap="round" fill="none" />;
    })}
    <path d="M-98 -10 Q-89 -48 -27 -41 L41 -36 Q72 -30 77 -2 Q46 34 1 31 L-74 27 Z" fill={fur} />
    <path d="M32 -20 Q38 -56 55 -72 L58 -97 71 -77 83 -95 91 -72 Q109 -77 119 -56
      L107 -42 92 -39 81 -10 69 7 58 -2 49 11 Z" fill={feather} />
    <path d="M110 -61 Q142 -64 144 -47 Q143 -35 131 -33 L133 -45 108 -43 Z" fill={p.honey} />
    <ellipse cx={105} cy={-60} rx={4} ry={Math.max(0.3, 4 * blink)} fill={p.night} />
    <g transform={`rotate(${flying ? 5 + flap * 49 : 28}) scale(${flying ? 1 : 0.64} ${flying ? 1 : 0.42})`}>
      {wing(feather)}
    </g>
  </g>;
}
