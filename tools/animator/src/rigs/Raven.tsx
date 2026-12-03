import React from "react";
import {light, outline, shade as contour} from "./finish";
import {blinkAt, breathAt} from "../engine/life";
import type {ActorState} from "../engine/timeline";
import {mix, type Palette} from "../world/palette";

/** Claws meet the top of the carried prop in the bird's local coordinates. */
export function ravenGrip(actor: ActorState) {
  const angle = actor.tilt * Math.PI / 180;
  const x = 6 * actor.facing * actor.scale;
  const y = (actor.mode === "fly" ? 23 : 0) * actor.scale;
  return {x: actor.x + x * Math.cos(angle) - y * Math.sin(angle),
    y: actor.y + x * Math.sin(angle) + y * Math.cos(angle)};
}

export function Raven({state, p, t}: {state: ActorState; p: Palette; t: number}) {
  const flying = state.mode === "fly";
  const blink = blinkAt(state.id, t) * (1 - state.eyesClosed);
  const breath = breathAt(state.id, t);
  const pitch = state.tilt * state.facing;
  const flap = Math.sin(t * 16);
  // A forward pitch folds the wings into a dive. A shallow nose-up pitch reads as a glide.
  const dive = Math.max(0, Math.min(1, (pitch - 15) / 35));
  const glide = Math.max(0, Math.min(1, -pitch / 12));
  const stroke = flap * (1 - dive) * (1 - glide);
  const raptor = state.form === "falcon" || state.form === "eagle";
  const swan = state.form === "swan";
  const ink = raptor ? mix("#76503b", p.ink, 0.24) : swan ? "#f5efe1" : mix("#141820", p.ink, 0.24);
  const back = mix(ink, p.deep, 0.36);
  const wing = mix(ink, p.mist, 0.19);
  const feathers = (fill: string) => <path fill={fill} {...outline(fill)}
    d="M18 -5 Q-14 -54 -110 -58 Q-139 -60 -165 -81 L-153 -54 -168 -66 -148 -39
       -163 -45 -136 -24 -150 -29 -125 -12 Q-73 8 -13 12 Z" />;

  return <g transform={`translate(${state.x} ${state.y}) rotate(${state.tilt}) scale(${state.facing * state.scale} ${state.scale})`}>
    {!flying && <ellipse cx={-9} cy={1} rx={50} ry={6} fill={p.shadow} opacity={0.28} />}
    <g transform={`translate(0 ${flying ? 0 : -39 + 0.95 * breath})`}>
      {flying && <g transform={`rotate(${-20 - stroke * 32 + dive * 14}) scale(0.86 ${0.82 - dive * 0.56})`}>
        {feathers(back)}
      </g>}
      <path d="M-24 -6 L-90 9 -112 28 -82 25 -91 33 -62 26 -22 14 Z" fill={ink} {...outline(ink)} />
      <path d="M-51 3 Q-36 -17 7 -15 Q25 -36 48 -30 Q69 -27 67 -10 Q53 8 30 11 Q4 25 -34 16 Z" fill={ink} {...outline(ink)} />
      {raptor ? <>
        <path d="M35 -27 Q60 -38 68 -16 L54 3 36 -1 47 -12 Z" fill={state.form === "eagle" ? p.bone : "#d9b78f"} />
        <path d="M62 -23 Q87 -22 81 -6 L74 0 75 -11 62 -11 Z" fill={p.honey} />
      </> : swan ? <>
        <path d="M38 7 Q73 -5 58 -40 Q45 -75 70 -77 Q85 -76 89 -66 L77 -57 Q60 -73 68 -48 Q91 0 49 14 Z" fill={ink} {...outline(ink)} />
        <path d="M85 -71 104 -63 85 -60 Z" fill={p.honey} />
        <ellipse cx={82} cy={-70} rx={2.5} ry={Math.max(0.2, 2.5 * blink)} fill={p.night} />
      </> : <>
        <path d="M57 -23 Q76 -26 90 -12 Q82 -4 58 -7 Z" fill={mix(ink, p.stone, 0.27)} />
        <path d="M60 -14 L86 -12" stroke={ink} strokeWidth={2} />
      </>}
      <path d="M-44 4 Q-22 -13 13 -10 Q22 -22 37 -23 Q25 -14 20 -4 Q-19 -10 -44 4Z" fill={light(ink)} />
      <path d="M-33 15 Q6 15 31 7 Q18 19 1 20Z" fill={contour(ink)} />
      <path d="M5 15 l3 12 10 0 M9 27 l-9 0" stroke={back} strokeWidth={4} fill="none" transform={flying ? "translate(-2 -4)" : "translate(-2 12)"} strokeLinecap="round" />
      {flying
        ? <g transform={`rotate(${4 + stroke * 56 - dive * 10}) scale(${1 - dive * 0.13} ${1 - dive * 0.72})`}>
            {feathers(wing)}
            <path d="M2 -3 Q-37 -33 -119 -49 M-17 4 Q-72 -21 -127 -30" fill="none" stroke={back} strokeWidth={3} />
          </g>
        : <path d="M24 -9 Q5 -23 -22 -12 L-77 15 Q-23 23 10 9 Z" fill={wing} {...outline(wing)} />}
      {!swan && <ellipse cx={53} cy={-20} rx={3.5} ry={Math.max(0.25, 3.5 * blink)} fill={p.bone} />}
      {!swan && <ellipse cx={54} cy={-20} rx={1.8} ry={Math.max(0.15, 1.8 * blink)} fill={p.night} />}
    </g>
  </g>;
}
